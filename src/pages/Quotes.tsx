import { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, Check, Copy, History, MessageCircle, Plus, Ruler, Scissors, Send, Share2, ShoppingCart, Sparkles, Trash2, TreePine, X } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Badge, Button, Card, EmptyState, Input, Modal, NumberField, SectionTitle, Select, Tabs, AuditStamp } from '../components/UI';
import { uid } from '../lib/id';
import { fmtAudit, nowISO } from '../lib/dates';
import { mejorCuarton, precioEfectivo, type PlanCuarton } from '../lib/cuarton';
import type { Material } from '../types';
import {
  convertirDesdeMm, formatMoney, formatNum, normalizarNumero, parseMeasure, parseMeasureConUnidad,
  UNIDADES_MEDIDA, type UnidadMedida,
} from '../lib/measures';
import { optimizarCorte, type CutPieceInput } from '../lib/cuts';
import { calcularAserrado, consejeroCorte, PRESETS_TABLA } from '../lib/lumber';
import type { PurchaseItem, Quote, QuotePiece } from '../types';

const UNIDADES_CORTE: UnidadMedida[] = ['mm', 'cm', 'm', 'in'];
const UNIDADES_MADERA: UnidadMedida[] = ['mm', 'cm', 'in', 'ft'];

function nombreUnidad(unidad: UnidadMedida): string {
  return UNIDADES_MEDIDA.find((u) => u.id === unidad)?.label ?? unidad;
}

/** Unidad elegida por el usuario, recordada entre visitas al módulo. */
function useUnidadPersistida(clave: string, inicial: UnidadMedida, permitidas: UnidadMedida[]) {
  const [unidad, setUnidad] = useState<UnidadMedida>(() => {
    const guardada = localStorage.getItem(clave) as UnidadMedida | null;
    return guardada && permitidas.includes(guardada) ? guardada : inicial;
  });
  function cambiar(nueva: UnidadMedida) {
    setUnidad(nueva);
    localStorage.setItem(clave, nueva);
  }
  return [unidad, cambiar] as const;
}

