import { useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, Camera, Check, CheckCircle2, ClipboardList, FileImage, Lock, PackageCheck, Plus, Route, Send, Store, Wallet } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Badge, Button, Card, EmptyState, Input, Modal, SectionTitle, Select, Tabs, Textarea, AuditStamp } from '../components/UI';
import { EstadoLogisticoVisual } from '../components/EstadoLogisticoVisual';
import {
  SEGUIMIENTO_COLOR, SEGUIMIENTO_OPCIONES, colorPedido, estadoItem, estadoPedido, etiquetaEstado,
  etiquetaPedido, nombreTienda, puedeRetornar, resumenPedido, siguienteEstado, sincronizarPedido,
} from '../lib/logistics';
import { PhotoInput } from '../components/PhotoInput';
import { uid } from '../lib/id';
import { daysFromNow, fmtAudit, nowISO, toLocalInput } from '../lib/dates';
import { formatMoney } from '../lib/measures';
import { userName } from '../lib/selectors';
import { useRealtime } from '../lib/useRealtime';
import type { CashAdvance, PurchaseItem, PurchaseOrder, SeguimientoEstado } from '../types';

const ETIQUETA_VIAJE: Record<string, string> = {
  comprando: 'Comprando en tiendas',
  en_retorno: 'En retorno al taller',
  descargando: 'Descargando en taller',
  finalizado: 'Entregado en el taller',
};

function agruparPorTienda(items: PurchaseItem[]) {
  const grupos = new Map<string, PurchaseItem[]>();
  for (const item of items) {
    const tienda = nombreTienda(item);
    grupos.set(tienda, [...(grupos.get(tienda) ?? []), item]);
  }
  return Array.from(grupos.entries());
}

export function Purchases() {
  useRealtime('Compras: estados, recibos y permisos por comprador');
  const [tab, setTab] = useState('pedidos');
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Compras del taller</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Pedidos, entregas parciales, incidentes y archivo de boletas.</p>
      </div>
      <Tabs
        opciones={[{ id: 'pedidos', label: 'Pedidos' }, { id: 'caja', label: 'Caja chica' }, { id: 'boletas', label: 'Boletas e incidentes' }]}
        activa={tab}
        onChange={setTab}
      />
      {tab === 'pedidos' ? <Pedidos /> : tab === 'caja' ? <CajaChica /> : <Archivo />}
    </div>
  );
}

