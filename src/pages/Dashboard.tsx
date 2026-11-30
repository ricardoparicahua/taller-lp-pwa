import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, Calculator, ChevronLeft, ChevronRight, CircleAlert, Lock, Megaphone, MessageCircle,
  PackagePlus, PauseCircle, Plus, Send, ShoppingCart, TrendingUp, Users, Wallet, Wrench,
} from 'lucide-react';
import { useApp, type Page } from '../store/AppContext';
import { Badge, Button, Card, EmptyState, Input, SectionTitle, Stat, Textarea, AuditStamp } from '../components/UI';
import { EstadoLogisticoVisual } from '../components/EstadoLogisticoVisual';
import { colorPedido, estadoPedido, etiquetaPedido, resumenPedido } from '../lib/logistics';
import { deudasPorUsuario, liquidacionesPendientes, rentabilidad, rentabilidadPorMueble, userName } from '../lib/selectors';
import { fmtAudit, nowISO } from '../lib/dates';
import { formatMoney, formatNum } from '../lib/measures';
import { uid } from '../lib/id';
import type { FeedPost } from '../types';

export function Dashboard() {
  const { db, usuario, setPage, abrirVoz } = useApp();
  const [filtro, setFiltro] = useState('');
  const esAdmin = usuario?.rol === 'admin';

  const deudas = useMemo(() => deudasPorUsuario(db, usuario, filtro), [db, usuario, filtro]);
  const saldo = useMemo(() => liquidacionesPendientes(db, usuario, filtro).reduce((a, x) => a + x.item.saldo_adeudado_dueno, 0), [db, usuario, filtro]);
  const sem = rentabilidad(db, usuario, 7, filtro);
  const mes = rentabilidad(db, usuario, 30, filtro);
  const muebles = rentabilidadPorMueble(db, usuario, filtro).slice(0, 6);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-wood-600 dark:text-wood-400">{fmtAudit(nowISO()).split(' - ')[0]}</p>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Hola, {usuario?.nombre.split(' ')[0]} 👋</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Resumen del taller · {fmtAudit(nowISO())}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setPage('ventas')} size="sm"><PackagePlus size={16} /> Nueva venta</Button>
          <Button variant="secondary" onClick={() => setPage('compras')} size="sm"><ShoppingCart size={16} /> Pedir material</Button>
          <Button variant="secondary" onClick={abrirVoz} size="sm"><Send size={16} /> Dictar</Button>
        </div>
      </div>

      {esAdmin && (
        <div className="flex items-center gap-2">
          <Users size={16} className="text-slate-400" />
          <span className="text-xs font-bold text-slate-500">Ver datos de:</span>
          <select className="input min-h-[40px] max-w-[220px] py-1 text-xs" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            <option value="">Todo el taller</option>
            {db.users.filter((u) => u.activo).map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
        </div>
      )}

      <EventBanner deudasTotal={deudas.reduce((a, d) => a + d.total, 0)} saldo={saldo} />

      <SeguimientoCompras />

      <section className="grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <SectionTitle title="Reporte de ganancia real" subtitle="Costo de producción vs. precio final" action={<Badge color="green"><TrendingUp size={12} /> En vivo</Badge>} />
          <div className="grid grid-cols-2 gap-4 border-b border-slate-100 pb-4 dark:border-slate-800 sm:grid-cols-4">
            <Stat label="Semana · ventas" value={formatMoney(sem.ventas)} tono="blue" />
            <Stat label="Semana · ganancia" value={formatMoney(sem.ganancia)} tono="green" />
            <Stat label="Mes · ganancia" value={formatMoney(mes.ganancia)} tono="green" />
            <Stat label="Margen mensual" value={`${formatNum(mes.porcentaje, 1)}%`} tono="amber" />
          </div>
          <div className="mt-3 space-y-2">
            {muebles.length === 0 && <EmptyState titulo="Aún no hay ventas registradas" texto="Registra una venta para ver la rentabilidad por mueble." />}
            {muebles.map((m) => (
              <div key={m.descripcion} className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold">{m.descripcion}</p>
                  <Badge color={m.ganancia >= 0 ? 'green' : 'red'}>{formatNum(m.porcentaje, 1)}%</Badge>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                  <p className="text-slate-500">Costo: <b className="tabular text-slate-800 dark:text-slate-200">{formatMoney(m.costo)}</b></p>
                  <p className="text-slate-500">Venta: <b className="tabular text-slate-800 dark:text-slate-200">{formatMoney(m.venta)}</b></p>
                  <p className="text-right font-extrabold text-emerald-600 dark:text-emerald-400">{m.ganancia >= 0 ? '+' : ''}{formatMoney(m.ganancia)}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <SectionTitle title="Accesos rápidos" />
          <div className="grid gap-2">
            <QuickAction icono={<Calculator size={19} />} texto="Calcular materiales y cortes" onClick={() => setPage('cotizador')} />
            <QuickAction icono={<PackagePlus size={19} />} texto="Nueva venta compartida" onClick={() => setPage('ventas')} />
            <QuickAction icono={<ShoppingCart size={19} />} texto="Pedido por voz" onClick={() => setPage('compras')} />
            <QuickAction icono={<CircleAlert size={19} />} texto="Reportar incidencia" onClick={() => setPage('compras')} />
          </div>
        </Card>
      </section>

      <Muro />
    </div>
  );
}

/** Tarjetas de seguimiento logístico con el estado real de cada pedido activo. */
function SeguimientoCompras() {
  const { db, usuario, setPage } = useApp();
  const activos = db.purchase_orders.filter((p) => p.estado !== 'finalizado' && p.viaje_estado !== 'finalizado');
  if (activos.length === 0) return null;

  return (
    <Card>
      <SectionTitle
        title="Seguimiento de compras"
        subtitle="Carga por tienda y etapa final del viaje de cada pedido"
        action={<Button size="sm" variant="secondary" onClick={() => setPage('compras')}>Abrir Compras</Button>}
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {activos.map((p) => {
          const estado = estadoPedido(p);
          const r = resumenPedido(p);
          return (
            <button
              key={p.id}
              onClick={() => setPage('compras')}
              className="rounded-xl border border-slate-200 p-3 text-left transition hover:border-wood-400 hover:bg-wood-50/40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <div className="flex items-center justify-between gap-2">
                <EstadoLogisticoVisual estado={estado} size={19} className="text-sky-600 dark:text-sky-400" />
                <Badge color={colorPedido(p)}>{etiquetaPedido(p)}</Badge>
              </div>
              <p className="mt-2 text-sm font-extrabold">{userName(db, p.solicitante_id)}</p>
              {!p.buyerId ? (
                <p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-sky-700 dark:text-sky-300">Sin comprador · puedes aceptarlo en Compras</p>
              ) : p.buyerId === usuario?.id ? (
                <p className="mt-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">En gestión por ti</p>
              ) : (
                <p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300"><Lock size={11} /> En gestión por {p.buyerName ?? userName(db, p.buyerId)} (Solo seguimiento)</p>
              )}
              <p className="mt-1 text-[11px] text-slate-500">
                Pendientes {r.pendientes} · En camino {r.enCamino} · Cargando {r.cargando} · Cargados {r.cargados}
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-500">Tiendas: {r.tiendas.join(', ')}</p>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

interface BannerSlide {
  id: string;
  eyebrow: string;
  titulo: string;
  descripcion: string;
  valor: string;
  valorLabel: string;
  icono: React.ReactNode;
  color: 'wood' | 'sky' | 'red' | 'amber' | 'emerald';
  badge: string;
  pagina?: Page;
  fecha?: string;
  autor?: string;
}

const GRADIENTES: Record<BannerSlide['color'], string> = {
  wood: 'from-wood-500 via-wood-700 to-slate-800',
  sky: 'from-sky-600 via-sky-700 to-indigo-800',
  red: 'from-red-600 via-rose-600 to-red-800',
  amber: 'from-amber-600 via-wood-600 to-wood-800',
  emerald: 'from-emerald-600 via-teal-600 to-emerald-800',
};

/** Banner de eventos y novedades: rota solo, se pausa al mantener presionado y admite swipe. */
function EventBanner({ deudasTotal, saldo }: { deudasTotal: number; saldo: number }) {
  const { db, usuario, setPage, abrirVoz } = useApp();
  const esAdmin = usuario?.rol === 'admin';

  const slides = useMemo<BannerSlide[]>(() => {
    const lista: BannerSlide[] = [];
    const pedidos = db.purchase_orders.filter((p) => p.estado !== 'finalizado' && p.viaje_estado !== 'finalizado');
    const estadosPedidos = pedidos.map(estadoPedido);
    const iconoTracking = estadosPedidos.includes('descargando')
      ? 'descargando'
      : estadosPedidos.includes('en_retorno')
        ? 'en_retorno'
        : estadosPedidos.includes('cargando')
          ? 'cargando'
          : 'en_camino';
    const tituloTracking = iconoTracking === 'en_retorno'
      ? 'Pedidos en retorno al taller'
      : iconoTracking === 'descargando'
        ? 'Descargando en el taller'
        : 'Pedidos en camino';
    const cargados = pedidos.reduce((a, p) => a + resumenPedido(p).cargados, 0);
    const pendientesMateriales = pedidos.reduce((a, p) => a + resumenPedido(p).pendientes, 0);
    const herramientas = db.tools_inventory.filter((t) => t.estado !== 'taller');
    const ultimo = db.workshop_feed[0];

    if (ultimo) {
      lista.push({
        id: 'muro', eyebrow: 'Novedades del muro', titulo: ultimo.titulo,
        descripcion: ultimo.mensaje.length > 120 ? `${ultimo.mensaje.slice(0, 117)}…` : ultimo.mensaje,
        valor: ultimo.tipo.toUpperCase(), valorLabel: 'Publicado por el equipo',
        icono: <MessageCircle size={20} />, color: 'wood', badge: 'Reciente',
        fecha: ultimo.created_at, autor: userName(db, ultimo.autor_id),
      });
    }
    if (pedidos.length > 0) {
      lista.push({
        id: 'pedidos', eyebrow: 'Evento de compras', titulo: tituloTracking,
        descripcion: `${pedidos.slice(0, 2).map((p) => `${p.items.length} ítems · ${p.buyerName ?? userName(db, p.buyerId ?? p.comprador_id)}`).join('  ·  ')} · ${cargados} cargados, ${pendientesMateriales} pendientes`,
        valor: String(pedidos.length), valorLabel: 'pedidos activos',
        icono: <EstadoLogisticoVisual estado={iconoTracking} size={20} />, color: 'sky', badge: 'Compras',
        pagina: 'compras', fecha: pedidos[0].fecha_programada_compra,
      });
    }
    if (herramientas.length > 0) {
      lista.push({
        id: 'herramientas', eyebrow: 'Evento del taller', titulo: 'Herramientas fuera del taller',
        descripcion: herramientas.slice(0, 3).map((t) => t.nombre).join(', '),
        valor: String(herramientas.length), valorLabel: 'en obra, prestadas o malogradas',
        icono: <Wrench size={20} />, color: 'amber', badge: 'Taller', pagina: 'taller',
      });
    }
    if (deudasTotal > 0) {
      lista.push({
        id: 'deudas', eyebrow: 'Cuentas por cobrar', titulo: 'Clientes con saldo pendiente',
        descripcion: 'Revisa quién debe y registra un abono desde Ventas.',
        valor: formatMoney(deudasTotal), valorLabel: 'total por cobrar',
        icono: <Wallet size={20} />, color: 'red', badge: 'Cobros', pagina: 'ventas',
      });
    }
    if (saldo > 0) {
      lista.push({
        id: 'liquidar', eyebrow: 'Liquidaciones', titulo: esAdmin ? 'Saldo por entregar a los dueños' : 'Tu saldo por liquidar',
        descripcion: 'Ventas compartidas pendientes de entregar a cada dueño.',
        valor: formatMoney(saldo), valorLabel: 'por liquidar',
        icono: <PackagePlus size={20} />, color: 'emerald', badge: 'Liquidar', pagina: 'ventas',
      });
    }
    if (lista.length === 0) {
      lista.push({
        id: 'todo-bien', eyebrow: 'Estado del taller', titulo: 'Todo en orden por aquí',
        descripcion: 'Sin pedidos urgentes ni avisos nuevos. Puedes dictar una novedad para el equipo.',
        valor: '100%', valorLabel: 'al día', icono: <Megaphone size={20} />, color: 'emerald', badge: 'Listo',
      });
    }
    return lista;
  }, [db, deudasTotal, saldo, esAdmin]);

  const [indice, setIndice] = useState(0);
  const [pausado, setPausado] = useState(false);
  const inicioX = useRef<number | null>(null);
  const reanudar = useRef<number | null>(null);

  useEffect(() => {
    if (pausado || slides.length < 2) return;
    const id = window.setInterval(() => setIndice((i) => (i + 1) % slides.length), 5000);
    return () => window.clearInterval(id);
  }, [pausado, slides.length]);

  useEffect(() => {
    setIndice((i) => Math.min(i, slides.length - 1));
  }, [slides.length]);

  useEffect(() => () => {
    if (reanudar.current !== null) window.clearTimeout(reanudar.current);
  }, []);

  function mover(direccion: number) {
    setIndice((i) => (i + direccion + slides.length) % slides.length);
  }

  function pausar(x: number) {
    inicioX.current = x;
    setPausado(true);
    if (reanudar.current !== null) window.clearTimeout(reanudar.current);
  }

  function soltar(x: number) {
    if (inicioX.current !== null) {
      const delta = x - inicioX.current;
      if (Math.abs(delta) > 45) mover(delta < 0 ? 1 : -1);
    }
    inicioX.current = null;
    reanudar.current = window.setTimeout(() => setPausado(false), 1200);
  }

  const slide = slides[indice] ?? slides[0];

  return (
    <section>
      <SectionTitle
        title="Banner de eventos y novedades"
        subtitle="Rotación automática cada 5 s · desliza para cambiar o mantén presionado para pausar"
        action={<Button size="sm" variant="secondary" onClick={abrirVoz}><Send size={14} /> Dictar aviso</Button>}
      />
      <div
        className={`relative touch-pan-y select-none overflow-hidden rounded-2xl bg-gradient-to-br p-5 pb-9 text-white shadow-card sm:p-6 sm:pb-10 ${GRADIENTES[slide.color]}`}
        onPointerDown={(e) => pausar(e.clientX)}
        onPointerUp={(e) => soltar(e.clientX)}
        onPointerCancel={() => soltar(inicioX.current ?? 0)}
        onPointerLeave={() => { if (inicioX.current !== null) soltar(inicioX.current); }}
        role="region"
        aria-label="Eventos y novedades del taller"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20"><Megaphone size={19} /></span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/70">{slide.eyebrow}</p>
              <p className="text-xs font-bold text-white/90">{slide.badge}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {pausado && <span className="chip bg-white/20 text-white"><PauseCircle size={13} /> En pausa</span>}
            <button onClick={() => mover(-1)} aria-label="Novedad anterior" className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 active:bg-white/25"><ChevronLeft size={20} /></button>
            <button onClick={() => mover(1)} aria-label="Novedad siguiente" className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 active:bg-white/25"><ChevronRight size={20} /></button>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">{slide.icono}</span>
          <div className="min-w-0">
            <h3 className="text-xl font-extrabold tracking-tight sm:text-2xl">{slide.titulo}</h3>
            <p className="mt-1 line-clamp-2 text-sm text-white/85">{slide.descripcion}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="tabular text-3xl font-extrabold sm:text-4xl">{slide.valor}</p>
            <p className="text-xs text-white/70">{slide.valorLabel}</p>
          </div>
          {slide.pagina ? (
            <button onClick={() => setPage(slide.pagina!)} className="flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-extrabold text-slate-800 active:scale-[.98] dark:text-slate-900">
              Ver detalle <ArrowRight size={16} />
            </button>
          ) : (
            <Badge color="wood" >{slide.badge}</Badge>
          )}
        </div>

        {slide.fecha && <div className="mt-3 text-white/70 [&_span]:text-white/70"><AuditStamp fecha={slide.fecha} autor={slide.autor} /></div>}

        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5">
          {slides.map((s, i) => (
            <button
              key={s.id}
              onClick={() => setIndice(i)}
              aria-label={`Ir a la novedad ${i + 1}: ${s.titulo}`}
              aria-current={i === indice}
              className={`h-2 rounded-full transition-all ${i === indice ? 'w-7 bg-white' : 'w-2 bg-white/50 hover:bg-white/80'}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function QuickAction({ icono, texto, onClick }: { icono: React.ReactNode; texto: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex min-h-[54px] items-center gap-3 rounded-xl border border-slate-200 px-3 text-left text-sm font-bold hover:border-wood-400 hover:bg-wood-50/50 dark:border-slate-700 dark:hover:bg-slate-800">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-wood-600 dark:bg-slate-800 dark:text-wood-400">{icono}</span>
      {texto}
    </button>
  );
}

function Muro() {
  const { db, usuario, update, notify, abrirVoz, mostrarToast } = useApp();
  const [titulo, setTitulo] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [comentando, setComentando] = useState<string | null>(null);
  const [comentario, setComentario] = useState('');

  function publicar() {
    if (!mensaje.trim()) {
      mostrarToast('Escribe el aviso', 'error');
      return;
    }
    const post: FeedPost = {
      id: uid('feed'), autor_id: usuario?.id ?? 'u_admin', tipo: 'general',
      titulo: titulo.trim() || 'Aviso del equipo', mensaje: mensaje.trim(), comentarios: [], created_at: nowISO(),
    };
    update((draft) => { draft.workshop_feed.unshift(post); });
    notify('Nuevo aviso en el muro', post.titulo, 'info');
    setTitulo(''); setMensaje('');
    mostrarToast('Aviso publicado');
  }

  return (
    <section>
      <SectionTitle title="Muro del taller" subtitle="Avisos, materiales y alertas con fecha y hora" action={<Button size="sm" variant="secondary" onClick={abrirVoz}><Send size={14} /> Dictar aviso</Button>} />
      <Card className="mb-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
          <Input label="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ej. Llegó el material" />
          <Textarea label="Mensaje" value={mensaje} onChange={(e) => setMensaje(e.target.value)} placeholder="Cuéntale al equipo…" className="min-h-[48px]" />
          <Button onClick={publicar}><Plus size={16} /> Publicar</Button>
        </div>
      </Card>
      <div className="space-y-3">
        {db.workshop_feed.map((p) => (
          <Card key={p.id}>
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white" style={{ background: db.users.find((u) => u.id === p.autor_id)?.etiqueta_color ?? '#64748b' }}>
                {db.users.find((u) => u.id === p.autor_id)?.nombre[0] ?? '?'}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-extrabold">{p.titulo}</p>
                  <Badge color={p.tipo === 'alerta' ? 'red' : p.tipo === 'material' ? 'wood' : p.tipo === 'logro' ? 'green' : 'slate'}>{p.tipo}</Badge>
                </div>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{p.mensaje}</p>
                {p.foto_url && <img src={p.foto_url} alt="Foto del aviso" className="mt-2 max-h-56 rounded-xl object-cover" />}
                <div className="mt-2 flex items-center gap-2 text-[11px]"><AuditStamp fecha={p.created_at} autor={userName(db, p.autor_id)} /></div>
                {p.comentarios.length > 0 && (
                  <div className="mt-2 space-y-1 border-l-2 border-wood-300 pl-2">
                    {p.comentarios.map((c) => (
                      <p key={c.id} className="text-xs"><b>{userName(db, c.autor_id)}:</b> {c.mensaje} <AuditStamp fecha={c.fecha_hora} /></p>
                    ))}
                  </div>
                )}
                <button onClick={() => setComentando(comentando === p.id ? null : p.id)} className="mt-2 flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-wood-600"><MessageCircle size={13} /> Comentar</button>
                {comentando === p.id && (
                  <div className="mt-2 flex gap-2">
                    <Input value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Tu comentario" className="min-h-[42px]" />
                    <Button size="sm" onClick={() => {
                      if (!comentario.trim()) return;
                      update((draft) => {
                        const post = draft.workshop_feed.find((x) => x.id === p.id);
                        post?.comentarios.push({ id: uid('com'), autor_id: usuario?.id ?? 'u_admin', mensaje: comentario.trim(), fecha_hora: nowISO() });
                      });
                      setComentario(''); setComentando(null);
                    }}>Enviar</Button>
                  </div>
                )}
              </div>
            </div>
          </Card>
        ))}
        {db.workshop_feed.length === 0 && <Card><EmptyState titulo="El muro está vacío" texto="Publica el primer aviso del taller." /></Card>}
      </div>
    </section>
  );
}
