import { useEffect, useState, type ReactNode } from 'react';
import {
  Bell, Calculator, CheckCircle2, ChevronDown, CircleAlert, Cloud, CloudOff, Home, LogOut, Mic,
  Moon, PackagePlus, RefreshCw, RotateCcw, Settings, ShoppingCart, Sun, Users, Wrench, X,
} from 'lucide-react';
import { useApp, type Page } from '../store/AppContext';
import { Badge, Button } from './UI';
import { fmtAudit } from '../lib/dates';
import { VoiceSheet } from './VoiceSheet';

const NAV: Array<{ id: Page; label: string; icon: typeof Home }> = [
  { id: 'inicio', label: 'Inicio', icon: Home },
  { id: 'cotizador', label: 'Cotizar', icon: Calculator },
  { id: 'compras', label: 'Compras', icon: ShoppingCart },
  { id: 'taller', label: 'Taller', icon: Wrench },
  { id: 'ventas', label: 'Ventas', icon: PackagePlus },
];

export function Layout({ children }: { children: ReactNode }) {
  const { page, setPage, theme, toggleTheme, usuario, db, logout, abrirVoz, toast, marcarNotificacionesLeidas, reiniciarDatos, mostrarToast, nubeActiva, sincronizado, ultimaSincronizacion } = useApp();
  const [panel, setPanel] = useState<'notif' | 'user' | null>(null);

  const etiquetaSync = !nubeActiva ? 'Solo este dispositivo'
    : sincronizado === 'ok' ? `Sincronizado${ultimaSincronizacion ? ` · ${fmtAudit(ultimaSincronizacion)}` : ''}`
      : sincronizado === 'sincronizando' ? 'Sincronizando…'
        : sincronizado === 'error' ? 'Error de sincronización' : 'Sin conexión · datos guardados';
  const IconoSync = !nubeActiva || sincronizado === 'offline' ? CloudOff : sincronizado === 'sincronizando' ? RefreshCw : Cloud;

  const notifs = db.notifications.filter((n) => !usuario || usuario.rol === 'admin' || !n.usuario_id || n.usuario_id === usuario.id);
  const sinLeer = notifs.filter((n) => !n.leida).length;

  useEffect(() => {
    setPanel(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [page]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-2.5 sm:px-5">
          <button onClick={() => setPage('inicio')} className="flex min-h-[44px] items-center gap-2.5 rounded-xl pr-2 text-left">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-wood-600 text-white shadow-sm dark:bg-wood-500 dark:text-slate-950">
              <Wrench size={21} />
            </span>
            <span className="hidden sm:block">
              <span className="block text-sm font-extrabold leading-tight tracking-tight">Taller LP</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Gestión integral</span>
            </span>
          </button>

          <div className="ml-auto flex items-center gap-1">
            <span
              title={etiquetaSync}
              className="mr-1 hidden items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-300 sm:flex"
            >
              <IconoSync size={13} className={sincronizado === 'sincronizando' ? 'animate-spin' : ''} />
              <span className="max-w-[180px] truncate">{etiquetaSync}</span>
            </span>
            <button
              onClick={() => setPage('cotizador')}
              aria-label="Convertidor de medidas"
              className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Calculator size={20} />
            </button>
            <div className="relative">
              <button
                aria-label="Notificaciones"
                onClick={() => setPanel(panel === 'notif' ? null : 'notif')}
                className="relative flex h-12 w-12 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Bell size={20} />
                {sinLeer > 0 && <span className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{sinLeer}</span>}
              </button>
              {panel === 'notif' && (
                <div className="absolute right-0 top-14 z-40 w-[min(90vw,380px)] rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="font-extrabold">Notificaciones</p>
                    <button onClick={marcarNotificacionesLeidas} className="text-xs font-bold text-wood-600 dark:text-wood-400">Marcar leídas</button>
                  </div>
                  <div className="max-h-80 space-y-2 overflow-y-auto">
                    {notifs.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Sin notificaciones</p>}
                    {notifs.slice(0, 20).map((n) => (
                      <button key={n.id} onClick={() => setPanel(null)} className={`w-full rounded-xl border p-2.5 text-left text-xs ${n.leida ? 'border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900' : 'border-wood-200 bg-wood-50 dark:border-wood-800 dark:bg-wood-900/20'}`}>
                        <span className="flex items-center gap-1.5 font-bold"><CircleAlert size={13} /> {n.titulo}</span>
                        <span className="mt-1 block text-slate-600 dark:text-slate-300">{n.mensaje}</span>
                        <span className="mt-1 block text-[10px] text-slate-400">{fmtAudit(n.created_at)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Activar tema claro' : 'Activar tema oscuro'}
              title={theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}
              className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-amber-400 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <div className="relative">
              <button
                onClick={() => setPanel(panel === 'user' ? null : 'user')}
                className="flex h-12 items-center gap-1.5 rounded-xl pl-1 pr-2 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-extrabold text-white" style={{ background: usuario?.etiqueta_color ?? '#64748b' }}>
                  {usuario?.nombre.slice(0, 1) ?? '?'}
                </span>
                <ChevronDown size={15} className="text-slate-400" />
              </button>
              {panel === 'user' && (
                <div className="absolute right-0 top-14 z-40 w-64 rounded-2xl border border-slate-200 bg-white p-3 text-sm shadow-2xl dark:border-slate-700 dark:bg-slate-900">
                  <p className="font-extrabold">{usuario?.nombre}</p>
                  <div className="mt-1"><Badge color={usuario?.rol === 'admin' ? 'wood' : 'blue'}>{usuario?.rol === 'admin' ? 'Administrador' : 'Operario'}</Badge></div>
                  <div className="mt-3 space-y-1">
                    {usuario?.rol === 'admin' && (
                      <button onClick={() => { setPage('admin'); setPanel(null); }} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"><Settings size={16} /> Administración</button>
                    )}
                    <button onClick={() => { setPage('catalogo'); setPanel(null); }} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"><Users size={16} /> Catálogo y recetas</button>
                    <button
                      onClick={async () => {
                        if (window.confirm('¿Restaurar todos los datos de prueba? Se perderán los cambios actuales.')) {
                          await reiniciarDatos();
                          setPanel(null);
                        }
                      }}
                      className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                    ><RotateCcw size={16} /> Restaurar datos de prueba</button>
                    <button onClick={() => { logout(); setPanel(null); }} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"><LogOut size={16} /> Cerrar sesión</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-3 pb-32 pt-4 sm:px-5">{children}</main>

      {toast && (
        <div className={`fixed bottom-24 left-1/2 z-50 flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-xl ${toast.tipo === 'error' ? 'bg-red-600' : toast.tipo === 'info' ? 'bg-sky-700' : 'bg-emerald-600'}`}>
          {toast.tipo === 'ok' && <CheckCircle2 size={17} />}
          {toast.tipo === 'error' && <CircleAlert size={17} />}
          {toast.mensaje}
          <button onClick={() => mostrarToast('')} className="sr-only">Cerrar</button>
        </div>
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto grid max-w-6xl grid-cols-6 items-end px-1 pt-1.5 pb-1">
          {NAV.slice(0, 3).map((item) => <NavButton key={item.id} item={item} activa={page === item.id} onClick={() => setPage(item.id)} />)}
          <div className="flex justify-center">
            <button onClick={abrirVoz} aria-label="Asistente por voz" className="mic-pulso -mt-7 flex h-16 w-16 items-center justify-center rounded-full bg-wood-600 text-white shadow-lg ring-4 ring-white dark:bg-wood-500 dark:text-slate-950 dark:ring-slate-900">
              <Mic size={25} />
            </button>
          </div>
          {NAV.slice(3).map((item) => <NavButton key={item.id} item={item} activa={page === item.id} onClick={() => setPage(item.id)} />)}
        </div>
      </nav>

      <VoiceSheet />
    </div>
  );
}

function NavButton({ item, activa, onClick }: { item: (typeof NAV)[number]; activa: boolean; onClick: () => void }) {
  const Icon = item.icon;
  return (
    <button onClick={onClick} className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold ${activa ? 'text-wood-600 dark:text-wood-400' : 'text-slate-500 dark:text-slate-400'}`}>
      <Icon size={21} strokeWidth={activa ? 2.5 : 1.9} />
      {item.label}
    </button>
  );
}

export function AdminShortcut() {
  const { setPage, usuario } = useApp();
  if (usuario?.rol !== 'admin') return null;
  return <Button variant="secondary" onClick={() => setPage('admin')}><Settings size={16} /> Administración</Button>;
}

export function CloseIcon({ onClick }: { onClick: () => void }) {
  return <button onClick={onClick} aria-label="Cerrar"><X size={18} /></button>;
}
