import { useEffect, useRef, useState } from 'react';
import { Pencil, Plus, Search, Trash2, BookOpen, Boxes, TreePine } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Badge, Button, Card, EmptyState, Input, Modal, SectionTitle, Select, Tabs, AuditStamp } from '../components/UI';
import { uid } from '../lib/id';
import { nowISO } from '../lib/dates';
import { convertirDesdeMm, formatMoney, formatNum, normalizarNumero, parseMeasureConUnidad, type UnidadMedida } from '../lib/measures';
import type { Material, Recipe } from '../types';

const CATEGORIAS = ['Tableros', 'Madera sólida', 'Insumos', 'Herrajes', 'Herramientas', 'Otros'];

/** Campo de medida con unidad conmutable; el valor se guarda siempre en milímetros. */
function CampoDimension({
  label, valor_mm, unidades, unidad, onUnidad, onCambio,
}: {
  label: string;
  valor_mm: number;
  unidades: UnidadMedida[];
  unidad: UnidadMedida;
  onUnidad: (u: UnidadMedida) => void;
  onCambio: (mm: number) => void;
}) {
  const textoInicial = valor_mm > 0 ? String(convertirDesdeMm(valor_mm, unidad)) : '';
  const [texto, setTexto] = useState(textoInicial);
  const ultimoMm = useRef(valor_mm);
  const ultimaUnidad = useRef(unidad);

  useEffect(() => {
    if (valor_mm !== ultimoMm.current || unidad !== ultimaUnidad.current) {
      ultimoMm.current = valor_mm;
      ultimaUnidad.current = unidad;
      setTexto(valor_mm > 0 ? String(convertirDesdeMm(valor_mm, unidad)) : '');
    }
  }, [valor_mm, unidad]);

  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex gap-1.5">
        <div className="flex shrink-0 gap-1">
          {unidades.map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => onUnidad(u)}
              aria-pressed={unidad === u}
              className={`min-h-[48px] rounded-xl px-2 text-xs font-bold ${unidad === u ? 'bg-wood-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}
            >{u}</button>
          ))}
        </div>
        <Input
          value={texto}
          inputMode="decimal"
          className="min-w-0 flex-1"
          placeholder={unidad}
          onChange={(e) => {
            const limpio = normalizarNumero(e.target.value);
            setTexto(limpio);
            const medido = parseMeasureConUnidad(limpio, unidad);
            const mm = medido?.mm ?? 0;
            ultimoMm.current = mm;
            onCambio(mm);
          }}
        />
      </div>
    </div>
  );
}

function resumenMadera(m: Material): string | null {
  if (m.categoria !== 'Madera sólida' || !m.madera_forma || !m.madera_espesor_mm || !m.madera_ancho_mm || !m.madera_largo_mm) return null;
  const pulg = (mm: number) => formatNum(convertirDesdeMm(mm, 'in'), 2);
  const espesor = m.madera_forma === 'tabla' && Math.abs(m.madera_espesor_mm - 25.4) > 0.1 && Math.abs(m.madera_espesor_mm - 19.05) > 0.1 && Math.abs(m.madera_espesor_mm - 12.7) > 0.1
    ? `${formatNum(m.madera_espesor_mm, 0)} mm`
    : `${pulg(m.madera_espesor_mm)}"`;
  const parte1 = m.madera_forma === 'cuarton' ? `${pulg(m.madera_ancho_mm)}"` : espesor;
  const parte2 = m.madera_forma === 'cuarton' ? `${pulg(m.madera_espesor_mm)}"` : `${pulg(m.madera_ancho_mm)}"`;
  return `${m.madera_forma === 'tabla' ? 'Tabla habilitada' : 'Cuartón'} · ${parte1} × ${parte2} × ${formatNum(convertirDesdeMm(m.madera_largo_mm, 'ft'), 2)} ft`;
}

export function Catalog() {
  const [tab, setTab] = useState('materiales');
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Catálogo y recetas</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Materiales, precios, precio piso y modelos de muebles reutilizables.</p>
      </div>
      <Tabs opciones={[{ id: 'materiales', label: 'Materiales e insumos' }, { id: 'recetas', label: 'Recetas de muebles' }]} activa={tab} onChange={setTab} />
      {tab === 'materiales' ? <Materiales /> : <Recetas />}
    </div>
  );
}

