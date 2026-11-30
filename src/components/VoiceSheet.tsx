import { useState } from 'react';
import { Check, CircleAlert, Edit3, Loader2, Mic, MicOff, Sparkles } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { parseVoiceCommand, type VoiceDraft } from '../lib/voiceParser';
import { useSpeech } from '../lib/useSpeech';
import { Button, Modal, Textarea } from './UI';
import { uid } from '../lib/id';
import { daysFromNow, nowISO } from '../lib/dates';
import { formatMoney } from '../lib/measures';
import type { Abono, PurchaseItem, SaleItem } from '../types';

const PALABRAS_NUMERO: Record<string, number> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8,
  nueve: 9, diez: 10, once: 11, doce: 12, veinte: 20, treinta: 30,
};

function num(texto: string | number | undefined, fallback = 1): number {
  if (typeof texto === 'number') return texto;
  if (!texto) return fallback;
  const norm = String(texto).toLowerCase().trim();
  if (/^\d+$/.test(norm)) return Number(norm);
  return PALABRAS_NUMERO[norm] ?? fallback;
}

function normalizar(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function partes(texto: string): string[] {
  return texto.split(/\s+(?:y|e)\s+|\s*,\s*/i).map((p) => p.trim()).filter(Boolean);
}

export function VoiceSheet() {
  const { vozAbierta, cerrarVoz, db, usuario, update, notify, mostrarToast, setPage } = useApp();
  const [texto, setTexto] = useState('');
  const [draft, setDraft] = useState<VoiceDraft | null>(null);
  const [guardando, setGuardando] = useState(false);

  const onTranscript = (transcripcion: string) => {
    setTexto(transcripcion);
    setDraft(parseVoiceCommand(transcripcion));
  };
  const { escuchando, soportado, iniciar, detener } = useSpeech(onTranscript);

  function analizar() {
    if (!texto.trim()) {
      mostrarToast('Dicta o escribe un comando', 'error');
      return;
    }
    setDraft(parseVoiceCommand(texto));
  }

  function confirmar() {
    if (!draft || draft.intent === 'desconocido') return;
    setGuardando(true);
    try {
      aplicarComando(draft, texto, { db, usuario, update, notify });
      const pagina = { purchases: 'compras' as const, sales: 'ventas' as const, workshop: 'taller' as const, dashboard: 'inicio' as const }[draft.destino];
      setPage(pagina);
      mostrarToast('Guardado correctamente');
      setTexto(''); setDraft(null); cerrarVoz();
    } catch {
      mostrarToast('No se pudo guardar. Revisa los datos.', 'error');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal open={vozAbierta} onClose={() => { cerrarVoz(); detener(); }} title="Asistente por voz · manos libres" ancho="max-w-xl">
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        Dicta un pedido, venta, guardado en tu inventario o aviso para el equipo. Siempre verás lo entendido antes de guardar.
      </p>

      <div className="mb-4 flex flex-wrap gap-2">
        <Button onClick={escuchando ? detener : iniciar} variant={escuchando ? 'danger' : 'primary'}>
          {escuchando ? <><MicOff size={18} /> Detener</> : <><Mic size={18} /> {soportado ? 'Dictar ahora' : 'Micrófono no disponible'}</>}
        </Button>
        {!soportado && <span className="self-center text-xs text-amber-600 dark:text-amber-400">Escribe el comando manualmente (Web Speech API no disponible en este navegador).</span>}
      </div>

      <Textarea
        label="Lo que dijiste"
        value={texto}
        onChange={(e) => { setTexto(e.target.value); setDraft(null); }}
        placeholder="Ej. Pedir 5 planchas de melamina blanca y 2 cajas de tornillos"
      />
      <div className="mt-2 flex justify-end">
        <Button variant="secondary" size="sm" onClick={analizar}><Sparkles size={15} /> Analizar comando</Button>
      </div>

      {draft && (
        <div className={`mt-4 rounded-2xl border p-4 ${draft.intent === 'desconocido' ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/30' : 'border-emerald-300 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30'}`}>
          <div className="mb-2 flex items-center gap-2">
            {draft.intent === 'desconocido' ? <CircleAlert size={18} className="text-red-600" /> : <Check size={18} className="text-emerald-600" />}
            <p className="font-extrabold">{draft.titulo}</p>
            <span className="ml-auto text-[11px] font-bold text-slate-500">Confianza: {Math.round(draft.confianza * 100)}%</span>
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-200">{draft.resumen}</p>
          {Object.entries(draft.datos).length > 0 && (
            <div className="mt-2 grid grid-cols-2 gap-1 text-xs">
              {Object.entries(draft.datos).map(([k, v]) => (
                <p key={k}><b className="capitalize">{k.replace(/_/g, ' ')}:</b> {String(v)}</p>
              ))}
            </div>
          )}
          <div className="mt-4 flex gap-2">
            <Button onClick={confirmar} disabled={guardando || draft.intent === 'desconocido'} className="flex-1">
              {guardando ? <Loader2 size={17} className="animate-spin" /> : <Check size={17} />} Confirmar y guardar
            </Button>
            <Button variant="secondary" onClick={() => setDraft(null)}><Edit3 size={16} /> Corregir</Button>
          </div>
        </div>
      )}

      <div className="mt-4 grid gap-1.5 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
        <p><b>Ejemplos:</b></p>
        <p>• “Pedir 5 planchas de melamina blanca y 2 cajas de tornillos”</p>
        <p>• “Vender 3 mesas de Juan al cliente Señor Pérez, pagó 500 por Yape”</p>
        <p>• “Guardar 4 bisagras cangrejo en la caja roja debajo del banco dos”</p>
        <p>• “Avisar al equipo que ya llegó el camión con la madera tornillo”</p>
      </div>
    </Modal>
  );
}

interface Ctx {
  db: ReturnType<typeof useApp>['db'];
  usuario: ReturnType<typeof useApp>['usuario'];
  update: ReturnType<typeof useApp>['update'];
  notify: ReturnType<typeof useApp>['notify'];
}

function aplicarComando(draft: VoiceDraft, textoOriginal: string, ctx: Ctx) {
  const { db, usuario, update, notify } = ctx;
  const autor = usuario?.id ?? 'u_admin';

  if (draft.intent === 'compra') {
    const descripcion = String(draft.datos.items ?? textoOriginal);
    const items: PurchaseItem[] = partes(descripcion).map((parte) => {
      const match = parte.match(/^(\d+|[a-záéíóúñ]+)\s+(.+)$/i);
      const cantidad = num(match?.[1], 1);
      const nombre = (match?.[2] ?? parte).replace(/\s+de\s+\d+\s+(mil[ií]metros|mm|pulgadas?)/i, '').trim();
      const material = db.materials_catalog.find((m) => {
        const nm = normalizar(nombre);
        const candidatos = normalizar(m.nombre).split(' ').filter((p) => p.length > 3);
        return candidatos.some((c) => nm.includes(c));
      });
      return {
        id: uid('pi'), nombre, cantidad, cantidad_comprada: 0,
        unidad: material?.unidad ?? 'unidad', costo_unitario: material?.costo_base ?? 0,
        estado: 'pendiente', solicitado_por: autor, created_at: nowISO(),
      };
    });
    const ordenId = uid('po');
    update((draftDb) => {
      draftDb.purchase_orders.unshift({
        id: ordenId, solicitante_id: autor, comprador_id: autor, requesterId: autor,
        fecha_programada_compra: daysFromNow(1, 9), estado: 'pendiente',
        origen_voz_texto: textoOriginal, items, incidentes: [], boletas: [],
        created_at: nowISO(), updated_at: nowISO(),
      });
    });
    notify('Pedido creado por voz', `${items.length} ítems · ${formatMoney(items.reduce((a, i) => a + i.cantidad * i.costo_unitario, 0))}`, 'compra', autor);
    return;
  }

  if (draft.intent === 'venta') {
    const productos = String(draft.datos.productos ?? textoOriginal);
    const clienteTexto = String(draft.datos.cliente ?? '').trim();
    let cliente = db.customers.find((c) => normalizar(c.nombre).includes(normalizar(clienteTexto))) 
      ?? db.customers.find((c) => normalizar(c.nombre).replace(/^senor[a]?\s+/, '').includes(normalizar(clienteTexto).replace(/^senor[a]?\s+/, '')));
    if (!clienteTexto) cliente = db.customers[0];
    const clienteId = cliente?.id ?? uid('cliente');
    const pagado = num(draft.datos.pagado, 0);
    const metodo = (String(draft.datos.metodo_pago ?? 'Efectivo')) as Abono['metodo'];
    const dueños = String(draft.datos.roles ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const items: SaleItem[] = partes(productos).map((parte, idx) => {
      const match = parte.match(/^(\d+|[a-záéíóúñ]+)\s+(.+)$/i);
      const cantidad = num(match?.[1], 1);
      const desc = (match?.[2] ?? parte).split(/\s+de\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+/i)[0].trim();
      const receta = db.product_recipes.find((r) => normalizar(r.nombre_modelo).split(' ').some((p) => p.length > 3 && normalizar(desc).includes(p)));
      const material = db.materials_catalog.find((m) => normalizar(desc).includes(normalizar(m.nombre.split(' ')[0])));
      const precio = receta?.precio_sugerido ?? material?.precio_lista ?? 100;
      const costo = material?.costo_base ?? Math.round(precio * 0.6);
      const piso = material?.precio_minimo_piso ?? Math.round(precio * 0.8);
      const ownerName = dueños[idx] ?? '';
      const owner = db.users.find((u) => normalizar(u.nombre.split(' ')[0]) === normalizar(ownerName)) ?? usuario;
      const subtotal = precio * cantidad;
      const ganancia = (precio - costo) * cantidad;
      return {
        id: uid('si'), descripcion: desc || 'Producto', cantidad, costo_unit: costo, precio_unit: precio,
        precio_minimo_piso: piso, owner_user_tag_id: owner?.id ?? autor, subtotal_neto: subtotal,
        ganancia_neta: ganancia, deuda_proporcional_cliente: subtotal,
        estado_liquidacion: 'pendiente', monto_entregado_dueno: 0,
        saldo_adeudado_dueno: ganancia,
      } as SaleItem;
    });
    const total = items.reduce((a, i) => a + i.subtotal_neto, 0);
    const pagadoReal = Math.min(Math.max(0, pagado), total);
    items.forEach((i) => {
      i.deuda_proporcional_cliente = total > 0 ? Math.max(0, i.subtotal_neto * (1 - pagadoReal / total)) : i.subtotal_neto;
    });
    const abonos: Abono[] = pagadoReal > 0 ? [{ id: uid('ab'), monto: pagadoReal, metodo, fecha_hora: nowISO(), usuario_id: autor }] : [];
    const ventaId = uid('s');
    update((draftDb) => {
      if (!cliente) draftDb.customers.push({ id: clienteId, nombre: clienteTexto || 'Cliente por voz', telefono: '', direccion: '', deuda_total_acumulada: 0, es_habitual: false, created_at: nowISO() });
      draftDb.sales_orders.unshift({
        id: ventaId, customer_id: clienteId, es_compartida: items.length > 1,
        items, descuento_global: 0, descuento_tipo: 'monto', total_final: total,
        pagado_cliente: pagadoReal, deuda_cliente: Math.max(0, total - pagadoReal), abonos_cliente: abonos,
        created_at: nowISO(), origen_voz_texto: textoOriginal,
      });
      const c = draftDb.customers.find((x) => x.id === clienteId);
      if (c) c.deuda_total_acumulada = Math.max(0, total - pagadoReal);
    });
    notify('Venta registrada por voz', `${cliente?.nombre ?? (clienteTexto || 'Cliente')} · ${formatMoney(total)}`, 'venta', autor);
    return;
  }

  if (draft.intent === 'inventario') {
    const objeto = String(draft.datos.objeto ?? textoOriginal);
    const cantidad = num(draft.datos.cantidad, 1);
    const ubicacion = String(draft.datos.ubicacion ?? 'Sin ubicación especificada');
    update((draftDb) => {
      draftDb.personal_inventory.unshift({
        id: uid('pinv'), owner_user_id: autor, nombre_objeto: objeto, cantidad, unidad: 'unidad',
        ubicacion_guardado: ubicacion, notas: `Registrado por voz: ${textoOriginal}`,
        created_at: nowISO(), updated_at: nowISO(),
      });
    });
    notify('Inventario personal actualizado', `${cantidad} ${objeto} · ${ubicacion}`, 'info', autor);
    return;
  }

  if (draft.intent === 'aviso') {
    const mensaje = String(draft.datos.mensaje ?? textoOriginal);
    update((draftDb) => {
      draftDb.workshop_feed.unshift({
        id: uid('feed'), autor_id: autor, tipo: 'general', titulo: String(draft.datos.titulo ?? 'Aviso por voz'),
        mensaje, comentarios: [], created_at: nowISO(),
      });
    });
    notify('Aviso por voz publicado', mensaje.slice(0, 80), 'info');
  }
}
