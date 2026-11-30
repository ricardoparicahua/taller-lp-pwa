import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileJson, FileSpreadsheet, FileArchive, PackagePlus, Plus, ReceiptText, Trash2, Users, Wallet } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Badge, Button, Card, EmptyState, Input, Modal, SectionTitle, Select, Stat, Tabs, AuditStamp } from '../components/UI';
import { uid } from '../lib/id';
import { fmtAudit, nowISO } from '../lib/dates';
import { formatMoney, formatNum } from '../lib/measures';
import { exportJson, exportXlsx, exportZip } from '../lib/exports';
import { deudasPorUsuario, liquidacionesPendientes, userName, ventasVisibles } from '../lib/selectors';
import type { Abono, SaleItem, SaleOrder } from '../types';

const METODOS: Abono['metodo'][] = ['Efectivo', 'Yape', 'Plin', 'Transferencia'];

interface Linea {
  id: string;
  descripcion: string;
  owner_user_tag_id: string;
  cantidad: number;
  costo_unit: number;
  precio_unit: number;
  precio_minimo_piso: number;
}

function lineaVacia(owner: string): Linea {
  return { id: uid('linea'), descripcion: '', owner_user_tag_id: owner, cantidad: 1, costo_unit: 0, precio_unit: 0, precio_minimo_piso: 0 };
}

export function Sales() {
  const [tab, setTab] = useState('nueva');
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Ventas, deudas y liquidación</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Ventas compartidas, precio piso, cuentas por cobrar y respaldos.</p>
      </div>
      <Tabs
        opciones={[{ id: 'nueva', label: 'Nueva venta' }, { id: 'historial', label: 'Historial' }, { id: 'deudas', label: 'Clientes y deudas' }, { id: 'liquidacion', label: 'Liquidación' }, { id: 'backups', label: 'Backups' }]}
        activa={tab} onChange={setTab}
      />
      {tab === 'nueva' ? <NuevaVenta onOK={() => setTab('historial')} /> : tab === 'historial' ? <Historial /> : tab === 'deudas' ? <Deudas /> : tab === 'liquidacion' ? <Liquidacion /> : <Backups />}
    </div>
  );
}