function Pedidos() {
  const { db, usuario, update, notify, mostrarToast, abrirVoz } = useApp();
  const [nuevo, setNuevo] = useState(false);
  const [comprando, setComprando] = useState<PurchaseOrder | null>(null);
  const [incidente, setIncidente] = useState<PurchaseOrder | null>(null);
  const [seleccion, setSeleccion] = useState<Record<string, string[]>>({});
  const [tiendaInput, setTiendaInput] = useState<Record<string, string>>({});
  const [ordenRuta, setOrdenRuta] = useState<Record<string, string[]>>({});

  const seleccionados = (orderId: string) => seleccion[orderId] ?? [];
  const uidActual = usuario?.id ?? 'u_admin';
  const esComprador = (p: PurchaseOrder) => !!p.buyerId && p.buyerId === uidActual;
  const puedeEditar = (p: PurchaseOrder) => esComprador(p);
  const esSolicitante = (p: PurchaseOrder) => (p.requesterId ?? p.solicitante_id) === uidActual;
  const itemsEnRuta = (p: PurchaseOrder) => {
    const guardado = ordenRuta[p.id];
    if (guardado && guardado.length === p.items.length && guardado.every((id) => p.items.some((i) => i.id === id))) {
      return guardado.map((id) => p.items.find((i) => i.id === id)!);
    }
    return p.items;
  };

  function crearPedido(form: { comprador_id: string; fecha: string; notas: string; items: PurchaseItem[] }) {
    const id = uid('po');
    update((draft) => {
      draft.purchase_orders.unshift({
        id, solicitante_id: uidActual, comprador_id: form.comprador_id, requesterId: uidActual,
        fecha_programada_compra: new Date(form.fecha).toISOString(), estado: 'pendiente', viaje_estado: 'comprando',
        items: form.items, incidentes: [], boletas: [], created_at: nowISO(), updated_at: nowISO(), notas: form.notas,
      });
    });
    notify('Nuevo pedido', `${form.items.length} ítems · compra programada ${fmtAudit(form.fecha)}`, 'compra');
    mostrarToast('Pedido creado');
    setNuevo(false);
  }

  function aceptarPedido(p: PurchaseOrder) {
    const ahora = nowISO();
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === p.id);
      if (!o) return;
      o.buyerId = uidActual;
      o.buyerName = usuario?.nombre ?? 'Comprador';
      o.comprador_id = uidActual;
      o.acceptedAt = ahora;
      o.requesterId = o.requesterId ?? o.solicitante_id;
      o.updated_at = ahora;
    });
    notify('Pedido aceptado', `${p.id.slice(-6)} · ${usuario?.nombre} inicia la compra.`, 'compra', p.requesterId ?? p.solicitante_id);
    mostrarToast('Pedido aceptado · ahora eres el único comprador que puede editarlo');
  }

  function moverEnRuta(p: PurchaseOrder, itemId: string, delta: number) {
    if (!puedeEditar(p)) return;
    const actuales = itemsEnRuta(p).map((i) => i.id);
    const idx = actuales.indexOf(itemId);
    const destino = idx + delta;
    if (idx < 0 || destino < 0 || destino >= actuales.length) return;
    [actuales[idx], actuales[destino]] = [actuales[destino], actuales[idx]];
    setOrdenRuta({ ...ordenRuta, [p.id]: actuales });
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === p.id);
      if (!o) return;
      const porId = new Map(o.items.map((i) => [i.id, i]));
      o.items = actuales.map((id) => porId.get(id)!).filter(Boolean);
      o.updated_at = nowISO();
    });
  }

  function alternarSeleccion(orderId: string, itemId: string) {
    const actual = seleccionados(orderId);
    setSeleccion({
      ...seleccion,
      [orderId]: actual.includes(itemId) ? actual.filter((x) => x !== itemId) : [...actual, itemId],
    });
  }

  function seleccionarTodo(p: PurchaseOrder) {
    const todos = p.items.length > 0 && seleccionados(p.id).length === p.items.length;
    setSeleccion({ ...seleccion, [p.id]: todos ? [] : p.items.map((i) => i.id) });
  }

  function seleccionarTienda(p: PurchaseOrder, tienda: string) {
    const ids = p.items.filter((i) => nombreTienda(i) === tienda).map((i) => i.id);
    const actual = seleccionados(p.id);
    const todo = ids.every((id) => actual.includes(id));
    setSeleccion({
      ...seleccion,
      [p.id]: todo ? actual.filter((id) => !ids.includes(id)) : Array.from(new Set([...actual, ...ids])),
    });
  }

  function ponerEstado(p: PurchaseOrder, ids: string[], estado: SeguimientoEstado) {
    if (!puedeEditar(p)) { mostrarToast('Solo el comprador que aceptó el pedido puede cambiar estados', 'error'); return; }
    if (ids.length === 0) { mostrarToast('Selecciona al menos un material', 'error'); return; }
    const ahora = nowISO();
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === p.id);
      if (!o) return;
      o.items.forEach((i) => {
        if (!ids.includes(i.id)) return;
        i.seguimiento = estado;
        if (estado === 'cargado') i.cargado_en = ahora;
        if (estado === 'descargado') { i.entregado = true; i.entregado_en = ahora; }
        if (estado === 'pendiente') { i.cargado_en = undefined; i.entregado = false; i.entregado_en = undefined; }
      });
      sincronizarPedido(o);
      o.updated_at = ahora;
    });
    mostrarToast(`${ids.length} material(es) · ${etiquetaEstado(estado)}`);
    if (estado === 'cargado') setSeleccion({ ...seleccion, [p.id]: [] });
  }

  function avanzar(p: PurchaseOrder, ids: string[]) {
    if (!puedeEditar(p)) { mostrarToast('Solo el comprador que aceptó el pedido puede avanzar estados', 'error'); return; }
    if (ids.length === 0) { mostrarToast('Selecciona al menos un material', 'error'); return; }
    const ahora = nowISO();
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === p.id);
      if (!o) return;
      o.items.forEach((i) => {
        if (!ids.includes(i.id)) return;
        const siguiente = siguienteEstado(estadoItem(i));
        if (!siguiente) return;
        i.seguimiento = siguiente;
        if (siguiente === 'cargado') i.cargado_en = ahora;
      });
      sincronizarPedido(o);
      o.updated_at = ahora;
    });
    mostrarToast(`${ids.length} material(es) avanzaron de etapa`);
  }

  function asignarTienda(p: PurchaseOrder) {
    if (!puedeEditar(p)) { mostrarToast('Solo el comprador que aceptó el pedido puede asignar tiendas', 'error'); return; }
    const ids = seleccionados(p.id);
    const tienda = (tiendaInput[p.id] ?? '').trim();
    if (ids.length === 0 || !tienda) { mostrarToast('Escribe una tienda y selecciona materiales', 'error'); return; }
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === p.id);
      if (!o) return;
      o.items.forEach((i) => { if (ids.includes(i.id)) i.tienda = tienda; });
      o.updated_at = nowISO();
    });
    mostrarToast(`${ids.length} material(es) → ${tienda}`);
    setTiendaInput({ ...tiendaInput, [p.id]: '' });
  }

  function guardarBoleta(p: PurchaseOrder, item: PurchaseItem, url?: string) {
    if (!puedeEditar(p)) { mostrarToast('Solo el comprador que aceptó el pedido puede adjuntar boletas', 'error'); return; }
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === p.id);
      const i = o?.items.find((x) => x.id === item.id);
      if (!o || !i) return;
      i.boleta_url = url;
      i.cargado_en = i.cargado_en ?? nowISO();
      o.updated_at = nowISO();
    });
    mostrarToast(url ? 'Boleta guardada con la carga' : 'Boleta eliminada');
  }

  function marcarRetornoManual(p: PurchaseOrder, marcado: boolean) {
    if (!puedeEditar(p)) return;
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === p.id);
      if (!o) return;
      o.retorno_manual = marcado;
      o.updated_at = nowISO();
    });
  }

  function iniciarRetorno(p: PurchaseOrder) {
    if (!puedeEditar(p)) return;
    if (!puedeRetornar(p)) { mostrarToast('Aún hay materiales por recoger', 'error'); return; }
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === p.id);
      if (!o) return;
      o.viaje_estado = 'en_retorno';
      o.retorno_iniciado_at = nowISO();
      sincronizarPedido(o);
      o.updated_at = nowISO();
    });
    notify('Compra en retorno', `El pedido ${p.id.slice(-6)} va de vuelta al taller.`, 'compra', p.comprador_id);
    mostrarToast('Viaje de retorno iniciado');
  }

  function iniciarDescarga(p: PurchaseOrder) {
    if (!puedeEditar(p)) return;
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === p.id);
      if (!o) return;
      o.viaje_estado = 'descargando';
      o.descarga_iniciada_at = nowISO();
      sincronizarPedido(o);
      o.updated_at = nowISO();
    });
    mostrarToast('Descargando materiales en el taller');
  }

  function finalizar(p: PurchaseOrder) {
    if (!puedeEditar(p)) return;
    const ahora = nowISO();
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === p.id);
      if (!o) return;
      o.viaje_estado = 'finalizado';
      o.estado = 'finalizado';
      o.finalizado_at = ahora;
      o.updated_at = ahora;
      o.items.forEach((i) => {
        i.seguimiento = 'descargado';
        i.entregado = true;
        i.entregado_en = ahora;
        i.cantidad_comprada = Math.max(i.cantidad_comprada, i.cantidad);
        i.estado = 'comprado';
      });
    });
    const solicitantes = Array.from(new Set(p.items.map((i) => i.solicitado_por || p.solicitante_id)));
    solicitantes.forEach((id) => {
      notify(
        'Materiales en taller para confirmar',
        `Pedido ${p.id.slice(-6)} (${userName(db, p.solicitante_id)}): tus materiales están descargados. Confirma la recepción en tu inventario personal.`,
        'compra', id,
      );
    });
    setSeleccion({ ...seleccion, [p.id]: [] });
    mostrarToast(`Pedido finalizado · ${solicitantes.length} notificación(es) enviadas`);
  }

  function confirmarRecepcion(p: PurchaseOrder) {
    if (!esSolicitante(p)) { mostrarToast('Solo quien solicitó el pedido puede confirmar la recepción', 'error'); return; }
    const ahora = nowISO();
    const creados: string[] = [];
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === p.id);
      if (!o) return;
      o.items.forEach((i) => {
        if (!i.entregado || i.receiptConfirmed || (i.solicitado_por ?? o.solicitante_id) !== uidActual) return;
        i.receiptConfirmed = true;
        i.receiptConfirmedAt = ahora;
        const itemId = uid('pinv');
        creados.push(itemId);
        i.inventoryItemId = itemId;
        draft.personal_inventory.unshift({
          id: itemId, owner_user_id: uidActual,
          nombre_objeto: i.nombre, cantidad: i.cantidad_comprada || i.cantidad, unidad: i.unidad,
          ubicacion_guardado: 'Taller — recibido de compra', notas: `Recibido del pedido ${p.id.slice(-6)} · ${fmtAudit(ahora)}`,
          foto_url: i.boleta_url, created_at: ahora, updated_at: ahora,
        });
      });
      o.updated_at = ahora;
    });
    notify('Recepción confirmada', `${creados.length} material(es) agregados a tu inventario personal.`, 'compra', uidActual);
    mostrarToast(creados.length ? `${creados.length} material(es) confirmados en tu inventario` : 'No hay materiales pendientes de confirmación');
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setNuevo(true)}><Plus size={17} /> Nuevo pedido</Button>
        <Button variant="secondary" onClick={abrirVoz}><Send size={16} /> Pedir por voz</Button>
      </div>
      <div className="space-y-3">
        {db.purchase_orders.map((p) => {
          const totalPedido = p.items.reduce((a, i) => a + i.cantidad * i.costo_unitario, 0);
          const totalComprado = p.items.reduce((a, i) => a + i.cantidad_comprada * i.costo_unitario, 0);
          const pendientes = p.items.filter((i) => i.cantidad_comprada < i.cantidad).length;
          const viaje = p.viaje_estado ?? 'comprando';
          const resumen = resumenPedido(p);
          const ids = seleccionados(p.id);
          const todos = p.items.length > 0 && ids.length === p.items.length;
          const editable = puedeEditar(p);
          const sinComprador = !p.buyerId;
          const porConfirmar = p.items.filter((i) => i.entregado && !i.receiptConfirmed && (i.solicitado_por ?? p.solicitante_id) === uidActual).length;
          return (
            <Card key={p.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ClipboardList size={17} className="text-wood-600 dark:text-wood-400" />
                    <p className="font-extrabold">Pedido de {userName(db, p.solicitante_id)}</p>
                    <EstadoLogisticoVisual estado={estadoPedido(p)} size={18} className="text-sky-600 dark:text-sky-400" />
                    <Badge color={colorPedido(p)}>{etiquetaPedido(p)}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">Comprador: <b>{p.buyerName ?? userName(db, p.buyerId ?? p.comprador_id)}</b> · Programado: {fmtAudit(p.fecha_programada_compra)}</p>
                  {sinComprador ? (
                    <p className="mt-1 text-xs font-bold text-sky-700 dark:text-sky-300">Sin comprador asignado · cualquier operario puede aceptar el pedido</p>
                  ) : !editable ? (
                    <p className="mt-1 flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-300"><Lock size={13} /> En gestión por {p.buyerName ?? userName(db, p.buyerId ?? '')} (Solo seguimiento)</p>
                  ) : (
                    <p className="mt-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">Tu pedido · solo tú puedes editar estados y la ruta</p>
                  )}
                  {p.acceptedAt && <p className="mt-0.5 text-[10px] text-slate-400">Aceptado: {fmtAudit(p.acceptedAt)}</p>}
                  <AuditStamp fecha={p.created_at} autor={userName(db, p.solicitante_id)} />
                </div>
                <div className="text-right">
                  <p className="tabular text-lg font-extrabold">{formatMoney(totalPedido)}</p>
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">Comprado: {formatMoney(totalComprado)}</p>
                </div>
              </div>

              {p.notas && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800">{p.notas}</p>}
              {p.origen_voz_texto && <p className="mt-1 text-xs italic text-slate-500">🎙 “{p.origen_voz_texto}”</p>}

              {sinComprador && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 dark:border-sky-800 dark:bg-sky-950/20">
                  <p className="text-xs text-slate-600 dark:text-slate-300">Nadie ha tomado este pedido. Acepta para ser el único comprador que gestione estados, ruta y boletas.</p>
                  <Button size="sm" onClick={() => aceptarPedido(p)}><CheckCircle2 size={15} /> Aceptar pedido / Iniciar compra</Button>
                </div>
              )}

              <div className="mt-3 rounded-xl border border-wood-200 bg-wood-50/50 p-3 dark:border-wood-800 dark:bg-wood-950/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-extrabold">Selección múltiple · {ids.length} de {p.items.length} material(es)</p>
                  {!editable && <p className="flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300"><Lock size={12} /> Solo seguimiento en vivo</p>}
                  <div className="flex gap-2">
                    {editable && <button onClick={() => seleccionarTodo(p)} className="text-xs font-bold text-wood-700 dark:text-wood-300">{todos ? 'Quitar todo' : 'Seleccionar todo'}</button>}
                    {editable && ids.length > 0 && <button onClick={() => setSeleccion({ ...seleccion, [p.id]: [] })} className="text-xs font-bold text-slate-500">Limpiar</button>}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {editable && SEGUIMIENTO_OPCIONES.map((op) => (
                    <Button key={op.value} size="sm" variant={op.value === 'cargado' ? 'primary' : 'secondary'} disabled={ids.length === 0} onClick={() => ponerEstado(p, ids, op.value)}>
                      <EstadoLogisticoVisual estado={op.value} size={14} /> {op.label}
                    </Button>
                  ))}
                  {editable && <Button size="sm" variant="secondary" disabled={ids.length === 0} onClick={() => avanzar(p, ids)}>Avanzar un paso</Button>}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {editable && <>
                    <Input
                      className="max-w-xs"
                      value={tiendaInput[p.id] ?? ''}
                      onChange={(e) => setTiendaInput({ ...tiendaInput, [p.id]: e.target.value })}
                      placeholder="Tienda para la selección (ej. Sodimac)"
                    />
                    <Button size="sm" variant="secondary" disabled={ids.length === 0} onClick={() => asignarTienda(p)}><Store size={14} /> Asignar tienda</Button>
                  </>}
                </div>
              </div>

              <div className="mt-3">
                {agruparPorTienda(p.items).map(([tienda, items]) => {
                  const groupIds = items.map((i) => i.id);
                  const todoGrupo = groupIds.every((id) => ids.includes(id));
                  return (
                    <div key={tienda} className="mt-3">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-600 dark:text-slate-300"><Store size={14} /> {tienda} <span className="font-medium text-slate-400">({items.length})</span></p>
                        {editable && <button onClick={() => seleccionarTienda(p, tienda)} className="text-[11px] font-bold text-wood-700 dark:text-wood-300">{todoGrupo ? 'Quitar tienda' : 'Seleccionar tienda'}</button>}
                      </div>
                      <div className="space-y-1.5">
                        {items.map((i) => {
                          const estado = estadoItem(i);
                          const siguiente = siguienteEstado(estado);
                          const seleccionado = ids.includes(i.id);
                          const progreso = i.cantidad ? (i.cantidad_comprada / i.cantidad) * 100 : 0;
                          const opciones = estado === 'descargado'
                            ? [...SEGUIMIENTO_OPCIONES, { value: 'descargado' as const, label: 'Descargado en taller' }]
                            : SEGUIMIENTO_OPCIONES;
                          return (
                            <div key={i.id} className={`rounded-xl border p-2.5 ${seleccionado ? 'border-wood-400 bg-wood-50/60 dark:bg-wood-950/20' : 'border-slate-100 dark:border-slate-800'}`}>
                              <div className="flex items-start gap-2">
                                <input
                                  type="checkbox"
                                  checked={seleccionado}
                                  disabled={!editable}
                                  onChange={() => alternarSeleccion(p.id, i.id)}
                                  aria-label={`Seleccionar ${i.nombre}`}
                                  className="mt-0.5 h-5 w-5 shrink-0 accent-wood-600"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <EstadoLogisticoVisual
                                      estado={estado}
                                      size={17}
                                      className={estado === 'pendiente' ? 'text-slate-400' : estado === 'cargando' ? 'text-amber-600' : 'text-emerald-600'}
                                    />
                                    <span className="text-sm font-semibold">{i.nombre}</span>
                                    <Badge color={SEGUIMIENTO_COLOR[estado]}>{etiquetaEstado(estado)}</Badge>
                                    {i.entregado && <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-600"><Check size={13} /> Entregado</span>}
                                    <span className="tabular text-xs text-slate-500">{i.cantidad_comprada}/{i.cantidad} {i.unidad}</span>
                                  </div>
                                  {i.instrucciones && <p className="mt-1 text-[11px] italic text-wood-700 dark:text-wood-300">✂ {i.instrucciones}</p>}
                                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                    <div className={`h-full rounded-full ${progreso >= 100 ? 'bg-emerald-500' : progreso > 0 ? 'bg-amber-500' : 'bg-slate-400'}`} style={{ width: `${Math.min(100, progreso)}%` }} />
                                  </div>
                                  <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <select
                                      className="input min-h-9 py-1 text-xs"
                                      value={estado}
                                      disabled={!editable}
                                      onChange={(e) => ponerEstado(p, [i.id], e.target.value as SeguimientoEstado)}
                                      aria-label={`Estado de ${i.nombre}`}
                                    >
                                      {opciones.map((op) => <option key={op.value} value={op.value}>{op.label}</option>)}
                                    </select>
                                    {editable && siguiente && (
                                      <Button size="sm" variant="secondary" onClick={() => avanzar(p, [i.id])}>Avanzar <Check size={13} /></Button>
                                    )}
                                    {editable && (
                                      <span className="flex items-center gap-1" title="Reordenar ruta de materiales">
                                        <Route size={13} className="text-slate-400" />
                                        <button onClick={() => moverEnRuta(p, i.id, -1)} className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={`Subir ${i.nombre} en la ruta`}><ArrowUp size={13} /></button>
                                        <button onClick={() => moverEnRuta(p, i.id, 1)} className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={`Bajar ${i.nombre} en la ruta`}><ArrowDown size={13} /></button>
                                      </span>
                                    )}
                                    {i.boleta_url && <img src={i.boleta_url} className="h-8 w-8 rounded object-cover" alt="Boleta de la tienda" />}
                                  </div>
                                  {editable && (estado === 'cargado' || i.boleta_url) && (
                                    <div className="mt-2 max-w-xs">
                                      <PhotoInput compact label="Boleta de esta tienda (opcional)" value={i.boleta_url} onChange={(url) => guardarBoleta(p, i, url)} />
                                    </div>
                                  )}
                                  {i.receiptConfirmed && <p className="mt-1 text-[10px] font-bold text-emerald-600">✓ Recepcionado en inventario personal · {fmtAudit(i.receiptConfirmedAt ?? i.entregado_en ?? nowISO())}</p>}
                                  {i.cargado_en && (
                                    <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                                      <CheckCircle2 size={11} /> Cargado y asegurado · {fmtAudit(i.cargado_en)}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {p.incidentes.length > 0 && (
                <div className="mt-3 space-y-1">
                  {p.incidentes.map((inc) => (
                    <div key={inc.id} className="flex gap-2 rounded-lg bg-red-50 p-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
                      <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                      <div><b>{inc.tipo}:</b> {inc.nota}<AuditStamp fecha={inc.fecha_hora} /></div>
                    </div>
                  ))}
                </div>
              )}

              {p.boletas.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {p.boletas.map((b) => (
                    <div key={b.id} className="flex items-center gap-2 rounded-lg bg-slate-100 px-2 py-1 text-xs dark:bg-slate-800">
                      <FileImage size={14} /> {b.url ? <img src={b.url} className="h-8 w-8 rounded object-cover" alt="Boleta" /> : null}
                      <span className="tabular font-bold">{formatMoney(b.monto)}</span><AuditStamp fecha={b.fecha_hora} />
                    </div>
                  ))}
                </div>
              )}

              <div className={`mt-3 rounded-xl border p-3 ${viaje === 'finalizado' ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/20' : 'border-sky-200 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/20'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <EstadoLogisticoVisual
                      estado={viaje === 'comprando' ? estadoPedido(p) : viaje}
                      size={20}
                      className="text-sky-700 dark:text-sky-300"
                    />
                    <div>
                      <p className="text-sm font-extrabold">Etapas finales del viaje</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {ETIQUETA_VIAJE[viaje] ?? ETIQUETA_VIAJE.comprando} · {resumen.pendientes} pendiente(s), {resumen.cargados} cargado(s)
                      </p>
                    </div>
                  </div>
                  <Badge color={colorPedido(p)}>{etiquetaPedido(p)}</Badge>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {!editable && <p className="flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300"><Lock size={12} /> Solo seguimiento · {p.buyerName ?? userName(db, p.buyerId ?? '')} controla el viaje</p>}
                  {editable && viaje === 'comprando' && (
                    <>
                      <label className="flex min-h-10 items-center gap-2 rounded-lg bg-white/70 px-2 text-xs dark:bg-slate-900/40">
                        <input type="checkbox" checked={!!p.retorno_manual} onChange={(e) => marcarRetornoManual(p, e.target.checked)} className="h-4 w-4" />
                        Ya inicié el regreso (aunque falten materiales)
                      </label>
                      <Button size="sm" disabled={!puedeRetornar(p)} onClick={() => iniciarRetorno(p)}>
                        <EstadoLogisticoVisual estado="en_retorno" size={15} /> En retorno al taller
                      </Button>
                      {!puedeRetornar(p) && <p className="self-center text-[11px] text-amber-700 dark:text-amber-300">Faltan {resumen.pendientes} material(es) por recoger.</p>}
                    </>
                  )}
                  {editable && viaje === 'en_retorno' && (
                    <>
                      <Button size="sm" onClick={() => iniciarDescarga(p)}><EstadoLogisticoVisual estado="descargando" size={15} /> Descargando en taller</Button>
                      {p.retorno_iniciado_at && <AuditStamp fecha={p.retorno_iniciado_at} />}
                    </>
                  )}
                  {editable && viaje === 'descargando' && (
                    <>
                      <Button size="sm" onClick={() => finalizar(p)}><CheckCircle2 size={15} /> Finalizar pedido</Button>
                      {p.descarga_iniciada_at && <AuditStamp fecha={p.descarga_iniciada_at} />}
                    </>
                  )}
                  {viaje === 'finalizado' && (
                    <span className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                      <Check size={16} /> Pedido finalizado · notificaciones enviadas
                      {p.finalizado_at && <AuditStamp fecha={p.finalizado_at} />}
                    </span>
                  )}
                  {esSolicitante(p) && porConfirmar > 0 && (
                    <Button size="sm" variant="secondary" onClick={() => confirmarRecepcion(p)}><PackageCheck size={15} /> Confirmar recepción en mi inventario ({porConfirmar})</Button>
                  )}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {editable && pendientes > 0 && viaje !== 'finalizado' && <Button size="sm" onClick={() => setComprando(p)}><PackageCheck size={15} /> Registrar compra</Button>}
                <Button size="sm" variant="secondary" onClick={() => setIncidente(p)}><AlertTriangle size={15} /> Reportar incidente</Button>
              </div>
            </Card>
          );
        })}
        {db.purchase_orders.length === 0 && <Card><EmptyState icono={<ClipboardList size={22} />} titulo="Sin pedidos" texto="Crea el primer pedido de materiales." /></Card>}
      </div>

      <NuevoPedido open={nuevo} onClose={() => setNuevo(false)} onCrear={crearPedido} />
      <CompraParcial order={comprando} onClose={() => setComprando(null)} />
      <Incidente order={incidente} onClose={() => setIncidente(null)} />
    </>
  );
}

function NuevoPedido({ open, onClose, onCrear }: { open: boolean; onClose: () => void; onCrear: (f: { comprador_id: string; fecha: string; notas: string; items: PurchaseItem[] }) => void }) {
  const { db, usuario } = useApp();
  const [comprador, setComprador] = useState(usuario?.id ?? 'u_admin');
  const [fecha, setFecha] = useState(toLocalInput(daysFromNow(1, 9)));
  const [notas, setNotas] = useState('');
  const [items, setItems] = useState<PurchaseItem[]>([{ id: uid('pi'), nombre: '', cantidad: 1, cantidad_comprada: 0, unidad: 'unidad', costo_unitario: 0, estado: 'pendiente', seguimiento: 'pendiente', tienda: '', solicitado_por: usuario?.id ?? 'u_admin', created_at: nowISO() }]);

  function crear() {
    const limpios = items.filter((i) => i.nombre.trim() && i.cantidad > 0);
    if (limpios.length === 0) return;
    onCrear({ comprador_id: comprador, fecha, notas, items: limpios });
    setItems([{ id: uid('pi'), nombre: '', cantidad: 1, cantidad_comprada: 0, unidad: 'unidad', costo_unitario: 0, estado: 'pendiente', seguimiento: 'pendiente', tienda: '', solicitado_por: usuario?.id ?? 'u_admin', created_at: nowISO() }]);
    setNotas('');
  }

  return (
    <Modal open={open} onClose={onClose} title="Nuevo pedido de compra" ancho="max-w-2xl">
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="Quién va a comprar" value={comprador} onChange={(e) => setComprador(e.target.value)}>
          {db.users.filter((u) => u.activo).map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
        </Select>
        <Input label="Fecha programada" type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </div>
      <div className="mt-4">
        <SectionTitle title="Ítems del pedido" />
        <div className="space-y-2">
          {items.map((item, idx) => (
            <div key={item.id} className="grid grid-cols-[1.4fr_.6fr_.7fr_.8fr_44px] gap-1.5">
              <Select
                value={db.materials_catalog.some((m) => m.nombre === item.nombre) ? item.nombre : ''}
                onChange={(e) => {
                  const m = db.materials_catalog.find((x) => x.nombre === e.target.value);
                  setItems(items.map((x, j) => j === idx ? { ...x, nombre: m?.nombre ?? '', unidad: m?.unidad ?? 'unidad', costo_unitario: m?.costo_base ?? 0 } : x));
                }}
              >
                <option value="">Elegir del catálogo…</option>
                {db.materials_catalog.map((m) => <option key={m.id} value={m.nombre}>{m.nombre}</option>)}
              </Select>
              <Input type="number" min="1" value={item.cantidad} onChange={(e) => setItems(items.map((x, j) => j === idx ? { ...x, cantidad: Number(e.target.value) } : x))} placeholder="Cant." />
              <Input value={item.unidad} onChange={(e) => setItems(items.map((x, j) => j === idx ? { ...x, unidad: e.target.value } : x))} placeholder="Unidad" />
              <Input type="number" min="0" value={item.costo_unitario} onChange={(e) => setItems(items.map((x, j) => j === idx ? { ...x, costo_unitario: Number(e.target.value) } : x))} placeholder="Costo" />
              <button onClick={() => setItems(items.filter((_, j) => j !== idx))} className="flex h-11 w-11 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40" aria-label="Quitar">✕</button>
              <Input className="col-span-2" value={item.nombre} onChange={(e) => setItems(items.map((x, j) => j === idx ? { ...x, nombre: e.target.value } : x))} placeholder="O escribir material libre…" />
              <Input className="col-span-2" value={item.tienda ?? ''} onChange={(e) => setItems(items.map((x, j) => j === idx ? { ...x, tienda: e.target.value } : x))} placeholder="Tienda (ej. Sodimac)" />
            </div>
          ))}
        </div>
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => setItems([...items, { id: uid('pi'), nombre: '', cantidad: 1, cantidad_comprada: 0, unidad: 'unidad', costo_unitario: 0, estado: 'pendiente', seguimiento: 'pendiente', tienda: '', solicitado_por: usuario?.id ?? 'u_admin', created_at: nowISO() }])}><Plus size={14} /> Agregar ítem</Button>
      </div>
      <div className="mt-3"><Textarea label="Notas" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Indicaciones para el comprador" /></div>
      <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button onClick={crear}>Crear pedido</Button></div>
    </Modal>
  );
}

function CompraParcial({ order, onClose }: { order: PurchaseOrder | null; onClose: () => void }) {
  const { usuario, update, notify, mostrarToast } = useApp();
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [costos, setCostos] = useState<Record<string, number>>({});
  const [foto, setFoto] = useState<string | undefined>();
  const [montoBoleta, setMontoBoleta] = useState(0);

  if (!order) return null;

  function registrar() {
    const comprados = order!.items.filter((i) => (cantidades[i.id] ?? 0) > 0);
    if (comprados.length === 0) { mostrarToast('Marca al menos un ítem comprado', 'error'); return; }
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === order!.id);
      if (!o) return;
      for (const item of o.items) {
        const cant = Math.min(item.cantidad, cantidades[item.id] ?? 0);
        if (cant > 0) {
          item.cantidad_comprada += cant;
          item.costo_unitario = costos[item.id] ?? item.costo_unitario;
          item.estado = item.cantidad_comprada >= item.cantidad ? 'comprado' : 'pendiente';
        }
      }
      const pendiente = o.items.some((i) => i.cantidad_comprada < i.cantidad);
      o.estado = pendiente ? 'parcial' : 'finalizado';
      o.updated_at = nowISO();
      o.boletas.push({ id: uid('bol'), url: foto ?? '', monto: montoBoleta || comprados.reduce((a, i) => a + (cantidades[i.id] ?? 0) * (costos[i.id] ?? i.costo_unitario), 0), fecha_hora: nowISO(), usuario_id: usuario?.id ?? 'u_admin' });
    });
    notify('Compra registrada', `${comprados.length} ítems · pendientes en el pedido`, 'compra', order!.solicitante_id);
    mostrarToast('Compra parcial registrada');
    setFoto(undefined); setCantidades({}); setCostos({}); setMontoBoleta(0);
    onClose();
  }

  return (
    <Modal open={!!order} onClose={onClose} title="Registrar compra parcial" ancho="max-w-2xl">
      <p className="mb-3 text-xs text-slate-500">Marca la cantidad realmente comprada. El saldo queda pendiente automáticamente.</p>
      <div className="space-y-2">
        {order.items.filter((i) => i.cantidad_comprada < i.cantidad).map((i) => (
          <div key={i.id} className="grid grid-cols-[1fr_100px_100px] items-center gap-2 rounded-xl bg-slate-50 p-2 dark:bg-slate-800">
            <div><p className="text-sm font-bold">{i.nombre}</p><p className="text-[11px] text-slate-500">Faltan {i.cantidad - i.cantidad_comprada} {i.unidad}</p></div>
            <Input type="number" min="0" max={i.cantidad - i.cantidad_comprada} value={cantidades[i.id] ?? 0} onChange={(e) => setCantidades({ ...cantidades, [i.id]: Number(e.target.value) })} placeholder="Comprado" />
            <Input type="number" min="0" value={costos[i.id] ?? i.costo_unitario} onChange={(e) => setCostos({ ...costos, [i.id]: Number(e.target.value) })} placeholder="Costo" />
          </div>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <PhotoInput label="Foto de la boleta" value={foto} onChange={setFoto} compact />
        <div>
          <Input label="Monto total de la boleta (S/)" type="number" min="0" value={montoBoleta} onChange={(e) => setMontoBoleta(Number(e.target.value))} />
          <p className="mt-2 flex items-center gap-1 text-xs text-slate-500"><Camera size={13} /> La foto se comprime a menos de 150 KB y se guarda con fecha/hora.</p>
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button onClick={registrar}><CheckCircle2 size={16} /> Guardar compra</Button></div>
    </Modal>
  );
}

function Incidente({ order, onClose }: { order: PurchaseOrder | null; onClose: () => void }) {
  const { usuario, update, notify, mostrarToast, setPage } = useApp();
  const [tipo, setTipo] = useState<'Subió de precio' | 'Bajó de precio' | 'Sin stock / Cambio de marca' | 'Otro'>('Subió de precio');
  const [nota, setNota] = useState('');
  const [foto, setFoto] = useState<string | undefined>();

  if (!order) return null;

  function guardar() {
    if (!nota.trim()) { mostrarToast('Describe el incidente', 'error'); return; }
    update((draft) => {
      const o = draft.purchase_orders.find((x) => x.id === order!.id);
      o?.incidentes.push({ id: uid('inc'), tipo, nota, foto_url: foto, fecha_hora: nowISO(), usuario_id: usuario?.id ?? 'u_admin' });
      draft.workshop_feed.unshift({
        id: uid('feed'), autor_id: usuario?.id ?? 'u_admin', tipo: 'alerta', titulo: `Incidente: ${tipo}`,
        mensaje: `${nota} (Pedido de ${userName(draft, o?.solicitante_id ?? '')})`, foto_url: foto, comentarios: [], created_at: nowISO(),
      });
    });
    notify(`Incidente: ${tipo}`, nota, 'alerta');
    mostrarToast('Incidente reportado y publicado en el muro');
    setNota(''); setFoto(undefined); onClose();
  }

  return (
    <Modal open={!!order} onClose={onClose} title="Reportar incidente de compra">
      <div className="space-y-3">
        <Select label="Tipo de incidente" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
          <option>Subió de precio</option><option>Bajó de precio</option><option>Sin stock / Cambio de marca</option><option>Otro</option>
        </Select>
        <Textarea label="¿Qué pasó?" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. La melamina subió de S/ 89 a S/ 92" />
        <PhotoInput label="Foto de la boleta" value={foto} onChange={setFoto} />
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button onClick={guardar}><AlertTriangle size={16} /> Reportar</Button>
      </div>
      <button onClick={() => setPage('inicio')} className="mt-2 text-xs text-slate-400">Ver avisos en el muro del taller →</button>
    </Modal>
  );
}

function CajaChica() {
  const { db, usuario, update, notify, mostrarToast } = useApp();
  const [nuevo, setNuevo] = useState(false);
  const [monto, setMonto] = useState(300);
  const [concepto, setConcepto] = useState('');
  const [rendicion, setRendicion] = useState<CashAdvance | null>(null);
  const [entregado, setEntregado] = useState(0);
  const [parcial, setParcial] = useState(false);

  function crear() {
    update((draft) => {
      draft.cash_advances.unshift({
        id: uid('ca'), user_id: usuario?.id ?? 'u_admin', monto_entregado: monto, monto_gastado: 0,
        vuelto_pendiente: monto, estado_rendicion: 'medio_saldo', concepto, created_at: nowISO(),
        historial: [{ id: uid('ch'), fecha_hora: nowISO(), descripcion: `Entrega de caja chica${concepto ? ` · ${concepto}` : ''}`, monto, usuario_id: usuario?.id ?? 'u_admin' }],
      });
    });
    notify('Caja chica entregada', `${formatMoney(monto)} a ${usuario?.nombre}`, 'info');
    setNuevo(false); setConcepto(''); mostrarToast('Anticipo registrado');
  }

  function rendir() {
    if (!rendicion) return;
    const montoARendir = parcial ? entregado : rendicion.vuelto_pendiente;
    update((draft) => {
      const c = draft.cash_advances.find((x) => x.id === rendicion.id);
      if (!c) return;
      const aplicado = Math.min(c.vuelto_pendiente, montoARendir);
      c.monto_gastado += aplicado;
      c.vuelto_pendiente = Math.max(0, c.vuelto_pendiente - aplicado);
      c.estado_rendicion = c.vuelto_pendiente === 0 ? 'saldada' : 'medio_saldo';
      c.historial.push({ id: uid('ch'), fecha_hora: nowISO(), descripcion: parcial ? 'Rendición parcial' : 'Rendición total / cuenta saldada', monto: aplicado, usuario_id: usuario?.id ?? 'u_admin' });
    });
    mostrarToast('Rendición registrada'); setRendicion(null); setParcial(false); setEntregado(0);
  }

  return (
    <>
      <div className="flex justify-end"><Button onClick={() => setNuevo(true)}><Plus size={17} /> Entregar caja chica</Button></div>
      <div className="grid gap-3 md:grid-cols-2">
        {db.cash_advances.map((c) => (
          <Card key={c.id}>
            <div className="flex items-center gap-2"><Wallet size={17} className="text-wood-600 dark:text-wood-400" /><p className="font-extrabold">{userName(db, c.user_id)}</p><Badge color={c.estado_rendicion === 'saldada' ? 'green' : 'amber'}>{c.estado_rendicion === 'saldada' ? 'Cuenta saldada' : 'A medio saldo'}</Badge></div>
            {c.concepto && <p className="mt-1 text-xs text-slate-500">{c.concepto}</p>}
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
              <p>Entregado: <b className="tabular">{formatMoney(c.monto_entregado)}</b></p>
              <p>Gastado: <b className="tabular">{formatMoney(c.monto_gastado)}</b></p>
              <p>Vuelto: <b className="tabular text-amber-600">{formatMoney(c.vuelto_pendiente)}</b></p>
            </div>
            <div className="mt-2"><AuditStamp fecha={c.created_at} /></div>
            {c.vuelto_pendiente > 0 && <Button size="sm" className="mt-3" onClick={() => { setRendicion(c); setEntregado(c.vuelto_pendiente); setParcial(false); }}>Registrar rendición</Button>}
          </Card>
        ))}
      </div>
      <Modal open={nuevo} onClose={() => setNuevo(false)} title="Entregar caja chica">
        <div className="space-y-3">
          <Input label="Monto entregado (S/)" type="number" min="0" value={monto} onChange={(e) => setMonto(Number(e.target.value))} />
          <Input label="Concepto" value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder="Ej. Compra de la semana" />
        </div>
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setNuevo(false)}>Cancelar</Button><Button onClick={crear}>Entregar</Button></div>
      </Modal>
      <Modal open={!!rendicion} onClose={() => setRendicion(null)} title="Rendir cuenta">
        {rendicion && (
          <div className="space-y-3">
            <p className="text-sm">Vuelto pendiente: <b className="tabular">{formatMoney(rendicion.vuelto_pendiente)}</b></p>
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={parcial} onChange={(e) => setParcial(e.target.checked)} className="h-5 w-5" /> A medio saldo (entrega parcial)</label>
            {parcial && <Input label="Monto que se entrega (S/)" type="number" min="0" max={rendicion.vuelto_pendiente} value={entregado} onChange={(e) => setEntregado(Number(e.target.value))} />}
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setRendicion(null)}>Cancelar</Button><Button onClick={rendir}>{parcial ? 'Guardar entrega parcial' : 'Marcar cuenta saldada'}</Button></div>
          </div>
        )}
      </Modal>
    </>
  );
}

function Archivo() {
  const { db } = useApp();
  const boletas = db.purchase_orders.flatMap((p) => p.boletas.map((b) => ({ ...b, pedido: p })));
  const incidentes = db.purchase_orders.flatMap((p) => p.incidentes.map((i) => ({ ...i, pedido: p })));
  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle title="Archivo histórico de boletas" subtitle="Fotos comprimidas guardadas permanentemente" />
        {boletas.length === 0 ? <EmptyState icono={<FileImage size={20} />} titulo="Sin boletas" texto="Registra una compra para archivar la boleta." /> : (
          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
            {boletas.map((b) => (
              <div key={b.id} className="rounded-xl border border-slate-100 p-2 dark:border-slate-800">
                {b.url ? <img src={b.url} className="h-32 w-full rounded-lg object-cover" alt="Boleta" /> : <div className="flex h-32 items-center justify-center rounded-lg bg-slate-100 text-slate-400 dark:bg-slate-800"><FileImage size={28} /></div>}
                <p className="tabular mt-2 font-bold">{formatMoney(b.monto)}</p>
                <AuditStamp fecha={b.fecha_hora} autor={userName(db, b.usuario_id)} />
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <SectionTitle title="Incidentes registrados" />
        {incidentes.length === 0 ? <EmptyState titulo="Sin incidentes" /> : (
          <div className="space-y-2">
            {incidentes.map((i) => (
              <div key={i.id} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                <div className="flex items-center gap-2"><Badge color="red">{i.tipo}</Badge><AuditStamp fecha={i.fecha_hora} autor={userName(db, i.usuario_id)} /></div>
                <p className="mt-1 text-sm">{i.nota}</p>
                {i.foto_url && <img src={i.foto_url} alt="Incidente" className="mt-2 h-28 rounded-lg object-cover" />}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
