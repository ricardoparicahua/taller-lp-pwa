import { useState } from 'react';
import { AlertTriangle, MapPin, Package, Plus, Send, Trash2, Undo2, Wrench } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Badge, Button, Card, EmptyState, Input, Modal, Select, Tabs, Textarea, AuditStamp } from '../components/UI';
import { PhotoInput } from '../components/PhotoInput';
import { uid } from '../lib/id';
import { nowISO, toLocalInput } from '../lib/dates';
import { userName } from '../lib/selectors';
import { useRealtime } from '../lib/useRealtime';
import type { PersonalItem, Tool, ToolEstado } from '../types';

const ESTADO_TOOL: Record<ToolEstado, { label: string; color: 'green' | 'blue' | 'amber' | 'red' }> = {
  taller: { label: 'En taller', color: 'green' },
  obra: { label: 'En obra', color: 'blue' },
  externo: { label: 'Prestada a externo', color: 'amber' },
  malograda: { label: 'Malograda', color: 'red' },
};

export function Workshop() {
  const [tab, setTab] = useState('herramientas');
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Taller e inventario personal</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Salidas externas de herramientas y “¿dónde lo guardé?” de cada trabajador.</p>
      </div>
      <Tabs opciones={[{ id: 'herramientas', label: 'Herramientas' }, { id: 'personal', label: 'Mi inventario' }]} activa={tab} onChange={setTab} />
      {tab === 'herramientas' ? <Herramientas /> : <InventarioPersonal />}
    </div>
  );
}