function UnidadSelector({ unidad, onChange, opciones, label }: { unidad: UnidadMedida; onChange: (u: UnidadMedida) => void; opciones: UnidadMedida[]; label: string }) {
  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {opciones.map((opcion) => (
          <button
            key={opcion}
            onClick={() => onChange(opcion)}
            aria-pressed={unidad === opcion}
            className={`min-h-[48px] min-w-[56px] rounded-xl px-3 text-sm font-bold transition ${unidad === opcion ? 'bg-wood-600 text-white shadow-sm dark:bg-wood-500 dark:text-slate-950' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}
          >
            {nombreUnidad(opcion)}
          </button>
        ))}
      </div>
    </div>
  );
}

function formatearMm(valor_mm: number, unidad: UnidadMedida): string {
  return valor_mm > 0 ? String(convertirDesdeMm(valor_mm, unidad)) : '';
}

/** Medida en la unidad activa; acepta también texto con unidad explícita ("15 mm", "3/4\""). */
function MedidaCampo({
  valor_mm, unidad, onCambio, label, placeholder, className,
}: {
  valor_mm: number; unidad: UnidadMedida; onCambio: (mm: number) => void; label: string; placeholder?: string; className?: string;
}) {
  const [texto, setTexto] = useState(() => formatearMm(valor_mm, unidad));
  const ultimoMm = useRef(valor_mm);
  const ultimaUnidad = useRef(unidad);

  useEffect(() => {
    if (valor_mm !== ultimoMm.current || unidad !== ultimaUnidad.current) {
      ultimoMm.current = valor_mm;
      ultimaUnidad.current = unidad;
      setTexto(formatearMm(valor_mm, unidad));
    }
  }, [valor_mm, unidad]);

  return (
    <Input
      label={label}
      value={texto}
      className={className}
      inputMode="decimal"
      placeholder={placeholder ?? nombreUnidad(unidad)}
      onChange={(e) => {
        const limpio = normalizarNumero(e.target.value);
        setTexto(limpio);
        const resultado = parseMeasureConUnidad(limpio, unidad);
        const nuevoMm = resultado?.mm ?? 0;
        ultimoMm.current = nuevoMm;
        onCambio(nuevoMm);
      }}
    />
  );
}

export function Quotes() {
  const [tab, setTab] = useState('asistente');
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Cotizador y calculadoras</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Materiales para N muebles, medidas, cortes 2D y aserrado con kerf.</p>
      </div>
      <Tabs
        opciones={[{ id: 'asistente', label: 'Asistente rápido' }, { id: 'medidas', label: 'Convertidor' }, { id: 'cortes', label: 'Corte 2D' }, { id: 'madera', label: 'Madera sólida' }, { id: 'historial', label: 'Historial' }]}
        activa={tab} onChange={setTab}
      />
      {tab === 'asistente' ? <Asistente /> : tab === 'medidas' ? <Convertidor /> : tab === 'cortes' ? <Corte2D /> : tab === 'madera' ? <Madera /> : <Historial />}
    </div>
  );
}

function dimsMaterial(m: Material) {
  return {
    espesor_mm: m.madera_espesor_mm ?? 0,
    ancho_mm: m.madera_ancho_mm ?? 0,
    largo_mm: m.madera_largo_mm ?? 0,
  };
}

function etiquetaTabla(m: Material): string {
  const d = dimsMaterial(m);
  return `${formatNum(convertirDesdeMm(d.espesor_mm, 'mm'), 0)} mm x ${formatNum(convertirDesdeMm(d.ancho_mm, 'in'), 2)}" x ${formatNum(convertirDesdeMm(d.largo_mm, 'ft'), 0)}'`;
}

function etiquetaCuarton(m: Material): string {
  const d = dimsMaterial(m);
  // Presentación comercial del cuartón: ancho × grueso × largo.
  return `${formatNum(convertirDesdeMm(d.ancho_mm, 'in'), 0)}" x ${formatNum(convertirDesdeMm(d.espesor_mm, 'in'), 0)}" x ${formatNum(convertirDesdeMm(d.largo_mm, 'ft'), 0)}'`;
}

interface PlanVisible {
  material_id: string;
  tabla: Material;
  cuarton: Material;
  plan: PlanCuarton;
  cantidad: number;
}

function Asistente() {
  const { db, usuario, update, notify, mostrarToast } = useApp();
  const [ownerId, setOwnerId] = useState(usuario?.id ?? 'u_admin');
  const [recipeId, setRecipeId] = useState(db.product_recipes[0]?.id ?? '');
  const [unidades, setUnidades] = useState(5);
  const [clienteId, setClienteId] = useState('');
  const [modo, setModo] = useState<'descontar' | 'todo'>('descontar');
  const [paso, setPaso] = useState(1);
  const [eleccion, setEleccion] = useState<Record<string, 'tablas' | 'cuarton'>>({});
  const [compartir, setCompartir] = useState(false);

  const receta = db.product_recipes.find((r) => r.id === recipeId);
  const requeridos = useMemo(() => {
    if (!receta) return [];
    return receta.materiales_base.map((linea) => {
      const material = db.materials_catalog.find((m) => m.id === linea.material_id);
      const cantidad = linea.cantidad_por_unidad * unidades;
      const costo = material ? precioEfectivo(material, dimsMaterial(material)) : 0;
      const stock = db.personal_inventory
        .filter((p) => p.owner_user_id === ownerId && p.material_id_opcional === linea.material_id)
        .map((p) => ({ id: p.id, nombre_objeto: p.nombre_objeto, cantidad: p.cantidad, ubicacion: p.ubicacion_guardado }));
      const disponible = stock.reduce((a, s) => a + s.cantidad, 0);
      return {
        material_id: linea.material_id,
        nombre: material?.nombre ?? 'Material',
        unidad: material?.unidad ?? 'unidad',
        costo,
        requerido: cantidad,
        disponible,
        stock,
        faltante: modo === 'descontar' ? Math.max(0, cantidad - disponible) : cantidad,
      };
    });
  }, [receta, db.materials_catalog, db.personal_inventory, unidades, ownerId, modo]);

  const cuartonesCatalogo = useMemo(
    () => db.materials_catalog.filter((m) => m.categoria === 'Madera sólida' && m.madera_forma === 'cuarton'),
    [db.materials_catalog],
  );

  /** Alternativas de cuartón para cada línea de tablas que falte comprar. */
  const planes = useMemo<PlanVisible[]>(() => requeridos.flatMap((r) => {
    const tabla = db.materials_catalog.find((m) => m.id === r.material_id);
    if (!tabla || tabla.madera_forma !== 'tabla' || r.faltante <= 0) return [];
    const mejor = mejorCuarton(tabla, cuartonesCatalogo, Math.ceil(r.faltante), 3);
    return mejor ? [{ material_id: r.material_id, tabla, cuarton: mejor.cuarton, plan: mejor.plan, cantidad: Math.ceil(r.faltante) }] : [];
  }), [requeridos, db.materials_catalog, cuartonesCatalogo]);

  const porCuarton = planes.filter((p) => eleccion[p.material_id] === 'cuarton');
  const idsPorCuarton = new Set(porCuarton.map((p) => p.material_id));
  const totalRequerido = requeridos.reduce((a, r) => a + r.requerido * r.costo, 0);
  const totalComprar = requeridos
    .filter((r) => !idsPorCuarton.has(r.material_id))
    .reduce((a, r) => a + r.faltante * r.costo, 0)
    + porCuarton.reduce((a, p) => a + p.plan.costo_cuartones, 0);
  const hayStock = requeridos.some((r) => r.disponible > 0);

  const textoCotizacion = receta ? [
    'COTIZACIÓN — TALLER LP',
    `Mueble: ${receta.nombre_modelo}`,
    `Cantidad: ${unidades}`,
    `Precio unitario: ${formatMoney(receta.precio_sugerido)}`,
    `Precio total: ${formatMoney(receta.precio_sugerido * unidades)}`,
    `Fecha/hora: ${fmtAudit(nowISO())}`,
  ].join('\n') : '';

  function cancelar() {
    setPaso(1);
    setRecipeId(db.product_recipes[0]?.id ?? '');
    setUnidades(5);
    setClienteId('');
    setModo('descontar');
    setEleccion({});
    setCompartir(false);
    mostrarToast('Cotización cancelada · no se generó ningún pedido');
  }

  function confirmar() {
    if (!receta) return;
    const piezas: QuotePiece[] = [];
    const faltantes: PurchaseItem[] = requeridos.flatMap((r) => {
      const alternativa = planes.find((p) => p.material_id === r.material_id);
      if (alternativa && eleccion[r.material_id] === 'cuarton') {
        return [{
          id: uid('pi'), nombre: alternativa.cuarton.nombre,
          cantidad: Math.max(1, alternativa.plan.cuartones), cantidad_comprada: 0,
          unidad: alternativa.cuarton.unidad,
          costo_unitario: precioEfectivo(alternativa.cuarton, dimsMaterial(alternativa.cuarton)),
          estado: 'pendiente' as const, solicitado_por: ownerId, created_at: nowISO(),
          instrucciones: alternativa.plan.instrucciones,
        }];
      }
      if (r.faltante <= 0) return [];
      return [{
        id: uid('pi'), nombre: r.nombre, cantidad: Math.ceil(r.faltante), cantidad_comprada: 0,
        unidad: r.unidad, costo_unitario: r.costo, estado: 'pendiente' as const,
        solicitado_por: ownerId, created_at: nowISO(),
      }];
    });
    const detalleCuartones = porCuarton.map((p) => `${p.plan.cuartones} × ${p.cuarton.nombre} (${p.plan.instrucciones})`).join(' · ');
    update((draft) => {
      draft.quotes_calculations.unshift({
        id: uid('quote'), cliente_id: clienteId || undefined, user_tag_id: ownerId, tipo: 'rapida',
        cantidad_unidades: unidades, piezas, config_kerf: 3,
        costos: { materiales: totalComprar, mano_obra: 0, total: totalComprar },
        margen_pct: 35, precio_sugerido: receta.precio_sugerido * unidades, created_at: nowISO(),
        notas: `${unidades} × ${receta.nombre_modelo} · ${modo === 'descontar' ? 'Se descontó stock personal' : 'Compra todo nuevo'}${detalleCuartones ? ` · Por cuartón: ${detalleCuartones}` : ''}`,
      });
      if (modo === 'descontar') {
        for (const r of requeridos) {
          let porUsar = Math.min(r.requerido, r.disponible);
          for (const s of r.stock) {
            if (porUsar <= 0) break;
            const item = draft.personal_inventory.find((p) => p.id === s.id);
            if (!item) continue;
            const usar = Math.min(item.cantidad, porUsar);
            item.cantidad = Math.max(0, item.cantidad - usar);
            item.updated_at = nowISO();
            porUsar -= usar;
          }
        }
      }
      if (faltantes.length > 0) {
        draft.purchase_orders.unshift({
          id: uid('po'), solicitante_id: ownerId, comprador_id: usuario?.id ?? 'u_admin', requesterId: ownerId,
          fecha_programada_compra: nowISO(), estado: 'pendiente', items: faltantes,
          incidentes: [], boletas: [], created_at: nowISO(), updated_at: nowISO(),
          notas: `Generado desde cotización rápida: ${receta.nombre_modelo}${detalleCuartones ? ` · Instrucciones de corte: ${detalleCuartones}` : ''}`,
        });
      }
    });
    notify('Pedido generado', `${unidades} × ${receta.nombre_modelo} · ${formatMoney(totalComprar)}`, 'compra', ownerId);
    mostrarToast(faltantes.length > 0 ? 'Pedido enviado a Compras' : 'Cotización guardada · no hacía falta comprar');
    setPaso(1);
    setEleccion({});
  }

  async function copiarTexto() {
    try {
      await navigator.clipboard.writeText(textoCotizacion);
      mostrarToast('Texto de la cotización copiado');
    } catch {
      const temporal = document.createElement('textarea');
      temporal.value = textoCotizacion;
      document.body.appendChild(temporal);
      temporal.select();
      document.execCommand('copy');
      temporal.remove();
      mostrarToast('Texto de la cotización copiado');
    }
  }

  async function compartirNativo() {
    if (navigator.share) {
      try { await navigator.share({ title: 'Cotización Taller LP', text: textoCotizacion }); return; } catch { /* cancelado: se ofrece copiar */ }
    }
    await copiarTexto();
  }

  function compartirWhatsapp() {
    window.open(`https://wa.me/?text=${encodeURIComponent(textoCotizacion)}`, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle title="Paso 1 · ¿Cuántas mesas deseas hacer?" subtitle="Elige modelo, cantidad y dueño" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select label="Modelo" value={recipeId} onChange={(e) => { setRecipeId(e.target.value); setPaso(1); setEleccion({}); }}>
            {db.product_recipes.map((r) => <option key={r.id} value={r.id}>{r.nombre_modelo}</option>)}
          </Select>
          <Input label="Cantidad de unidades" type="number" min="1" value={unidades} onChange={(e) => { setUnidades(Math.max(1, Number(e.target.value))); setPaso(1); setEleccion({}); }} />
          <Select label="Dueño" value={ownerId} onChange={(e) => { setOwnerId(e.target.value); setPaso(1); }}>
            {db.users.filter((u) => u.activo).map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </Select>
          <Select label="Cliente (opcional)" value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
            <option value="">Sin cliente</option>
            {db.customers.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Select>
        </div>
        <div className="mt-4 flex items-center justify-between rounded-xl bg-wood-50 p-3 dark:bg-wood-900/20">
          <p className="text-sm">Costo total de materiales: <b className="tabular">{formatMoney(totalRequerido)}</b></p>
          <Button onClick={() => setPaso(2)} disabled={!receta}>Continuar <Check size={16} /></Button>
        </div>
      </Card>

      {paso === 2 && (
        <Card>
          <SectionTitle title="Paso 2 · Detección en Mi Inventario" subtitle="Cruce automático con lo que ya tienes guardado" />
          {hayStock && (
            <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm dark:border-emerald-900 dark:bg-emerald-950/30">
              <p className="font-bold text-emerald-700 dark:text-emerald-300">¡Ya tienes materiales guardados!</p>
              {requeridos.filter((r) => r.disponible > 0).map((r) => (
                <p key={r.material_id} className="mt-1 text-xs">
                  {formatNum(Math.min(r.disponible, r.requerido), 2)} {r.unidad} de {r.nombre} en: <b>{r.stock.map((s) => s.ubicacion).join(', ')}</b>
                </p>
              ))}
            </div>
          )}
          <div className="space-y-2">
            {requeridos.map((r) => (
              <div key={r.material_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                <div><p className="text-sm font-bold">{r.nombre}</p><p className="text-[11px] text-slate-500">Necesitas {formatNum(r.requerido, 2)} {r.unidad} · tienes {formatNum(r.disponible, 2)}</p></div>
                <Badge color={r.faltante === 0 ? 'green' : r.faltante < r.requerido ? 'amber' : 'red'}>Faltan {formatNum(r.faltante, 2)}</Badge>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button onClick={() => setModo('descontar')} className={`min-h-[64px] rounded-xl border-2 p-3 text-left text-sm ${modo === 'descontar' ? 'border-wood-500 bg-wood-50 dark:bg-wood-900/30' : 'border-slate-200 dark:border-slate-700'}`}>
              <b>Descontar lo que ya tengo</b><p className="text-xs text-slate-500">Se rebaja tu stock y se pide solo el faltante.</p>
            </button>
            <button onClick={() => setModo('todo')} className={`min-h-[64px] rounded-xl border-2 p-3 text-left text-sm ${modo === 'todo' ? 'border-wood-500 bg-wood-50 dark:bg-wood-900/30' : 'border-slate-200 dark:border-slate-700'}`}>
              <b>Comprar todo nuevo</b><p className="text-xs text-slate-500">Se pide el 100% sin tocar tu stock.</p>
            </button>
          </div>

          {planes.length > 0 && (
            <div className="mt-4 rounded-xl border border-wood-200 bg-wood-50/60 p-3 dark:border-wood-900 dark:bg-wood-900/15">
              <SectionTitle title="Alternativa de Compra por Cuartón" subtitle="Cortes a lo ancho (rip) y a lo grueso (resaw), descontando 3 mm de kerf" action={<TreePine size={20} className="text-wood-600 dark:text-wood-400" />} />
              <div className="space-y-3">
                {planes.map((p) => {
                  const elegido = eleccion[p.material_id] ?? 'tablas';
                  return (
                    <div key={p.material_id} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                      <p className="text-sm font-extrabold">
                        Necesitas {p.cantidad} {p.cantidad === 1 ? 'tabla' : 'tablas'} de {etiquetaTabla(p.tabla)}
                        <span className="mx-1 text-slate-400">—</span>
                        O puedes comprar <b>{p.plan.cuartones} {p.plan.cuartones === 1 ? 'cuartón' : 'cuartones'} de {etiquetaCuarton(p.cuarton)}</b> y cortarlo en {p.plan.tablas_obtenidas} {p.plan.tablas_obtenidas === 1 ? 'tabla' : 'tablas'} de {etiquetaTabla(p.tabla)}.
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        Te sobran <b>{p.plan.tablas_sobrantes}</b> {p.plan.tablas_sobrantes === 1 ? 'tabla/listón' : 'tablas/listones'} y {p.plan.observacion}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Rip: {p.plan.rip} a lo ancho · Resaw: {p.plan.resaw} a lo grueso · {p.plan.tramos_largo} {p.plan.tramos_largo === 1 ? 'tramo' : 'tramos'} de largo · kerf 3 mm
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          onClick={() => setEleccion({ ...eleccion, [p.material_id]: 'tablas' })}
                          aria-pressed={elegido === 'tablas'}
                          className={`min-h-[48px] rounded-xl px-3 text-sm font-bold ${elegido === 'tablas' ? 'bg-wood-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}
                        >Comprar como Tablas · {formatMoney(p.plan.costo_tablas)}</button>
                        <button
                          onClick={() => setEleccion({ ...eleccion, [p.material_id]: 'cuarton' })}
                          aria-pressed={elegido === 'cuarton'}
                          className={`min-h-[48px] rounded-xl px-3 text-sm font-bold ${elegido === 'cuarton' ? 'bg-wood-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}
                        >Comprar como Cuartón · {formatMoney(p.plan.costo_cuartones)}</button>
                      </div>
                      {elegido === 'cuarton' && <p className="mt-2 text-[11px] italic text-wood-700 dark:text-wood-300">Pedido: {p.plan.instrucciones}</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
            <p className="text-sm">Total a comprar: <b className="tabular">{formatMoney(totalComprar)}</b></p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <Button variant="secondary" onClick={cancelar}><X size={16} /> CANCELAR</Button>
              <Button variant="secondary" onClick={() => setCompartir(true)}><Share2 size={16} /> COMPARTIR COTIZACIÓN</Button>
              <Button onClick={confirmar}><ShoppingCart size={16} /> GENERAR PEDIDO</Button>
            </div>
          </div>
        </Card>
      )}
      {!receta && <Card><EmptyState icono={<Sparkles size={22} />} titulo="Crea una receta" texto="Registra un modelo de mueble en Catálogo y recetas para usar el asistente." /></Card>}

      <Modal open={compartir} onClose={() => setCompartir(false)} title="Vista previa para el cliente" ancho="max-w-xl">
        <p className="text-xs text-slate-500 dark:text-slate-400">Solo datos del presupuesto. No se crea ningún pedido ni se toca el inventario.</p>
        <div className="mt-3 rounded-xl border border-wood-200 bg-wood-50/60 p-4 dark:border-wood-900 dark:bg-wood-900/15">
          <p className="text-lg font-extrabold text-wood-800 dark:text-wood-200">Taller LP</p>
          {receta && (
            <div className="mt-3 space-y-1 text-sm">
              <p><b>Mueble:</b> {receta.nombre_modelo}</p>
              <p><b>Cantidad:</b> {unidades}</p>
              <p><b>Precio unitario:</b> <span className="tabular">{formatMoney(receta.precio_sugerido)}</span></p>
              <p><b>Precio total:</b> <span className="tabular text-lg font-extrabold text-emerald-700 dark:text-emerald-400">{formatMoney(receta.precio_sugerido * unidades)}</span></p>
              <p className="text-xs text-slate-500"><b>Fecha/hora:</b> {fmtAudit(nowISO())}</p>
            </div>
          )}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <Button variant="secondary" onClick={compartirNativo}><Send size={16} /> Compartir</Button>
          <Button variant="secondary" onClick={compartirWhatsapp}><MessageCircle size={16} /> WhatsApp</Button>
          <Button onClick={copiarTexto}><Copy size={16} /> Copiar texto</Button>
        </div>
      </Modal>
    </div>
  );
}

function Convertidor() {
  const [valor, setValor] = useState('2440 mm');
  const resultado = parseMeasure(valor);
  return (
    <Card>
      <div className="sticky top-[68px] z-10 -mx-4 mb-4 rounded-t-2xl border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <SectionTitle title="Convertidor universal flotante" subtitle="mm · cm · m · pulgadas · fracciones · pies" action={<Ruler size={20} className="text-wood-600 dark:text-wood-400" />} />
        <Input value={valor} onChange={(e) => setValor(e.target.value)} placeholder={'Ej. 2440 mm, 96", 3/4", 8 ft, 2\'6"'} className="tabular text-lg font-bold" />
      </div>
      {resultado ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ['Milímetros', `${formatNum(resultado.mm, 3)} mm`],
            ['Centímetros', `${formatNum(resultado.cm, 3)} cm`],
            ['Pulgadas decimales', `${formatNum(resultado.pulgadas, 4)} in`],
            ['Fracción comercial', resultado.fraccion],
            ['Pies', `${formatNum(resultado.pies, 4)} ft`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p className="text-[10px] font-bold uppercase text-slate-500">{label}</p>
              <p className="tabular mt-1 text-lg font-extrabold">{value}</p>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState titulo="Medida no reconocida" texto='Usa unidades como "2440 mm", "244 cm", "2.44 m", "96\"", "3/4\"" o "8 ft".' />
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {['2440 mm', '244 cm', '2.44 m', '96"', '3/4"', '8 ft'].map((e) => <button key={e} onClick={() => setValor(e)} className="chip bg-slate-100 text-slate-600 hover:bg-wood-100 dark:bg-slate-800 dark:text-slate-300">{e}</button>)}
      </div>
    </Card>
  );
}

function Corte2D() {
  const { usuario, update, mostrarToast } = useApp();
  const [unidad, setUnidad] = useUnidadPersistida('taller-carpinteria-unidad-corte', 'mm', UNIDADES_CORTE);
  const [tableroL, setTableroL] = useState(2440);
  const [tableroW, setTableroW] = useState(1220);
  const [kerf, setKerf] = useState(3);
  const [piezas, setPiezas] = useState<CutPieceInput[]>([
    { id: 'p1', largo_mm: 1500, ancho_mm: 750, cantidad: 1, etiqueta: 'Tapa mesa', tapacanto: true, veta: false },
    { id: 'p2', largo_mm: 700, ancho_mm: 700, cantidad: 4, etiqueta: 'Pata', tapacanto: true, veta: false },
  ]);

  const resultado = useMemo(() => optimizarCorte(tableroL, tableroW, kerf, piezas), [tableroL, tableroW, kerf, piezas]);
  const etq = nombreUnidad(unidad);

  function guardar() {
    update((draft) => {
      draft.quotes_calculations.unshift({
        id: uid('quote'), user_tag_id: usuario?.id ?? 'u_admin', tipo: 'tablero', cantidad_unidades: 1,
        piezas: piezas.map((p) => ({ id: p.id, largo_mm: p.largo_mm, ancho_mm: p.ancho_mm, cantidad: p.cantidad, tapacanto: !!p.tapacanto, veta: !!p.veta })),
        config_kerf: kerf, costos: { materiales: 0, mano_obra: 0, total: 0 }, margen_pct: 0, precio_sugerido: 0,
        created_at: nowISO(), notas: `Corte 2D: eficiencia ${resultado.eficiencia}% · unidad ${etq}`,
      });
    });
    mostrarToast('Mapa de corte guardado en el historial');
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
      <Card>
        <SectionTitle title="Datos del tablero" subtitle="La unidad elegida se recuerda al volver a abrir" action={<Scissors size={19} className="text-wood-600" />} />
        <UnidadSelector label="Unidad del tablero" unidad={unidad} onChange={setUnidad} opciones={UNIDADES_CORTE} />
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          <MedidaCampo label={`Largo / base (horizontal) · ${etq}`} valor_mm={tableroL} unidad={unidad} onCambio={setTableroL} />
          <MedidaCampo label={`Ancho / alto (vertical) · ${etq}`} valor_mm={tableroW} unidad={unidad} onCambio={setTableroW} />
          <MedidaCampo label={`Kerf / disco · ${etq}`} valor_mm={kerf} unidad={unidad} onCambio={setKerf} />
        </div>

        <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <SectionTitle title="Piezas a cortar" subtitle="Orientación referida al mapa de corte" action={<Badge color="wood">{etq}</Badge>} />
          <UnidadSelector label="Unidad de las piezas" unidad={unidad} onChange={setUnidad} opciones={UNIDADES_CORTE} />
          <div className="mt-3 space-y-2">
            {piezas.map((p, i) => (
              <div key={p.id} className="rounded-xl border border-slate-100 p-2 dark:border-slate-800">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold">Pieza {i + 1}</p>
                  <span className="text-[11px] text-slate-500">Medidas en {etq}</span>
                  <button onClick={() => setPiezas(piezas.filter((_, j) => j !== i))} className="text-red-600" aria-label="Quitar pieza"><Trash2 size={14} /></button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <MedidaCampo
                    label="Ancho (Base / Horizontal)"
                    valor_mm={p.largo_mm} unidad={unidad}
                    onCambio={(valor) => setPiezas(piezas.map((x, j) => j === i ? { ...x, largo_mm: valor } : x))}
                  />
                  <MedidaCampo
                    label="Alto / Largo (Vertical)"
                    valor_mm={p.ancho_mm} unidad={unidad}
                    onCambio={(valor) => setPiezas(piezas.map((x, j) => j === i ? { ...x, ancho_mm: valor } : x))}
                  />
                  <Input label="Etiqueta" value={p.etiqueta ?? ''} onChange={(e) => setPiezas(piezas.map((x, j) => j === i ? { ...x, etiqueta: e.target.value } : x))} placeholder="Etiqueta" />
                  <NumberField
                    label={`Cantidad · ${etq}`}
                    min={1}
                    value={p.cantidad}
                    onValueChange={(valor) => setPiezas(piezas.map((x, j) => j === i ? { ...x, cantidad: Math.max(1, Math.floor(valor)) } : x))}
                  />
                </div>
                <div className="mt-2 flex gap-3 text-[11px]">
                  <label className="flex items-center gap-1"><input type="checkbox" checked={!!p.tapacanto} onChange={(e) => setPiezas(piezas.map((x, j) => j === i ? { ...x, tapacanto: e.target.checked } : x))} /> Tapacanto</label>
                  <label className="flex items-center gap-1"><input type="checkbox" checked={!!p.veta} onChange={(e) => setPiezas(piezas.map((x, j) => j === i ? { ...x, veta: e.target.checked } : x))} /> Respetar veta</label>
                </div>
              </div>
            ))}
          </div>
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => setPiezas([...piezas, { id: uid('pz'), largo_mm: 600, ancho_mm: 400, cantidad: 1, etiqueta: `Pieza ${piezas.length + 1}` }])}><Plus size={14} /> Agregar pieza</Button>
        </div>
      </Card>

      <Card>
        <SectionTitle
          title="Mapa de corte en vivo"
          subtitle={`Tablero ${formatNum(convertirDesdeMm(tableroL, unidad), 1)} × ${formatNum(convertirDesdeMm(tableroW, unidad), 1)} ${etq} · kerf ${formatNum(convertirDesdeMm(kerf, unidad), 2)} ${etq}`}
          action={<Button size="sm" onClick={guardar}><Check size={14} /> Guardar</Button>}
        />
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-wood-50/40 p-2 dark:border-slate-700 dark:bg-slate-800/40">
          <svg viewBox={`0 0 ${Math.max(1, tableroL)} ${Math.max(1, tableroW)}`} className="h-auto w-full min-w-[420px]" role="img" aria-label="Mapa de corte del tablero">
            <rect x="0" y="0" width={tableroL} height={tableroW} fill="none" stroke="#b45309" strokeWidth={Math.max(2, tableroL / 400)} strokeDasharray={`${tableroL / 80} ${tableroL / 160}`} />
            {resultado.piezas.map((p, i) => (
              <g key={`${p.id}-${i}`}>
                <rect x={p.x} y={p.y} width={p.w} height={p.h} fill={p.tapacanto ? '#fbbf2477' : '#38bdf855'} stroke="#b45309" strokeWidth={Math.max(1, tableroL / 900)} />
                <text x={p.x + p.w / 2} y={p.y + p.h / 2} fontSize={Math.max(14, tableroL / 70)} textAnchor="middle" dominantBaseline="middle" fill="#78350f" fontWeight="700">{p.etiqueta.slice(0, 12)}</text>
              </g>
            ))}
          </svg>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800"><p className="text-[10px] uppercase text-slate-500">Eficiencia</p><p className="tabular text-lg font-extrabold text-emerald-600">{formatNum(resultado.eficiencia, 1)}%</p></div>
          <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800"><p className="text-[10px] uppercase text-slate-500">Sobrante</p><p className="tabular text-lg font-extrabold text-amber-600">{formatNum(resultado.sobrante_pct, 1)}%</p></div>
          <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800"><p className="text-[10px] uppercase text-slate-500">Piezas</p><p className="tabular text-lg font-extrabold">{resultado.piezas.length}</p></div>
        </div>
        {resultado.sin_cabida.length > 0 && (
          <div className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
            <b>{resultado.sin_cabida.length} piezas no caben</b> en este tablero: {resultado.sin_cabida.map((p) => `${p.etiqueta ?? p.id} (${p.largo_mm}×${p.ancho_mm} mm)`).join(', ')}
          </div>
        )}
      </Card>
    </div>
  );
}

function Madera() {
  const { usuario, update, mostrarToast } = useApp();
  const [unidad, setUnidad] = useUnidadPersistida('taller-carpinteria-unidad-madera', 'mm', UNIDADES_MADERA);
  const [precio, setPrecio] = useState(55);
  const [dTotal, setDTotal] = useState(304.8);
  const [ancho, setAncho] = useState(304.8);
  const [espesor, setEspesor] = useState(19.05);
  const [largo, setLargo] = useState(2438.4);
  const [kerf, setKerf] = useState(3);
  const [espesorTabla, setEspesorTabla] = useState(19.05);

  const etq = nombreUnidad(unidad);
  const fmt = (valor_mm: number) => formatNum(convertirDesdeMm(valor_mm, unidad), 3);

  const resultado = calcularAserrado({
    precio_pie_tablar: precio,
    d_total_pulgadas: dTotal / 25.4,
    e_tabla_mm: espesorTabla,
    kerf_mm: kerf,
    largo_pies: largo / 304.8,
    ancho_pulgadas: ancho / 25.4,
    espesor_pulgadas: espesor / 25.4,
  });
  const consejo = useMemo(() => consejeroCorte(dTotal, espesorTabla, kerf), [dTotal, espesorTabla, kerf]);

  function guardar() {
    update((draft) => {
      draft.quotes_calculations.unshift({
        id: uid('quote'), user_tag_id: usuario?.id ?? 'u_admin', tipo: 'solida', cantidad_unidades: resultado.total_piezas,
        piezas: [], config_kerf: kerf,
        costos: { materiales: precio, mano_obra: 0, total: precio }, margen_pct: 0,
        precio_sugerido: 0, created_at: nowISO(), notas: `Aserrado: ${resultado.piezas} piezas · ${resultado.formula}`,
      });
    });
    mostrarToast('Cálculo guardado');
  }

  const tonoConsejo = consejo.estado === 'mejora'
    ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30'
    : consejo.estado === 'aprovechamiento'
      ? 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30'
      : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60';

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <SectionTitle title="Calculadora de aserrado" subtitle="N = floor((D_total + Kerf) / (E_tabla + Kerf))" action={<TreePine size={20} className="text-wood-600" />} />
        <UnidadSelector label="Unidad del cuartón y del grosor de corte" unidad={unidad} onChange={setUnidad} opciones={UNIDADES_MADERA} />
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">También puedes escribir la unidad en el campo: <b>15 mm</b>, <b>3/4"</b> o <b>8 ft</b>.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <NumberField label="Precio por pie tablar (S/)" min={0} value={precio} onValueChange={setPrecio} />
          <MedidaCampo label={`Largo total D_total · ${etq}`} valor_mm={dTotal} unidad={unidad} onCambio={setDTotal} />
          <MedidaCampo label={`Ancho del cuartón · ${etq}`} valor_mm={ancho} unidad={unidad} onCambio={setAncho} />
          <MedidaCampo label={`Espesor del cuartón · ${etq}`} valor_mm={espesor} unidad={unidad} onCambio={setEspesor} />
          <MedidaCampo label={`Largo del tablero · ${etq}`} valor_mm={largo} unidad={unidad} onCambio={setLargo} />
          <MedidaCampo label={`Kerf de sierra · ${etq}`} valor_mm={kerf} unidad={unidad} onCambio={setKerf} />
        </div>
        <div className="mt-4">
          <p className="label">Simulador automático · grosor deseado de la tabla</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS_TABLA.map((p) => (
              <button key={p.label} onClick={() => setEspesorTabla(p.mm)} className={`chip min-h-[44px] ${Math.abs(espesorTabla - p.mm) < 0.01 ? 'bg-wood-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{p.label}</button>
            ))}
          </div>
          <MedidaCampo label={`Grosor de corte deseado (E_tabla) · ${etq}`} valor_mm={espesorTabla} unidad={unidad} onCambio={setEspesorTabla} className="mt-2" placeholder={etq} />
        </div>
      </Card>
      <Card>
        <SectionTitle title="Resultado" action={<Button size="sm" onClick={guardar}><Check size={14} /> Guardar</Button>} />
        <div className="rounded-2xl bg-wood-50 p-5 text-center dark:bg-wood-900/20">
          <p className="text-sm font-bold text-wood-700 dark:text-wood-300">Piezas obtenibles</p>
          <p className="tabular text-6xl font-extrabold text-wood-800 dark:text-wood-200">{resultado.piezas}</p>
          <p className="mt-2 text-xs text-slate-500">de un pie tablar de {fmt(dTotal)} {etq}</p>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><p className="text-[10px] uppercase text-slate-500">Desperdicio</p><p className="tabular text-lg font-bold">{fmt(resultado.desperdicio_mm)} {etq}</p></div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><p className="text-[10px] uppercase text-slate-500">Costo por pieza</p><p className="tabular text-lg font-bold">{formatMoney(resultado.costo_por_pieza)}</p></div>
        </div>

        <div className={`mt-3 rounded-xl border p-3 ${tonoConsejo}`}>
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles size={18} className="text-wood-600 dark:text-wood-400" />
            <p className="font-extrabold">{consejo.titulo}</p>
            <Badge color={consejo.estado === 'mejora' ? 'green' : consejo.estado === 'aprovechamiento' ? 'amber' : 'slate'}>{consejo.estado}</Badge>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{consejo.mensaje}</p>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <span>Actual: {fmt(consejo.grosor_actual_mm)} {etq}</span>
            <span>Sugerido: {fmt(consejo.grosor_sugerido_mm)} {etq}</span>
            <span>Piezas: {consejo.piezas_actuales} → {consejo.piezas_sugeridas}</span>
          </div>
          {(consejo.estado === 'mejora' || consejo.estado === 'aprovechamiento') && Math.abs(consejo.grosor_sugerido_mm - espesorTabla) > 0.001 && (
            <Button size="sm" className="mt-2" onClick={() => setEspesorTabla(consejo.grosor_sugerido_mm)}>
              <Check size={14} /> Aplicar {fmt(consejo.grosor_sugerido_mm)} {etq}
            </Button>
          )}
        </div>

        <p className="mt-3 break-words rounded-xl bg-slate-50 p-3 font-mono text-[11px] text-slate-500 dark:bg-slate-800">{resultado.formula}</p>
      </Card>
    </div>
  );
}

function Historial() {
  const { db } = useApp();
  return (
    <div className="space-y-3">
      {db.quotes_calculations.length === 0 && <Card><EmptyState icono={<History size={22} />} titulo="Sin cotizaciones" texto="Las cotizaciones y mapas de corte que guardes aparecerán aquí." /></Card>}
      {db.quotes_calculations.map((q: Quote) => (
        <Card key={q.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2"><Calculator size={17} className="text-wood-600" /><p className="font-extrabold">{q.tipo === 'rapida' ? 'Cotización rápida' : q.tipo === 'tablero' ? 'Corte de tablero' : 'Aserrado de madera'}</p><Badge color="blue">{q.cantidad_unidades} uds.</Badge></div>
            <p className="tabular font-extrabold text-emerald-600">{formatMoney(q.precio_sugerido)}</p>
          </div>
          {q.notas && <p className="mt-1 text-xs text-slate-500">{q.notas}</p>}
          <div className="mt-2 flex flex-wrap justify-between gap-2"><AuditStamp fecha={q.created_at} autor={db.users.find((u) => u.id === q.user_tag_id)?.nombre} /><p className="text-xs text-slate-500">Kerf: {q.config_kerf} mm · {q.piezas.length} piezas</p></div>
        </Card>
      ))}
    </div>
  );
}