function Materiales() {
  const { db, usuario, update, mostrarToast } = useApp();
  const [buscar, setBuscar] = useState('');
  const [editando, setEditando] = useState<Material | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [form, setForm] = useState<Omit<Material, 'id' | 'updated_at'>>({
    nombre: '', categoria: 'Tableros', unidad: 'plancha', owner_user_id: usuario?.id ?? 'u_admin',
    costo_base: 0, precio_lista: 0, precio_minimo_piso: 0,
    madera_forma: 'tabla', madera_espesor_mm: 0, madera_ancho_mm: 0, madera_largo_mm: 0, precio_modalidad: 'unidad',
  });
  const [uniEspesor, setUniEspesor] = useState<UnidadMedida>('in');
  const [uniAncho, setUniAncho] = useState<UnidadMedida>('in');
  const [uniLargo, setUniLargo] = useState<UnidadMedida>('ft');

  function abrir(m?: Material) {
    setEditando(m ?? null);
    setForm(m ? {
      nombre: m.nombre, categoria: m.categoria, unidad: m.unidad, owner_user_id: m.owner_user_id,
      costo_base: m.costo_base, precio_lista: m.precio_lista, precio_minimo_piso: m.precio_minimo_piso,
      madera_forma: m.madera_forma ?? 'tabla', madera_espesor_mm: m.madera_espesor_mm ?? 0,
      madera_ancho_mm: m.madera_ancho_mm ?? 0, madera_largo_mm: m.madera_largo_mm ?? 0,
      precio_modalidad: m.precio_modalidad ?? 'unidad',
    } : {
      nombre: '', categoria: 'Tableros', unidad: 'plancha', owner_user_id: usuario?.id ?? 'u_admin',
      costo_base: 0, precio_lista: 0, precio_minimo_piso: 0,
      madera_forma: 'tabla', madera_espesor_mm: 0, madera_ancho_mm: 0, madera_largo_mm: 0, precio_modalidad: 'unidad',
    });
    setUniEspesor('in'); setUniAncho('in'); setUniLargo('ft');
    setAbierto(true);
  }

  function guardar() {
    if (!form.nombre.trim()) { mostrarToast('Ingresa el nombre', 'error'); return; }
    if (form.precio_lista < form.precio_minimo_piso) { mostrarToast('El precio de lista no puede ser menor al piso', 'error'); return; }
    const esMadera = form.categoria === 'Madera sólida';
    const normalizado: Omit<Material, 'id' | 'updated_at'> = esMadera ? { ...form } : {
      ...form, madera_forma: undefined, madera_espesor_mm: undefined,
      madera_ancho_mm: undefined, madera_largo_mm: undefined, precio_modalidad: undefined,
    };
    update((draft) => {
      if (editando) {
        const m = draft.materials_catalog.find((x) => x.id === editando.id);
        if (m) Object.assign(m, normalizado, { updated_at: nowISO() });
      } else {
        draft.materials_catalog.push({ ...normalizado, id: uid('mat'), updated_at: nowISO() });
      }
    });
    mostrarToast(editando ? 'Material actualizado' : 'Material registrado');
    setAbierto(false);
  }

  const lista = db.materials_catalog.filter((m) => normalizar(m.nombre).includes(normalizar(buscar)));

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search size={17} className="absolute left-3 top-3.5 text-slate-400" />
          <Input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar material…" className="pl-10" />
        </div>
        <Button onClick={() => abrir()}><Plus size={17} /> Nuevo material</Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {lista.map((m) => {
          const margen = m.precio_lista ? ((m.precio_lista - m.costo_base) / m.precio_lista) * 100 : 0;
          return (
            <Card key={m.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2"><Boxes size={16} className="text-wood-600 dark:text-wood-400" /><p className="font-extrabold">{m.nombre}</p></div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{m.categoria} · por {m.unidad}</p>
                  {resumenMadera(m) && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-wood-700 dark:text-wood-300">
                      <TreePine size={13} /> {resumenMadera(m)} · {m.precio_modalidad === 'pie_tablar' ? 'precio por pie tablar' : 'precio por unidad'}
                    </p>
                  )}
                </div>
                <div className="flex gap-1">
                  <button onClick={() => abrir(m)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Editar"><Pencil size={16} /></button>
                  <button onClick={() => { if (confirm(`¿Eliminar ${m.nombre}?`)) update((d) => { d.materials_catalog = d.materials_catalog.filter((x) => x.id !== m.id); }); }} className="flex h-10 w-10 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40" aria-label="Eliminar"><Trash2 size={16} /></button>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <div><p className="text-[10px] font-bold uppercase text-slate-500">Costo</p><p className="tabular text-sm font-bold">{formatMoney(m.costo_base)}</p></div>
                <div><p className="text-[10px] font-bold uppercase text-slate-500">Lista</p><p className="tabular text-sm font-bold text-sky-600 dark:text-sky-400">{formatMoney(m.precio_lista)}</p></div>
                <div><p className="text-[10px] font-bold uppercase text-slate-500">Piso</p><p className="tabular text-sm font-bold text-red-600 dark:text-red-400">{formatMoney(m.precio_minimo_piso)}</p></div>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <Badge color={margen >= 25 ? 'green' : margen >= 15 ? 'amber' : 'red'}>Margen {formatNum(margen, 1)}%</Badge>
                <AuditStamp fecha={m.updated_at} />
              </div>
            </Card>
          );
        })}
        {lista.length === 0 && <Card><EmptyState icono={<Search size={20} />} titulo="Sin resultados" texto="Ajusta la búsqueda o crea un material nuevo." /></Card>}
      </div>

      <Modal open={abierto} onClose={() => setAbierto(false)} title={editando ? 'Editar material' : 'Nuevo material'}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Ej. Melamina blanca 18 mm" className="sm:col-span-2" />
          <Select label="Categoría" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
            {CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Input label="Unidad" value={form.unidad} onChange={(e) => setForm({ ...form, unidad: e.target.value })} placeholder="plancha, caja, galón…" />
          {form.categoria === 'Madera sólida' && (
            <div className="sm:col-span-2 rounded-xl border border-wood-200 bg-wood-50/60 p-3 dark:border-wood-900 dark:bg-wood-900/15">
              <p className="mb-2 flex items-center gap-2 text-sm font-extrabold text-wood-800 dark:text-wood-200"><TreePine size={16} /> Presentación de madera sólida</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Select label="Forma comercial" value={form.madera_forma ?? 'tabla'} onChange={(e) => setForm({ ...form, madera_forma: e.target.value as 'tabla' | 'cuarton' })}>
                  <option value="tabla">Tabla habilitada</option>
                  <option value="cuarton">Cuartón</option>
                </Select>
                <Select label="Tipo de precio" value={form.precio_modalidad ?? 'unidad'} onChange={(e) => setForm({ ...form, precio_modalidad: e.target.value as 'unidad' | 'pie_tablar' })}>
                  <option value="unidad">Por unidad</option>
                  <option value="pie_tablar">Por pie tablar</option>
                </Select>
                <CampoDimension label="Espesor" valor_mm={form.madera_espesor_mm ?? 0} unidades={['in', 'mm']} unidad={uniEspesor} onUnidad={setUniEspesor} onCambio={(mm) => setForm({ ...form, madera_espesor_mm: mm })} />
                <CampoDimension label="Ancho" valor_mm={form.madera_ancho_mm ?? 0} unidades={['in', 'cm']} unidad={uniAncho} onUnidad={setUniAncho} onCambio={(mm) => setForm({ ...form, madera_ancho_mm: mm })} />
                <CampoDimension label="Largo" valor_mm={form.madera_largo_mm ?? 0} unidades={['ft', 'm']} unidad={uniLargo} onUnidad={setUniLargo} onCambio={(mm) => setForm({ ...form, madera_largo_mm: mm })} />
              </div>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">Estas medidas alimentan la conversión automática tablas ↔ cuartón del cotizador. También puedes escribir «15 mm» o «3/4»» en cualquier campo.</p>
            </div>
          )}
          <Input label={form.categoria === 'Madera sólida' && form.precio_modalidad === 'pie_tablar' ? 'Precio por pie tablar (S/)' : 'Costo por unidad (S/)'} type="number" min="0" step="0.01" value={form.costo_base} onChange={(e) => setForm({ ...form, costo_base: Number(e.target.value) })} />
          <Input label="Precio de lista (S/)" type="number" min="0" step="0.01" value={form.precio_lista} onChange={(e) => setForm({ ...form, precio_lista: Number(e.target.value) })} />
          <Input label="Precio mínimo piso (S/)" type="number" min="0" step="0.01" value={form.precio_minimo_piso} onChange={(e) => setForm({ ...form, precio_minimo_piso: Number(e.target.value) })} />
          <Select label="Dueño" value={form.owner_user_id} onChange={(e) => setForm({ ...form, owner_user_id: e.target.value })}>
            {db.users.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </Select>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setAbierto(false)}>Cancelar</Button>
          <Button onClick={guardar}>Guardar</Button>
        </div>
      </Modal>
    </>
  );
}

function Recetas() {
  const { db, usuario, update, mostrarToast } = useApp();
  const [abierto, setAbierto] = useState(false);
  const [editando, setEditando] = useState<Recipe | null>(null);
  const [nombre, setNombre] = useState('');
  const [owner, setOwner] = useState(usuario?.id ?? 'u_admin');
  const [precio, setPrecio] = useState(100);
  const [lineas, setLineas] = useState<Array<{ material_id: string; cantidad_por_unidad: number }>>([{ material_id: db.materials_catalog[0]?.id ?? '', cantidad_por_unidad: 1 }]);

  function abrir(r?: Recipe) {
    setEditando(r ?? null);
    setNombre(r?.nombre_modelo ?? '');
    setOwner(r?.owner_user_id ?? usuario?.id ?? 'u_admin');
    setPrecio(r?.precio_sugerido ?? 100);
    setLineas(r?.materiales_base.length ? r.materiales_base.map((m) => ({ ...m })) : [{ material_id: db.materials_catalog[0]?.id ?? '', cantidad_por_unidad: 1 }]);
    setAbierto(true);
  }

  const costo = lineas.reduce((sum, l) => sum + (db.materials_catalog.find((m) => m.id === l.material_id)?.costo_base ?? 0) * l.cantidad_por_unidad, 0);

  function guardar() {
    if (!nombre.trim() || lineas.length === 0) { mostrarToast('Faltan datos de la receta', 'error'); return; }
    update((draft) => {
      if (editando) {
        const r = draft.product_recipes.find((x) => x.id === editando.id);
        if (r) Object.assign(r, { nombre_modelo: nombre, owner_user_id: owner, precio_sugerido: precio, materiales_base: lineas });
      } else {
        draft.product_recipes.push({ id: uid('rec'), nombre_modelo: nombre, owner_user_id: owner, precio_sugerido: precio, materiales_base: lineas, created_at: nowISO() });
      }
    });
    mostrarToast('Receta guardada');
    setAbierto(false);
  }

  return (
    <>
      <div className="flex justify-end"><Button onClick={() => abrir()}><Plus size={17} /> Nueva receta</Button></div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {db.product_recipes.map((r) => {
          const c = r.materiales_base.reduce((sum, l) => sum + (db.materials_catalog.find((m) => m.id === l.material_id)?.costo_base ?? 0) * l.cantidad_por_unidad, 0);
          const utilidad = r.precio_sugerido - c;
          return (
            <Card key={r.id}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2"><BookOpen size={17} className="text-wood-600 dark:text-wood-400" /><p className="font-extrabold">{r.nombre_modelo}</p></div>
                <div className="flex gap-1">
                  <button onClick={() => abrir(r)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil size={16} /></button>
                  <button onClick={() => { if (confirm('¿Eliminar receta?')) update((d) => { d.product_recipes = d.product_recipes.filter((x) => x.id !== r.id); }); }} className="flex h-10 w-10 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"><Trash2 size={16} /></button>
                </div>
              </div>
              <p className="mt-1 text-xs text-slate-500">Dueño: {db.users.find((u) => u.id === r.owner_user_id)?.nombre} · {r.materiales_base.length} materiales</p>
              <div className="mt-3 space-y-1">
                {r.materiales_base.map((l, i) => (
                  <p key={i} className="flex justify-between text-xs"><span className="truncate">{db.materials_catalog.find((m) => m.id === l.material_id)?.nombre ?? 'Material'}</span><b className="tabular">x{formatNum(l.cantidad_por_unidad, 2)}</b></p>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <p>Costo: <b className="tabular">{formatMoney(c)}</b></p>
                <p>Venta: <b className="tabular">{formatMoney(r.precio_sugerido)}</b></p>
                <p className="text-right font-bold text-emerald-600">{formatMoney(utilidad)}</p>
              </div>
              <div className="mt-2"><AuditStamp fecha={r.created_at} /></div>
            </Card>
          );
        })}
      </div>

      <Modal open={abierto} onClose={() => setAbierto(false)} title={editando ? 'Editar receta' : 'Nueva receta'} ancho="max-w-2xl">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Modelo de mueble" value={nombre} onChange={(e) => setNombre(e.target.value)} className="sm:col-span-2" placeholder="Ej. Mesa Comedor 1.50 m" />
          <Select label="Dueño" value={owner} onChange={(e) => setOwner(e.target.value)}>{db.users.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}</Select>
          <Input label="Precio sugerido (S/)" type="number" min="0" value={precio} onChange={(e) => setPrecio(Number(e.target.value))} />
        </div>
        <SectionTitle title="Materiales por unidad" />
        <div className="space-y-2">
          {lineas.map((l, i) => (
            <div key={i} className="grid grid-cols-[1fr_110px_44px] gap-2">
              <Select value={l.material_id} onChange={(e) => setLineas(lineas.map((x, j) => j === i ? { ...x, material_id: e.target.value } : x))}>
                {db.materials_catalog.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
              </Select>
              <Input type="number" min="0" step="0.01" value={l.cantidad_por_unidad} onChange={(e) => setLineas(lineas.map((x, j) => j === i ? { ...x, cantidad_por_unidad: Number(e.target.value) } : x))} />
              <button onClick={() => setLineas(lineas.filter((_, j) => j !== i))} className="flex h-11 w-11 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40" aria-label="Quitar"><Trash2 size={16} /></button>
            </div>
          ))}
        </div>
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => setLineas([...lineas, { material_id: db.materials_catalog[0]?.id ?? '', cantidad_por_unidad: 1 }])}><Plus size={14} /> Agregar material</Button>
        <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
          Costo estimado por unidad: <b className="tabular">{formatMoney(costo)}</b> · Utilidad sugerida: <b className="tabular text-emerald-600">{formatMoney(precio - costo)}</b>
        </div>
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setAbierto(false)}>Cancelar</Button><Button onClick={guardar}>Guardar receta</Button></div>
      </Modal>
    </>
  );
}

function normalizar(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