function Herramientas() {
  const { db, usuario, update, notify, mostrarToast } = useApp();
  const [nueva, setNueva] = useState(false);
  const [nombre, setNombre] = useState('');
  const [foto, setFoto] = useState<string | undefined>();
  const [salida, setSalida] = useState<Tool | null>(null);
  const [destino, setDestino] = useState('');
  const [responsable, setResponsable] = useState(usuario?.id ?? 'u_admin');
  const [retorno, setRetorno] = useState(toLocalInput());
  const [tipoSalida, setTipoSalida] = useState<'obra' | 'externo'>('obra');
  const [falla, setFalla] = useState<Tool | null>(null);
  const [descripcionFalla, setDescripcionFalla] = useState('');

  function crear() {
    if (!nombre.trim()) return;
    update((draft) => {
      draft.tools_inventory.unshift({
        id: uid('tool'), nombre: nombre.trim(), foto_url: foto, estado: 'taller', fallas: [],
        created_at: nowISO(), updated_at: nowISO(),
      });
    });
    mostrarToast('Herramienta registrada'); setNombre(''); setFoto(undefined); setNueva(false);
  }

  function guardarSalida() {
    if (!salida || !destino.trim()) return;
    update((draft) => {
      const t = draft.tools_inventory.find((x) => x.id === salida.id);
      if (!t) return;
      t.estado = tipoSalida;
      t.salida_info = { destino, responsable, fecha_hora: nowISO(), fecha_prevista_retorno: new Date(retorno).toISOString() };
      t.updated_at = nowISO();
    });
    notify(`Herramienta fuera del taller: ${salida.nombre}`, `${tipoSalida === 'obra' ? 'En obra' : 'Prestada'} · ${destino}`, 'alerta');
    mostrarToast('Salida registrada con fecha y hora'); setSalida(null); setDestino('');
  }

  function devolver(t: Tool) {
    update((draft) => {
      const herramienta = draft.tools_inventory.find((x) => x.id === t.id);
      if (herramienta) { herramienta.estado = 'taller'; herramienta.salida_info = undefined; herramienta.updated_at = nowISO(); }
    });
    mostrarToast(`${t.nombre} de vuelta en el taller`);
  }

  function guardarFalla() {
    if (!falla || !descripcionFalla.trim()) return;
    const ordenId = uid('po');
    update((draft) => {
      const t = draft.tools_inventory.find((x) => x.id === falla.id);
      if (!t) return;
      t.estado = 'malograda';
      t.fallas.push({ id: uid('tf'), descripcion: descripcionFalla, fecha_hora: nowISO(), usuario_id: usuario?.id ?? 'u_admin', orden_repuesto_id: ordenId });
      t.updated_at = nowISO();
      draft.purchase_orders.unshift({
        id: ordenId, solicitante_id: usuario?.id ?? 'u_admin', comprador_id: usuario?.id ?? 'u_admin', requesterId: usuario?.id ?? 'u_admin',
        fecha_programada_compra: nowISO(), estado: 'pendiente',
        items: [{ id: uid('pi'), nombre: `Repuesto para ${t.nombre}`, cantidad: 1, cantidad_comprada: 0, unidad: 'unidad', costo_unitario: 0, estado: 'pendiente', solicitado_por: usuario?.id ?? 'u_admin', created_at: nowISO() }],
        incidentes: [], boletas: [], created_at: nowISO(), updated_at: nowISO(), notas: 'Pedido de repuesto generado desde reporte de falla',
      });
      draft.workshop_feed.unshift({
        id: uid('feed'), autor_id: usuario?.id ?? 'u_admin', tipo: 'alerta', titulo: `Falla: ${t.nombre}`,
        mensaje: descripcionFalla, comentarios: [], created_at: nowISO(),
      });
    });
    notify(`Falla reportada: ${falla.nombre}`, 'Se creó un pedido de repuesto y se publicó en el muro', 'alerta');
    mostrarToast('Falla, pedido de repuesto y aviso registrados');
    setFalla(null); setDescripcionFalla('');
  }

  return (
    <>
      <div className="flex justify-end"><Button onClick={() => setNueva(true)}><Plus size={17} /> Nueva herramienta</Button></div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {db.tools_inventory.map((t) => {
          const info = ESTADO_TOOL[t.estado];
          return (
            <Card key={t.id}>
              <div className="flex gap-3">
                {t.foto_url ? <img src={t.foto_url} alt={t.nombre} className="h-20 w-20 rounded-xl object-cover" /> : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800"><Wrench size={28} /></div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><p className="font-extrabold">{t.nombre}</p><Badge color={info.color}>{info.label}</Badge></div>
                  {t.salida_info && (
                    <div className="mt-1 text-xs text-slate-500">
                      <p>{t.salida_info.destino}</p>
                      <p>Responsable: {userName(db, t.salida_info.responsable)}</p>
                      <p>Retorno previsto: {new Date(t.salida_info.fecha_prevista_retorno ?? '').toLocaleDateString('es-PE')}</p>
                    </div>
                  )}
                  <div className="mt-1"><AuditStamp fecha={t.updated_at} /></div>
                </div>
              </div>
              {t.fallas.length > 0 && <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300"><b>Falla:</b> {t.fallas[t.fallas.length - 1].descripcion}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {t.estado !== 'malograda' && <Button size="sm" variant="secondary" onClick={() => { setSalida(t); setTipoSalida('obra'); setDestino(''); }}><Send size={14} /> Registrar salida</Button>}
                {t.estado !== 'taller' && <Button size="sm" variant="secondary" onClick={() => devolver(t)}><Undo2 size={14} /> Devolver</Button>}
                <Button size="sm" variant="secondary" onClick={() => { setFalla(t); setDescripcionFalla(''); }}><AlertTriangle size={14} /> Reportar falla</Button>
                <button onClick={() => { if (confirm(`¿Eliminar ${t.nombre}?`)) update((d) => { d.tools_inventory = d.tools_inventory.filter((x) => x.id !== t.id); }); }} className="flex h-10 w-10 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40" aria-label="Eliminar"><Trash2 size={16} /></button>
              </div>
            </Card>
          );
        })}
        {db.tools_inventory.length === 0 && <Card><EmptyState icono={<Wrench size={22} />} titulo="Sin herramientas" texto="Registra las herramientas compartidas del taller." /></Card>}
      </div>

      <Modal open={nueva} onClose={() => setNueva(false)} title="Nueva herramienta">
        <div className="space-y-3">
          <Input label="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Sierra circular" />
          <PhotoInput value={foto} onChange={setFoto} />
        </div>
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setNueva(false)}>Cancelar</Button><Button onClick={crear}>Guardar</Button></div>
      </Modal>

      <Modal open={!!salida} onClose={() => setSalida(null)} title={`Salida de ${salida?.nombre ?? ''}`}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setTipoSalida('obra')} className={`min-h-11 rounded-xl border-2 text-sm font-bold ${tipoSalida === 'obra' ? 'border-wood-500 bg-wood-50 dark:bg-wood-900/30' : 'border-slate-200 dark:border-slate-700'}`}>A obra</button>
            <button onClick={() => setTipoSalida('externo')} className={`min-h-11 rounded-xl border-2 text-sm font-bold ${tipoSalida === 'externo' ? 'border-wood-500 bg-wood-50 dark:bg-wood-900/30' : 'border-slate-200 dark:border-slate-700'}`}>Préstamo externo</button>
          </div>
          <Input label="Destino" value={destino} onChange={(e) => setDestino(e.target.value)} placeholder="Ej. Obra Miraflores — Casa Rojas" />
          <Select label="Responsable" value={responsable} onChange={(e) => setResponsable(e.target.value)}>{db.users.filter((u) => u.activo).map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}</Select>
          <Input label="Fecha prevista de retorno" type="datetime-local" value={retorno} onChange={(e) => setRetorno(e.target.value)} />
        </div>
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setSalida(null)}>Cancelar</Button><Button onClick={guardarSalida}>Registrar salida</Button></div>
      </Modal>

      <Modal open={!!falla} onClose={() => setFalla(null)} title={`Reportar falla de ${falla?.nombre ?? ''}`}>
        <div className="space-y-3">
          <Textarea label="¿Qué le pasó?" value={descripcionFalla} onChange={(e) => setDescripcionFalla(e.target.value)} placeholder="Describe la falla" />
          <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">Al guardar: la herramienta pasa a “Malograda”, se crea un pedido de repuesto con 1 clic y se publica una alerta en el muro.</p>
        </div>
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setFalla(null)}>Cancelar</Button><Button onClick={guardarFalla}><AlertTriangle size={16} /> Reportar falla</Button></div>
      </Modal>
    </>
  );
}

