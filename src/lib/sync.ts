/**
 * Sincronización offline-first con Supabase.
 *
 * La base local sigue siendo la fuente de verdad mientras no hay sesión o
 * conexión: cada cambio se guarda en IndexedDB y se encola. Al volver la
 * conexión se sube un snapshot y se publica por Realtime para el resto de
 * dispositivos. Las tablas normalizadas se espejan para consultas/RLS.
 */

import type { RealtimeChannel } from '@supabase/supabase-js';
import type { Database, User } from '../types';
import type { StorageAdapter } from './storage/adapter';
import { nowISO } from './dates';
import { uid } from './id';
import { hayConexion, supabase } from './supabase';

export const SYNC_ID = 'taller-lp';
const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let temporizador: number | null = null;
let pendiente = false;
let ultimoEstado: Database | null = null;
let aplicandoRemoto = false;
let usuarioActualId: string | null = null;
let canal: RealtimeChannel | null = null;
const suscriptores = new Set<(db: Database) => void>();

function uuid(id?: string | null): string | null {
  return id && ES_UUID.test(id) ? id : null;
}

function texto(valor: unknown): string {
  return valor == null ? '' : String(valor);
}

export function perfilAUsuario(row: Record<string, unknown>): User {
  return {
    id: texto(row.id),
    nombre: texto(row.nombre) || texto(row.email) || 'Operario',
    email: texto(row.email),
    pin: '',
    rol: row.rol === 'admin' ? 'admin' : 'operario',
    etiqueta_color: texto(row.etiqueta_color) || '#0ea5e9',
    tema_preferido: row.tema_preferido === 'dark' ? 'dark' : 'light',
    activo: row.activo !== false,
    created_at: texto(row.created_at) || nowISO(),
  };
}

export async function haySesionRemota(): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase.auth.getSession();
  return !!data.session;
}

export async function obtenerPerfiles(): Promise<User[]> {
  if (!supabase || !hayConexion()) return [];
  const { data, error } = await supabase.from('profiles').select('*').order('created_at');
  if (error) {
    console.warn('No se pudieron cargar los perfiles de Supabase', error.message);
    return [];
  }
  return (data ?? []).map((row) => perfilAUsuario(row as Record<string, unknown>));
}

/** Reemplaza los usuarios locales por los perfiles reales de Supabase. */
export async function aplicarPerfiles(
  perfiles: User[],
  dbRef: { current: Database },
  setDb: (db: Database) => void,
  adapter: StorageAdapter,
): Promise<void> {
  const fusion: Database = { ...dbRef.current, users: perfiles };
  dbRef.current = fusion;
  setDb(fusion);
  await adapter.save(fusion);
}

export async function perfilActual(): Promise<User | null> {
  if (!supabase || !hayConexion()) return null;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', auth.user.id).maybeSingle();
  if (error || !data) return null;
  return perfilAUsuario(data as Record<string, unknown>);
}

export async function iniciarSesionRemota(email: string, password: string) {
  if (!supabase) return { ok: false, error: 'Supabase no está configurado' };
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  return error ? { ok: false, error: error.message } : { ok: true, session: data.session };
}

export async function registrarCuentaRemota(nombre: string, email: string, password: string) {
  if (!supabase) return { ok: false, error: 'Supabase no está configurado' };
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { nombre: nombre.trim() } },
  });
  return error ? { ok: false, error: error.message } : { ok: true, confirmaCorreo: !data.session };
}

