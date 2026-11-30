import { useState } from 'react';
import { AlertTriangle, Camera, CheckCircle2, ClipboardList, FileImage, PackageCheck, Plus, Send, Truck, Wallet } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Badge, Button, Card, EmptyState, Input, Modal, SectionTitle, Select, Tabs, Textarea, AuditStamp, TruckEnCamino } from '../components/UI';
import { PhotoInput } from '../components/PhotoInput';
import { uid } from '../lib/id';
import { daysFromNow, fmtAudit, nowISO, toLocalInput } from '../lib/dates';
import { formatMoney } from '../lib/measures';
import { userName } from '../lib/selectors';
import type { CashAdvance, PurchaseItem, PurchaseOrder } from '../types';

const ESTADOS: Record<string, { color: 'slate' | 'blue' | 'amber' | 'green'; label: string }> = {
  pendiente: { color: 'slate', label: 'Pendiente' },
  en_camino: { color: 'blue', label: 'En camino · Yendo a comprar' },
  parcial: { color: 'amber', label: 'Parcial' },
  finalizado: { color: 'green', label: 'Finalizado' },
};

export function Purchases() {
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

  function crearPedido(form: { comprador_id: string; fecha: string; notas: string; items: PurchaseItem[] }) {
    const id = uid('po');
    update((draft) => {
      draft.purchase_orders.unshift({
        id, solicitante_id: usuario?.id ?? 'u_admin', comprador_id: form.comprador_id,
        fecha_programada_compra: new Date(form.fecha).toISOString(), estado: 'pendiente',
        items: form.items, incidentes: [], boletas: [], created_at: nowISO(), updated_at: nowISO(), notas: form.notas,
      });
    });
    notify('Nuevo pedido', `${form.items.length} ítems · compra programada ${fmtAudit(form.fecha)}`, 'compra');
    mostrarToast('Pedido creado');
    setNuevo(false);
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
          const info = ESTADOS[p.estado] ?? ESTADOS.pendiente;
          return (
            <Card key={p.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ClipboardList size={17} className="text-wood-600 dark:text-wood-400" />
                    <p className="font-extrabold">Pedido de {userName(db, p.solicitante_id)}</p>
                    {p.estado === 'en_camino' && <TruckEnCamino size={18} className="text-sky-600 dark:text-sky-400" />}
                    <Badge color={info.color}>{info.label}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">Comprador: <b>{userName(db, p.comprador_id)}</b> · Programado: {fmtAudit(p.fecha_programada_compra)}</p>
                  <AuditStamp fecha={p.created_at} autor={userName(db, p.solicitante_id)} />
                </div>
                <div className="text-right">
                  <p className="tabular text-lg font-extrabold">{formatMoney(totalPedido)}</p>
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">Comprado: {formatMoney(totalComprado)}</p>
                </div>
              </div>

              {p.notas && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800">{p.notas}</p>}
              {p.origen_voz_texto && <p className="mt-1 text-xs italic text-slate-500">🎙 “{p.origen_voz_texto}”</p>}

              <div className="mt-3 space-y-1.5">
                {p.items.map((i) => {
                  const progreso = i.cantidad ? (i.cantidad_comprada / i.cantidad) * 100 : 0;
                  return (
                    <div key={i.id} className="rounded-xl border border-slate-100 p-2.5 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-semibold">{i.nombre}</span>
                        <span className="tabular text-xs text-slate-500">{i.cantidad_comprada}/{i.cantidad} {i.unidad}</span>
                      </div>
                      {i.instrucciones && <p className="mt-1 text-[11px] italic text-wood-700 dark:text-wood-300">✂ {i.instrucciones}</p>}
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div className={`h-full rounded-full ${progreso >= 100 ? 'bg-emerald-500' : progreso > 0 ? 'bg-amber-500' : 'bg-slate-400'}`} style={{ width: `${Math.min(100, progreso)}%` }} />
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

              <div className="mt-3 flex flex-wrap gap-2">
                {p.estado === 'pendiente' && (
                  <Button size="sm" variant="secondary" onClick={() => { update((d) => { const o = d.purchase_orders.find((x) => x.id === p.id); if (o) { o.estado = 'en_camino'; o.updated_at = nowISO(); } }); mostrarToast('Pedido en camino'); }}><Truck size={15} /> Marcar en camino</Button>
                )}
                {pendientes > 0 && <Button size="sm" onClick={() => setComprando(p)}><PackageCheck size={15} /> Registrar compra</Button>}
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
  const [items, setItems] = useState<PurchaseItem[]>([{ id: uid('pi'), nombre: '', cantidad: 1, cantidad_comprada: 0, unidad: 'unidad', costo_unitario: 0, estado: 'pendiente', solicitado_por: usuario?.id ?? 'u_admin', created_at: nowISO() }]);

  function crear() {
    const limpios = items.filter((i) => i.nombre.trim() && i.cantidad > 0);
    if (limpios.length === 0) return;
    onCrear({ comprador_id: comprador, fecha, notas, items: limpios });
    setItems([{ id: uid('pi'), nombre: '', cantidad: 1, cantidad_comprada: 0, unidad: 'unidad', costo_unitario: 0, estado: 'pendiente', solicitado_por: usuario?.id ?? 'u_admin', created_at: nowISO() }]);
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
              <Input className="col-span-4" value={item.nombre} onChange={(e) => setItems(items.map((x, j) => j === idx ? { ...x, nombre: e.target.value } : x))} placeholder="O escribir material libre…" />
            </div>
          ))}
        </div>
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => setItems([...items, { id: uid('pi'), nombre: '', cantidad: 1, cantidad_comprada: 0, unidad: 'unidad', costo_unitario: 0, estado: 'pendiente', solicitado_por: usuario?.id ?? 'u_admin', created_at: nowISO() }])}><Plus size={14} /> Agregar ítem</Button>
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