function InventarioPersonal() {
  useRealtime('Inventario personal: recepciones y fotos');
  const { db, usuario, update, notify, mostrarToast, abrirVoz } = useApp();
  const [owner, setOwner] = useState(usuario?.id ?? 'u_admin');
  const [editando, setEditando] = useState<PersonalItem | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [form, setForm] = useState({
    nombre_objeto: '', cantidad: 1, unidad: 'unidad', ubicacion_guardado: '', notas: '',
    material_id_opcional: '', foto_url: undefined as string | undefined,
  });

  function abrir(item?: PersonalItem) {
    setEditando(item ?? null);
    setForm(item ? {
      nombre_objeto: item.nombre_objeto, cantidad: item.cantidad, unidad: item.unidad,
      ubicacion_guardado: item.ubicacion_guardado, notas: item.notas,
      material_id_opcional: item.material_id_opcional ?? '', foto_url: item.foto_url,
    } : { nombre_objeto: '', cantidad: 1, unidad: 'unidad', ubicacion_guardado: '', notas: '', material_id_opcional: '', foto_url: undefined });
    setAbierto(true);
  }

  function guardar() {
    if (!form.nombre_objeto.trim()) { mostrarToast('Escribe el objeto', 'error'); return; }
    update((draft) => {
      if (editando) {
        const item = draft.personal_inventory.find((x) => x.id === editando.id);
        if (item) Object.assign(item, form, { owner_user_id: owner, updated_at: nowISO() });
      } else {
        draft.personal_inventory.unshift({ ...form, id: uid('pinv'), owner_user_id: owner, created_at: nowISO(), updated_at: nowISO() });
      }
    });
    notify('Inventario personal actualizado', `${form.cantidad} ${form.nombre_objeto} · ${form.ubicacion_guardado}`, 'info', owner);
    mostrarToast('Guardado en tu inventario'); setAbierto(false);
  }

  const lista = db.personal_inventory.filter((p) => p.owner_user_id === owner);

  return (
    <>
      <div className="flex flex-wrap justify-between gap-2">
        <Select value={owner} onChange={(e) => setOwner(e.target.value)} className="max-w-[240px]">
          {db.users.filter((u) => u.activo).map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
        </Select>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={abrirVoz}><Send size={16} /> Anotar por voz</Button>
          <Button onClick={() => abrir()}><Plus size={17} /> Agregar objeto</Button>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {lista.map((p) => (
          <Card key={p.id}>
            <div className="flex gap-3">
              {p.foto_url ? <img src={p.foto_url} className="h-16 w-16 rounded-xl object-cover" alt={p.nombre_objeto} /> : <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800"><Package size={24} /></div>}
              <div className="min-w-0 flex-1">
                <p className="font-extrabold">{p.nombre_objeto}</p>
                <p className="tabular text-xs text-slate-500">Cantidad: {p.cantidad} {p.unidad}</p>
                <p className="mt-1 flex items-start gap-1 text-xs font-bold text-wood-700 dark:text-wood-300"><MapPin size={13} className="mt-0.5 shrink-0" /> {p.ubicacion_guardado}</p>
              </div>
              <button onClick={() => abrir(p)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Editar">✎</button>
            </div>
            {p.notas && <p className="mt-2 text-xs text-slate-500">{p.notas}</p>}
            <div className="mt-2 flex justify-between"><AuditStamp fecha={p.updated_at} /><button onClick={() => { if (confirm('¿Eliminar este objeto?')) update((d) => { d.personal_inventory = d.personal_inventory.filter((x) => x.id !== p.id); }); }} className="text-xs text-red-600"><Trash2 size={14} /></button></div>
          </Card>
        ))}
      </div>
      {lista.length === 0 && <Card><EmptyState icono={<Package size={22} />} titulo="Inventario vacío" texto="Anota qué tienes y dónde lo guardaste. También puedes dictarlo por voz." /></Card>}

      <Modal open={abierto} onClose={() => setAbierto(false)} title={editando ? 'Editar objeto personal' : 'Agregar a Mi Inventario'} ancho="max-w-xl">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Objeto" value={form.nombre_objeto} onChange={(e) => setForm({ ...form, nombre_objeto: e.target.value })} placeholder="Ej. Bisagras cangrejo" className="sm:col-span-2" />
          <Select label="Material del catálogo (opcional)" value={form.material_id_opcional} onChange={(e) => setForm({ ...form, material_id_opcional: e.target.value })}>
            <option value="">Ninguno</option>
            {db.materials_catalog.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </Select>
          <Input label="Unidad" value={form.unidad} onChange={(e) => setForm({ ...form, unidad: e.target.value })} />
          <Input label="Cantidad" type="number" min="0" value={form.cantidad} onChange={(e) => setForm({ ...form, cantidad: Number(e.target.value) })} />
          <Input label="¿Dónde lo guardé?" value={form.ubicacion_guardado} onChange={(e) => setForm({ ...form, ubicacion_guardado: e.target.value })} placeholder="Ej. Caja roja debajo del banco 2" className="sm:col-span-2" />
          <Textarea label="Notas" value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} className="sm:col-span-2" />
          <div className="sm:col-span-2"><PhotoInput label="Foto (opcional)" value={form.foto_url} onChange={(foto_url) => setForm({ ...form, foto_url })} compact /></div>
        </div>
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setAbierto(false)}>Cancelar</Button><Button onClick={guardar}>Guardar</Button></div>
      </Modal>
    </>
  );
}