export async function recuperarClaveRemota(email: string) {
  if (!supabase) return { ok: false, error: 'Supabase no está configurado' };
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: typeof window === 'undefined' ? undefined : `${window.location.origin}/`,
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function cambiarClaveRemota(password: string) {
  if (!supabase) return { ok: false, error: 'Supabase no está configurado' };
  const { error } = await supabase.auth.updateUser({ password });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function cerrarSesionRemota() {
  if (supabase) await supabase.auth.signOut();
}

/** Datos que viajan en el snapshot; los usuarios se sincronizan vía profiles. */
export function snapshotDe(db: Database): Database {
  return { ...db, users: [] };
}

function filasPedidos(db: Database) {
  return db.purchase_orders.map((p) => ({
    id: p.id,
    solicitante_id: uuid(p.requesterId ?? p.solicitante_id),
    comprador_id: uuid(p.buyerId ?? p.comprador_id),
    requester_id: uuid(p.requesterId ?? p.solicitante_id),
    buyer_id: uuid(p.buyerId),
    buyer_name: p.buyerName ?? null,
    accepted_at: p.acceptedAt ?? null,
    fecha_programada_compra: p.fecha_programada_compra,
    estado: p.estado,
    viaje_estado: p.viaje_estado ?? 'comprando',
    notas: p.notas ?? null,
    origen_voz_texto: p.origen_voz_texto ?? null,
    retorno_manual: !!p.retorno_manual,
    retorno_iniciado_at: p.retorno_iniciado_at ?? null,
    descarga_iniciada_at: p.descarga_iniciada_at ?? null,
    finalizado_at: p.finalizado_at ?? null,
    created_at: p.created_at,
    updated_at: p.updated_at,
  }));
}

function filasItems(db: Database) {
  return db.purchase_orders.flatMap((p) => p.items.map((i) => ({
    id: i.id,
    order_id: p.id,
    nombre: i.nombre,
    cantidad: i.cantidad,
    cantidad_comprada: i.cantidad_comprada,
    unidad: i.unidad,
    costo_unitario: i.costo_unitario,
    estado: i.estado,
    solicitado_por: uuid(i.solicitado_por),
    instrucciones: i.instrucciones ?? null,
    tienda: i.tienda ?? null,
    seguimiento: i.seguimiento ?? 'pendiente',
    boleta_url: i.boleta_url ?? null,
    cargado_en: i.cargado_en ?? null,
    entregado: !!i.entregado,
    entregado_en: i.entregado_en ?? null,
    receipt_confirmed: !!i.receiptConfirmed,
    receipt_confirmed_at: i.receiptConfirmedAt ?? null,
    inventory_item_id: i.inventoryItemId ?? null,
    created_at: i.created_at,
  })));
}

function filasMateriales(db: Database) {
  return db.materials_catalog.map((m) => ({
    id: m.id,
    owner_user_id: uuid(m.owner_user_id),
    nombre: m.nombre,
    categoria: m.categoria,
    unidad: m.unidad,
    costo_base: m.costo_base,
    precio_lista: m.precio_lista,
    precio_minimo_piso: m.precio_minimo_piso,
    madera_forma: m.madera_forma ?? null,
    madera_espesor_mm: m.madera_espesor_mm ?? null,
    madera_ancho_mm: m.madera_ancho_mm ?? null,
    madera_largo_mm: m.madera_largo_mm ?? null,
    precio_modalidad: m.precio_modalidad ?? null,
    updated_at: m.updated_at,
  }));
}

function filasProductos(db: Database) {
  return db.product_recipes.map((r) => ({
    id: r.id,
    owner_user_id: uuid(r.owner_user_id),
    nombre_modelo: r.nombre_modelo,
    materiales_base: r.materiales_base,
    precio_sugerido: r.precio_sugerido,
    imagen_url: r.imagen_url ?? null,
    created_at: r.created_at,
  }));
}

function filasInventario(db: Database) {
  return db.personal_inventory.map((i) => ({
    id: i.id,
    owner_user_id: uuid(i.owner_user_id),
    material_id_opcional: i.material_id_opcional ?? null,
    nombre_objeto: i.nombre_objeto,
    cantidad: i.cantidad,
    unidad: i.unidad,
    ubicacion_guardado: i.ubicacion_guardado,
    notas: i.notas,
    foto_url: i.foto_url ?? null,
    created_at: i.created_at,
    updated_at: i.updated_at,
  }));
}

function filasVentas(db: Database) {
  return db.sales_orders.map((v) => ({
    id: v.id,
    customer_id: v.customer_id,
    owner_user_id: uuid(v.items[0]?.owner_user_tag_id),
    es_compartida: v.es_compartida,
    items: v.items,
    descuento_global: v.descuento_global,
    descuento_tipo: v.descuento_tipo,
    total_final: v.total_final,
    pagado_cliente: v.pagado_cliente,
    deuda_cliente: v.deuda_cliente,
    created_at: v.created_at,
    notas: v.notas ?? null,
    origen_voz_texto: v.origen_voz_texto ?? null,
  }));
}

function filasAvisos(db: Database) {
  return db.workshop_feed.map((a) => ({
    id: a.id,
    autor_id: uuid(a.autor_id),
    tipo: a.tipo,
    titulo: a.titulo,
    mensaje: a.mensaje,
    foto_url: a.foto_url ?? null,
    comentarios: a.comentarios,
    created_at: a.created_at,
  }));
}

/** Sube el snapshot y espeja las tablas normalizadas. */
export async function subirEstado(db: Database): Promise<boolean> {
  if (!supabase || !hayConexion() || !(await haySesionRemota())) {
    pendiente = true;
    return false;
  }
  if (aplicandoRemoto) return true;
  const { data: auth } = await supabase.auth.getUser();
  const actor = auth.user?.id ?? null;
  const snapshot = snapshotDe(db);
  try {
    const { error } = await supabase.from('sync_state').upsert({
      id: SYNC_ID,
      data: snapshot as unknown as Record<string, unknown>,
      updated_at: db.updated_at || nowISO(),
      updated_by: actor,
    }, { onConflict: 'id' });
    if (error) throw error;

    const espejos: Array<[string, Record<string, unknown>[]]> = [
      ['purchase_orders', filasPedidos(db) as unknown as Record<string, unknown>[]],
      ['purchase_order_items', filasItems(db) as unknown as Record<string, unknown>[]],
      ['materials', filasMateriales(db) as unknown as Record<string, unknown>[]],
      ['products', filasProductos(db) as unknown as Record<string, unknown>[]],
      ['inventory', filasInventario(db) as unknown as Record<string, unknown>[]],
      ['sales', filasVentas(db) as unknown as Record<string, unknown>[]],
      ['announcements', filasAvisos(db) as unknown as Record<string, unknown>[]],
    ];
    const resultados = await Promise.all(espejos.filter(([, filas]) => filas.length > 0).map(([tabla, filas]) =>
      supabase!.from(tabla).upsert(filas, { onConflict: 'id' }),
    ));
    const fallo = resultados.find((r) => r.error);
    if (fallo?.error) throw fallo.error;
    pendiente = false;
    return true;
  } catch (error) {
    console.warn('Sincronización con Supabase pendiente', error);
    pendiente = true;
    return false;
  }
}

/** programa la subida con debounce; si no hay red queda pendiente. */
export function programarSincronizacion(db: Database) {
  if (aplicandoRemoto) return;
  pendiente = true;
  ultimoEstado = db;
  if (!hayConexion() || temporizador !== null) return;
  temporizador = window.setTimeout(() => {
    temporizador = null;
    const estado = ultimoEstado;
    ultimoEstado = null;
    if (estado) void subirEstado(estado);
  }, 900);
}

export async function descargarEstado(): Promise<Database | null> {
  if (!supabase || !hayConexion() || !(await haySesionRemota())) return null;
  const { data, error } = await supabase.from('sync_state').select('data, updated_at, updated_by').eq('id', SYNC_ID).maybeSingle();
  if (error || !data) return null;
  const remote = data.data as unknown as Database;
  if (!remote || !Array.isArray(remote.purchase_orders)) return null;
  return remote;
}

/** Reintenta la subida pendiente y baja cambios cuando vuelve la conexión. */
export async function sincronizarAhora(db: Database): Promise<Database | null> {
  if (!supabase || !hayConexion() || !(await haySesionRemota())) return null;
  const remoto = await descargarEstado();
  if (remoto && remoto.updated_at > db.updated_at) {
    pendiente = false;
    ultimoEstado = null;
    return remoto;
  }
  if (pendiente || !remoto) await subirEstado(db);
  return null;
}

export function establecerUsuarioActual(id: string | null) {
  usuarioActualId = id;
}

function asegurarCanalRealtime() {
  if (!supabase || canal) return;
  canal = supabase
    .channel('taller-lp-compras-inventario')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sync_state', filter: `id=eq.${SYNC_ID}` }, async (payload) => {
      const nuevo = (payload.new as { data?: unknown; updated_by?: string; updated_at?: string } | null);
      if (!nuevo?.data || nuevo.updated_by === usuarioActualId) return;
      const remoto = nuevo.data as Database;
      if (!Array.isArray(remoto.purchase_orders)) return;
      suscriptores.forEach((cb) => cb(remoto));
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'purchase_orders' }, () => {
      void descargarEstado().then((db) => { if (db) suscriptores.forEach((cb) => cb(db)); });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'purchase_order_items' }, () => {
      void descargarEstado().then((db) => { if (db) suscriptores.forEach((cb) => cb(db)); });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory' }, () => {
      void descargarEstado().then((db) => { if (db) suscriptores.forEach((cb) => cb(db)); });
    })
    .subscribe((status) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn('[Realtime] canal con problema:', status);
      }
    });
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    if (suscriptores.size > 0) asegurarCanalRealtime();
  });
}

/** Canal único compartido por Compras e Inventario (y el proveedor global). */
export function suscribirCambios(callback: (db: Database) => void): () => void {
  suscriptores.add(callback);
  asegurarCanalRealtime();
  return () => {
    suscriptores.delete(callback);
    if (suscriptores.size === 0 && canal) {
      void supabase?.removeChannel(canal);
      canal = null;
    }
  };
}

/** Sube una foto al bucket público `recibos`; sin red conserva el data URL. */
export async function subirRecibo(dataUrl: string, prefijo = 'recibo'): Promise<string> {
  if (!supabase || !hayConexion() || !(await haySesionRemota())) return dataUrl;
  try {
    const respuesta = await fetch(dataUrl);
    const blob = await respuesta.blob();
    const extension = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
    const nombre = `${prefijo}-${Date.now()}-${uid('f').slice(-8)}.${extension}`;
    const { error } = await supabase.storage.from('recibos').upload(nombre, blob, { contentType: blob.type, upsert: false });
    if (error) throw error;
    const { data } = supabase.storage.from('recibos').getPublicUrl(nombre);
    return data.publicUrl;
  } catch (error) {
    console.warn('No se pudo subir la foto; se conserva en el dispositivo', error);
    return dataUrl;
  }
}