function NuevaVenta({ onOK }: { onOK: () => void }) {
  const { db, usuario, update, notify, mostrarToast } = useApp();
  const [clienteId, setClienteId] = useState(db.customers[0]?.id ?? '');
  const [nuevoCliente, setNuevoCliente] = useState('');
  const [crearCliente, setCrearCliente] = useState(false);
  const [lineas, setLineas] = useState<Linea[]>([lineaVacia(usuario?.id ?? 'u_admin')]);
  const [descuentoTipo, setDescuentoTipo] = useState<'monto' | 'porcentaje'>('monto');
  const [descuento, setDescuento] = useState(0);
  const [pagado, setPagado] = useState(0);
  const [metodo, setMetodo] = useState<Abono['metodo']>('Efectivo');
  const [notas, setNotas] = useState('');
  const [aceptaPiso, setAceptaPiso] = useState(false);

  const subtotal = lineas.reduce((a, l) => a + l.precio_unit * l.cantidad, 0);
  const descuentoTotal = descuentoTipo === 'monto' ? descuento : (subtotal * descuento) / 100;
  const total = Math.max(0, subtotal - descuentoTotal);
  const factor = subtotal > 0 ? total / subtotal : 1;
  const pagadoReal = Math.min(Math.max(0, pagado), total);
  const deuda = Math.max(0, total - pagadoReal);

  const itemsCalculados: SaleItem[] = lineas.map((l) => {
    const bruto = l.precio_unit * l.cantidad;
    const neto = bruto * factor;
    const ganancia = neto - l.costo_unit * l.cantidad;
    const deudaItem = total > 0 ? neto * (deuda / total) : 0;
    return {
      id: l.id, descripcion: l.descripcion || 'Producto', cantidad: l.cantidad, costo_unit: l.costo_unit,
      precio_unit: l.precio_unit, precio_minimo_piso: l.precio_minimo_piso, owner_user_tag_id: l.owner_user_tag_id,
      subtotal_neto: neto, ganancia_neta: ganancia, deuda_proporcional_cliente: deudaItem,
      estado_liquidacion: 'pendiente', monto_entregado_dueno: 0, saldo_adeudado_dueno: Math.max(0, ganancia),
    };
  });
  const alertas = itemsCalculados.filter((i) => i.cantidad > 0 && i.precio_unit * factor < i.precio_minimo_piso);

  function elegirProducto(idx: number, valor: string) {
    const receta = db.product_recipes.find((r) => r.id === valor);
    const material = db.materials_catalog.find((m) => m.id === valor);
    setLineas(lineas.map((l, j) => j === idx ? {
      ...l,
      descripcion: receta?.nombre_modelo ?? material?.nombre ?? '',
      precio_unit: receta?.precio_sugerido ?? material?.precio_lista ?? 0,
      costo_unit: material?.costo_base ?? (receta ? Math.round(receta.precio_sugerido * 0.6) : 0),
      precio_minimo_piso: material?.precio_minimo_piso ?? (receta ? Math.round(receta.precio_sugerido * 0.8) : 0),
    } : l));
  }

  function guardar() {
    if (lineas.length === 0 || lineas.some((l) => !l.descripcion.trim() || l.cantidad <= 0)) {
      mostrarToast('Completa las líneas de venta', 'error'); return;
    }
    if (alertas.length > 0 && !aceptaPiso) return;
    const idCliente = crearCliente ? uid('cliente') : clienteId;
    const abonos: Abono[] = pagadoReal > 0 ? [{ id: uid('ab'), monto: pagadoReal, metodo, fecha_hora: nowISO(), usuario_id: usuario?.id ?? 'u_admin' }] : [];
    const dueños = [...new Set(itemsCalculados.map((i) => i.owner_user_tag_id))];
    update((draft) => {
      if (crearCliente && nuevoCliente.trim()) {
        draft.customers.push({ id: idCliente, nombre: nuevoCliente.trim(), telefono: '', direccion: '', deuda_total_acumulada: 0, es_habitual: false, created_at: nowISO() });
      }
      draft.sales_orders.unshift({
        id: uid('s'), customer_id: idCliente, es_compartida: dueños.length > 1,
        items: itemsCalculados, descuento_global: descuentoTotal, descuento_tipo: descuentoTipo,
        total_final: total, pagado_cliente: pagadoReal, deuda_cliente: deuda, abonos_cliente: abonos,
        created_at: nowISO(), notas,
      });
      const cliente = draft.customers.find((c) => c.id === idCliente);
      if (cliente) cliente.deuda_total_acumulada = Math.max(0, cliente.deuda_total_acumulada + deuda);
    });
    dueños.forEach((id) => {
      const parte = itemsCalculados.filter((i) => i.owner_user_tag_id === id);
      notify('Venta registrada', `${parte.reduce((a, i) => a + i.subtotal_neto, 0) > 0 ? 'Participaste en una venta' : 'Venta'} · ${formatMoney(parte.reduce((a, i) => a + i.ganancia_neta, 0))} de ganancia`, 'venta', id);
    });
    mostrarToast('Venta registrada y notificada a los dueños');
    setLineas([lineaVacia(usuario?.id ?? 'u_admin')]); setPagado(0); setDescuento(0); setNotas(''); setAceptaPiso(false);
    onOK();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Card>
        <SectionTitle title="Datos de la venta" action={<PackagePlus size={20} className="text-wood-600" />} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={crearCliente} onChange={(e) => setCrearCliente(e.target.checked)} className="h-5 w-5" /> Cliente nuevo</label>
          {crearCliente ? (
            <Input value={nuevoCliente} onChange={(e) => setNuevoCliente(e.target.value)} placeholder="Nombre del cliente" />
          ) : (
            <Select value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
              {db.customers.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.deuda_total_acumulada > 0 ? ` (debe ${formatMoney(c.deuda_total_acumulada)})` : ''}</option>)}
            </Select>
          )}
        </div>
        <SectionTitle title="Ítems · etiqueta de dueño por cada mueble" />
        <div className="space-y-2">
          {lineas.map((l, i) => (
            <div key={l.id} className="rounded-xl border border-slate-100 p-2.5 dark:border-slate-800">
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                <Select value={db.product_recipes.some((r) => r.nombre_modelo === l.descripcion) ? db.product_recipes.find((r) => r.nombre_modelo === l.descripcion)!.id : db.materials_catalog.find((m) => m.nombre === l.descripcion)?.id ?? ''} onChange={(e) => elegirProducto(i, e.target.value)} className="col-span-2">
                  <option value="">Elegir producto…</option>
                  {db.product_recipes.map((r) => <option key={r.id} value={r.id}>{r.nombre_modelo}</option>)}
                  {db.materials_catalog.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                </Select>
                <Select value={l.owner_user_tag_id} onChange={(e) => setLineas(lineas.map((x, j) => j === i ? { ...x, owner_user_tag_id: e.target.value } : x))}>
                  {db.users.filter((u) => u.activo).map((u) => <option key={u.id} value={u.id}>{u.nombre.split(' ')[0]}</option>)}
                </Select>
                <Input type="number" min="1" value={l.cantidad} onChange={(e) => setLineas(lineas.map((x, j) => j === i ? { ...x, cantidad: Number(e.target.value) } : x))} placeholder="Cant." />
                <Input className="col-span-2" value={l.descripcion} onChange={(e) => setLineas(lineas.map((x, j) => j === i ? { ...x, descripcion: e.target.value } : x))} placeholder="Descripción libre" />
                <Input type="number" min="0" value={l.costo_unit} onChange={(e) => setLineas(lineas.map((x, j) => j === i ? { ...x, costo_unit: Number(e.target.value) } : x))} placeholder="Costo" />
                <Input type="number" min="0" value={l.precio_unit} onChange={(e) => setLineas(lineas.map((x, j) => j === i ? { ...x, precio_unit: Number(e.target.value) } : x))} placeholder="Precio" />
                <Input type="number" min="0" value={l.precio_minimo_piso} onChange={(e) => setLineas(lineas.map((x, j) => j === i ? { ...x, precio_minimo_piso: Number(e.target.value) } : x))} placeholder="Piso" />
              </div>
              {l.precio_unit * factor < l.precio_minimo_piso && l.precio_unit > 0 && (
                <p className="mt-2 flex items-center gap-1 text-xs font-bold text-red-600 dark:text-red-400"><AlertTriangle size={13} /> Precio final {formatMoney(l.precio_unit * factor)} por debajo del piso de {formatMoney(l.precio_minimo_piso)}</p>
              )}
              <button onClick={() => setLineas(lineas.filter((_, j) => j !== i))} className="mt-1 flex items-center gap-1 text-xs text-red-600"><Trash2 size={13} /> Quitar</button>
            </div>
          ))}
        </div>
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => setLineas([...lineas, lineaVacia(usuario?.id ?? 'u_admin')])}><Plus size={14} /> Agregar dueño / ítem</Button>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div><span className="label">Descuento</span><div className="flex gap-1"><Select value={descuentoTipo} onChange={(e) => setDescuentoTipo(e.target.value as 'monto' | 'porcentaje')} className="w-28"><option value="monto">S/</option><option value="porcentaje">%</option></Select><Input type="number" min="0" value={descuento} onChange={(e) => setDescuento(Number(e.target.value))} /></div></div>
          <div>
            <Input label="Pagado ahora (S/)" type="number" min="0" value={pagado} onChange={(e) => setPagado(Number(e.target.value))} />
            {pagado > total && total > 0 && <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">Se registrará {formatMoney(total)}; el exceso no se cuenta como abono.</p>}
          </div>
          <Select label="Método de pago" value={metodo} onChange={(e) => setMetodo(e.target.value as Abono['metodo'])}>{METODOS.map((m) => <option key={m}>{m}</option>)}</Select>
        </div>
        <Input label="Notas" value={notas} onChange={(e) => setNotas(e.target.value)} className="mt-3" />

        {alertas.length > 0 && (
          <div className="mt-4 rounded-xl border-2 border-red-300 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950/30">
            <p className="flex items-center gap-2 text-sm font-extrabold text-red-700 dark:text-red-300"><AlertTriangle size={17} /> ¡Cuidado! Precio por debajo del mínimo</p>
            {alertas.map((a) => (
              <p key={a.id} className="mt-1 text-xs text-red-700 dark:text-red-300">
                La {a.descripcion} de {userName(db, a.owner_user_tag_id)} baja a <b>{formatMoney(a.precio_unit * factor)}</b>, por debajo de su mínimo de <b>{formatMoney(a.precio_minimo_piso)}</b>, no le conviene.
              </p>
            ))}
            <label className="mt-2 flex min-h-11 items-center gap-2 text-xs font-bold"><input type="checkbox" checked={aceptaPiso} onChange={(e) => setAceptaPiso(e.target.checked)} className="h-5 w-5" /> Acepto vender por debajo del precio piso</label>
          </div>
        )}
        <div className="mt-4 flex justify-end"><Button onClick={guardar} disabled={alertas.length > 0 && !aceptaPiso}><CheckCircle2 size={17} /> Confirmar venta</Button></div>
      </Card>

      <div className="space-y-3">
        <Card>
          <SectionTitle title="Resumen" action={<ReceiptText size={19} className="text-wood-600" />} />
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><b className="tabular">{formatMoney(subtotal)}</b></div>
            <div className="flex justify-between"><span className="text-slate-500">Descuento {descuentoTipo === 'porcentaje' ? `${formatNum(descuento, 1)}%` : ''}</span><b className="tabular text-amber-600">-{formatMoney(descuentoTotal)}</b></div>
            <div className="flex justify-between border-t border-slate-100 pt-2 dark:border-slate-800"><span className="font-bold">Total</span><b className="tabular text-xl">{formatMoney(total)}</b></div>
            <div className="flex justify-between"><span className="text-slate-500">Pagado</span><b className="tabular text-emerald-600">{formatMoney(pagadoReal)}</b></div>
            <div className="flex justify-between"><span className="text-slate-500">Deuda cliente</span><b className="tabular text-red-600">{formatMoney(deuda)}</b></div>
          </div>
        </Card>
        <Card>
          <SectionTitle title="Reparto por dueño" />
          <div className="space-y-2">
            {[...new Set(itemsCalculados.map((i) => i.owner_user_tag_id))].map((id) => {
              const partes = itemsCalculados.filter((i) => i.owner_user_tag_id === id);
              return (
                <div key={id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-2 dark:bg-slate-800">
                  <span className="flex items-center gap-1.5 truncate text-xs font-bold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: db.users.find((u) => u.id === id)?.etiqueta_color }} />{userName(db, id)}</span>
                  <span className="tabular text-xs font-bold text-emerald-600">+{formatMoney(partes.reduce((a, i) => a + i.ganancia_neta, 0))}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[11px] text-slate-500">El descuento se reparte proporcionalmente según la participación de cada dueño.</p>
        </Card>
      </div>
    </div>
  );
}

function Historial() {
  const { db, usuario, notify, update, mostrarToast } = useApp();
  const [abonoVenta, setAbonoVenta] = useState<SaleOrder | null>(null);
  const [monto, setMonto] = useState(0);
  const [metodo, setMetodo] = useState<Abono['metodo']>('Yape');
  const ventas = useMemo(() => ventasVisibles(db, usuario).slice().sort((a, b) => b.created_at.localeCompare(a.created_at)), [db, usuario]);

  function registrarAbono() {
    if (!abonoVenta || monto <= 0) return;
    update((draft) => {
      const venta = draft.sales_orders.find((s) => s.id === abonoVenta.id);
      if (!venta) return;
      const aplicado = Math.min(monto, venta.deuda_cliente);
      venta.abonos_cliente.push({ id: uid('ab'), monto: aplicado, metodo, fecha_hora: nowISO(), usuario_id: usuario?.id ?? 'u_admin' });
      venta.pagado_cliente += aplicado;
      venta.deuda_cliente = Math.max(0, venta.deuda_cliente - aplicado);
      const ratio = venta.deuda_cliente / Math.max(1, venta.deuda_cliente + aplicado);
      venta.items.forEach((i) => { i.deuda_proporcional_cliente = Math.round(i.deuda_proporcional_cliente * ratio * 100) / 100; });
      const c = draft.customers.find((x) => x.id === venta.customer_id);
      if (c) c.deuda_total_acumulada = Math.max(0, c.deuda_total_acumulada - aplicado);
    });
    notify('Abono registrado', `${formatMoney(monto)} por ${metodo}`, 'venta');
    mostrarToast('Abono registrado'); setAbonoVenta(null); setMonto(0);
  }

  return (
    <>
      <div className="space-y-3">
        {ventas.length === 0 && <Card><EmptyState icono={<ReceiptText size={22} />} titulo="Sin ventas visibles" texto="Registra una venta o cambia de usuario para ver tus ventas." /></Card>}
        {ventas.map((v) => {
          const cliente = db.customers.find((c) => c.id === v.customer_id)?.nombre ?? 'Cliente';
          const misItems = usuario?.rol === 'admin' ? v.items : v.items.filter((i) => i.owner_user_tag_id === usuario?.id);
          return (
            <Card key={v.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2"><ReceiptText size={17} className="text-wood-600" /><p className="font-extrabold">{cliente}</p><Badge color={v.es_compartida ? 'violet' : 'green'}>{v.es_compartida ? 'Venta compartida (parte de venta)' : 'Venta 100% Tuya'}</Badge></div>
                  <AuditStamp fecha={v.created_at} />
                </div>
                <div className="text-right"><p className="tabular text-lg font-extrabold">{formatMoney(v.total_final)}</p><p className="text-[11px] text-emerald-600">Ganancia: {formatMoney(misItems.reduce((a, i) => a + i.ganancia_neta, 0))}</p></div>
              </div>
              <div className="mt-3 space-y-1.5">
                {misItems.map((i) => (
                  <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800">
                    <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: db.users.find((u) => u.id === i.owner_user_tag_id)?.etiqueta_color }} />{i.descripcion} ×{i.cantidad} · {userName(db, i.owner_user_tag_id)}</span>
                    <span className="tabular font-bold">{formatMoney(i.subtotal_neto)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-3 text-xs"><span className="text-emerald-600">Pagado {formatMoney(v.pagado_cliente)}</span>{v.deuda_cliente > 0 && <span className="font-bold text-red-600">Debe {formatMoney(v.deuda_cliente)}</span>}</div>
                {v.deuda_cliente > 0 && <Button size="sm" onClick={() => { setAbonoVenta(v); setMonto(v.deuda_cliente); }}><Wallet size={14} /> Registrar abono</Button>}
              </div>
              {v.abonos_cliente.length > 0 && <p className="mt-2 text-[11px] text-slate-500">Abonos: {v.abonos_cliente.map((a) => `${formatMoney(a.monto)} ${a.metodo} (${fmtAudit(a.fecha_hora)})`).join(' · ')}</p>}
            </Card>
          );
        })}
      </div>
      <Modal open={!!abonoVenta} onClose={() => setAbonoVenta(null)} title="Registrar abono del cliente">
        {abonoVenta && (
          <div className="space-y-3">
            <p className="text-sm">Deuda actual: <b className="tabular text-red-600">{formatMoney(abonoVenta.deuda_cliente)}</b></p>
            <Input label="Monto del abono (S/)" type="number" min="0" max={abonoVenta.deuda_cliente} value={monto} onChange={(e) => setMonto(Number(e.target.value))} />
            <Select label="Método" value={metodo} onChange={(e) => setMetodo(e.target.value as Abono['metodo'])}>{METODOS.map((m) => <option key={m}>{m}</option>)}</Select>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setAbonoVenta(null)}>Cancelar</Button><Button onClick={registrarAbono}>Guardar abono</Button></div>
          </div>
        )}
      </Modal>
    </>
  );
}

function Deudas() {
  const { db, usuario } = useApp();
  const [filtro, setFiltro] = useState('');
  const deudas = deudasPorUsuario(db, usuario, usuario?.rol === 'admin' ? filtro : usuario?.id);
  const ventasConDeuda = ventasVisibles(db, usuario).filter((v) => v.deuda_cliente > 0);

  return (
    <div className="space-y-4">
      {usuario?.rol === 'admin' && (
        <Select value={filtro} onChange={(e) => setFiltro(e.target.value)} className="max-w-[260px]" label="Filtrar por trabajador">
          <option value="">Todo el taller</option>
          {db.users.filter((u) => u.activo).map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
        </Select>
      )}
      <Card>
        <SectionTitle title="Cuentas por cobrar" subtitle="Deuda visible según el dueño de cada venta" action={<Users size={19} className="text-red-600" />} />
        {deudas.length === 0 ? <EmptyState titulo="Sin deudas" texto="Todos los clientes están al día." /> : (
          <div className="space-y-2">
            {deudas.map((d) => (
              <div key={d.customer_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-l-4 border-red-500 bg-red-50/60 p-3 dark:bg-red-950/20">
                <div><p className="font-extrabold">{d.cliente}</p><p className="text-[11px] text-slate-500">{d.detalle.join(' · ')}</p></div>
                <p className="tabular text-lg font-extrabold text-red-600 dark:text-red-400">{formatMoney(d.total)}</p>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <SectionTitle title="Ventas con saldo pendiente" />
        {ventasConDeuda.length === 0 ? <EmptyState titulo="Nada por cobrar" /> : ventasConDeuda.map((v) => (
          <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm last:border-0 dark:border-slate-800">
            <span>{db.customers.find((c) => c.id === v.customer_id)?.nombre} · {fmtAudit(v.created_at)}</span>
            <span className="tabular font-bold text-red-600">{formatMoney(v.deuda_cliente)}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}

function Liquidacion() {
  const { db, usuario, update, notify, mostrarToast } = useApp();
  const [filtro, setFiltro] = useState('');
  const [item, setItem] = useState<{ item: SaleItem; venta: SaleOrder } | null>(null);
  const [monto, setMonto] = useState(0);
  const [parcial, setParcial] = useState(false);
  const pendientes = liquidacionesPendientes(db, usuario, usuario?.rol === 'admin' ? filtro : usuario?.id);

  function liquidar() {
    if (!item || monto <= 0) return;
    update((draft) => {
      const venta = draft.sales_orders.find((s) => s.id === item.venta.id);
      const i = venta?.items.find((x) => x.id === item.item.id);
      if (!i) return;
      const aplicado = Math.min(i.saldo_adeudado_dueno, monto);
      i.monto_entregado_dueno += aplicado;
      i.saldo_adeudado_dueno = Math.max(0, i.saldo_adeudado_dueno - aplicado);
      i.estado_liquidacion = i.saldo_adeudado_dueno === 0 ? 'saldada' : 'medio_saldo';
      const anticipo = draft.cash_advances.find((c) => c.user_id === i.owner_user_tag_id && c.estado_rendicion !== 'saldada');
      if (anticipo) {
        anticipo.historial.push({ id: uid('ch'), fecha_hora: nowISO(), descripcion: `Entrega a ${userName(draft, i.owner_user_tag_id)} por venta ${venta?.id}`, monto: aplicado, usuario_id: usuario?.id ?? 'u_admin' });
      }
    });
    notify('Liquidación registrada', `${formatMoney(monto)} entregados a ${userName(db, item.item.owner_user_tag_id)}`, 'info', item.item.owner_user_tag_id);
    mostrarToast(parcial ? 'Entrega parcial registrada' : 'Cuenta saldada');
    setItem(null); setMonto(0); setParcial(false);
  }

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><Stat label="Por liquidar" value={formatMoney(pendientes.reduce((a, p) => a + p.item.saldo_adeudado_dueno, 0))} tono="amber" /></Card>
        <Card><Stat label="A medio saldo" value={String(pendientes.filter((p) => p.item.estado_liquidacion === 'medio_saldo').length)} tono="blue" /></Card>
        <Card><Stat label="Pendientes" value={String(pendientes.filter((p) => p.item.estado_liquidacion === 'pendiente').length)} /></Card>
      </div>
      {usuario?.rol === 'admin' && (
        <Select label="Filtrar por trabajador" value={filtro} onChange={(e) => setFiltro(e.target.value)} className="max-w-[260px]">
          <option value="">Todos</option>
          {db.users.filter((u) => u.activo).map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
        </Select>
      )}
      <div className="space-y-2">
        {pendientes.length === 0 && <Card><EmptyState icono={<CheckCircle2 size={22} />} titulo="Todo saldado" texto="No hay saldos pendientes de liquidación." /></Card>}
        {pendientes.map(({ item: i, venta }) => (
          <Card key={i.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="font-extrabold">{i.descripcion} ×{i.cantidad}</p><p className="text-xs text-slate-500">{userName(db, i.owner_user_tag_id)} · venta {fmtAudit(venta.created_at)}</p></div>
              <div className="text-right"><Badge color={i.estado_liquidacion === 'medio_saldo' ? 'amber' : 'red'}>{i.estado_liquidacion === 'medio_saldo' ? 'A medio saldo' : 'Pendiente'}</Badge><p className="tabular mt-1 font-extrabold text-amber-600">{formatMoney(i.saldo_adeudado_dueno)}</p></div>
            </div>
            <div className="mt-2 flex justify-between text-xs text-slate-500"><span>Entregado: {formatMoney(i.monto_entregado_dueno)}</span><span>Ganancia neta: {formatMoney(i.ganancia_neta)}</span></div>
            <Button size="sm" className="mt-3" onClick={() => { setItem({ item: i, venta }); setMonto(i.saldo_adeudado_dueno); setParcial(false); }}>Liquidar cuenta</Button>
          </Card>
        ))}
      </div>
      <Modal open={!!item} onClose={() => setItem(null)} title="Liquidación al trabajador">
        {item && (
          <div className="space-y-3">
            <p className="text-sm">Saldo por entregar a <b>{userName(db, item.item.owner_user_tag_id)}</b>: <b className="tabular text-amber-600">{formatMoney(item.item.saldo_adeudado_dueno)}</b></p>
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={parcial} onChange={(e) => setParcial(e.target.checked)} className="h-5 w-5" /> A medio saldo (entrega parcial)</label>
            <Input label="Monto que se entrega (S/)" type="number" min="0" max={item.item.saldo_adeudado_dueno} value={monto} onChange={(e) => setMonto(Number(e.target.value))} />
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setItem(null)}>Cancelar</Button><Button onClick={liquidar}>{parcial ? 'Guardar entrega parcial' : 'Marcar cuenta saldada'}</Button></div>
          </div>
        )}
      </Modal>
    </>
  );
}

function Backups() {
  const { db, usuario, update, mostrarToast } = useApp();
  if (usuario?.rol !== 'admin') {
    return <Card><EmptyState icono={<FileJson size={22} />} titulo="Solo el administrador" texto="Los respaldos completos y reportes contables son privados del dueño del taller." /></Card>;
  }

  async function hacer(tipo: 'JSON' | 'XLSX' | 'ZIP') {
    if (tipo === 'JSON') await exportJson(db, usuario!);
    if (tipo === 'XLSX') await exportXlsx(db);
    if (tipo === 'ZIP') await exportZip(db);
    update((draft) => {
      draft.system_backups.unshift({ id: uid('bk'), fecha_hora_exportacion: nowISO(), tipo, usuario_admin_id: usuario!.id, total_registros: Object.values(draft).filter(Array.isArray).reduce((a, arr) => a + (arr as unknown[]).length, 0) });
    });
    mostrarToast(`Respaldo ${tipo} descargado`);
  }

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle title="Copias de respaldo y exportación" subtitle="JSON completo · Excel multi-hoja · ZIP de boletas y fotos" />
        <div className="grid gap-2 sm:grid-cols-3">
          <Button variant="secondary" onClick={() => void hacer('JSON')}><FileJson size={17} /> Respaldo JSON</Button>
          <Button variant="secondary" onClick={() => void hacer('XLSX')}><FileSpreadsheet size={17} /> Reporte XLSX</Button>
          <Button variant="secondary" onClick={() => void hacer('ZIP')}><FileArchive size={17} /> Boletas ZIP</Button>
        </div>
        <p className="mt-3 flex items-center gap-1 text-xs text-slate-500"><Download size={13} /> Los archivos se descargan en tu dispositivo. Incluyen fecha/hora y usuario responsable.</p>
      </Card>
      <Card>
        <SectionTitle title="Historial de exportaciones" />
        {db.system_backups.length === 0 ? <EmptyState titulo="Sin exportaciones" /> : (
          <div className="space-y-2">
            {db.system_backups.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800">
                <Badge color="wood">{b.tipo}</Badge>
                <span>{b.total_registros} registros</span>
                <AuditStamp fecha={b.fecha_hora_exportacion} autor={userName(db, b.usuario_admin_id)} />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
