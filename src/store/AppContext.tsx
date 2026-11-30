import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AppNotification, Database, Theme, User } from '../types';
import { nowISO } from '../lib/dates';
import { seedDatabase } from '../lib/seed';
import { createStorageAdapter, type StorageAdapter } from '../lib/storage/adapter';
import { uid } from '../lib/id';

export type Page = 'inicio' | 'cotizador' | 'compras' | 'taller' | 'ventas' | 'catalogo' | 'admin';

interface Toast {
  id: string;
  mensaje: string;
  tipo: 'ok' | 'error' | 'info';
}

interface AppContextValue {
  db: Database;
  usuario: User | null;
  page: Page;
  theme: Theme;
  cargando: boolean;
  adapter: StorageAdapter;
  toast: Toast | null;
  vozAbierta: boolean;
  setPage: (p: Page) => void;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  recordarSesion: boolean;
  buscarUsuario: (identificador: string) => User | null;
  verificarCredenciales: (identificador: string, password: string) => boolean;
  login: (identificador: string, password: string, recordar?: boolean) => boolean;
  cambiarPassword: (userId: string, nuevaPassword: string) => boolean;
  logout: () => void;
  update: (mutator: (draft: Database) => void) => void;
  notify: (titulo: string, mensaje: string, tipo?: AppNotification['tipo'], usuario_id?: string) => void;
  marcarNotificacionesLeidas: () => void;
  mostrarToast: (mensaje: string, tipo?: Toast['tipo']) => void;
  abrirVoz: () => void;
  cerrarVoz: () => void;
  reiniciarDatos: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const USER_KEY = 'taller-carpinteria-usuario';
const USER_SESSION_KEY = 'taller-carpinteria-sesion';
const RECORDAR_KEY = 'taller-carpinteria-recordar';
const THEME_KEY = 'taller-carpinteria-tema';

function normalizarTexto(texto: string): string {
  return texto.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function buscarEn(db: Database, identificador: string): User | null {
  const id = normalizarTexto(identificador);
  if (!id) return null;
  return db.users.find((u) => {
    if (!u.activo) return false;
    const nombre = normalizarTexto(u.nombre);
    return u.id.toLowerCase() === id
      || normalizarTexto(u.email) === id
      || nombre === id
      || (id.length >= 3 && nombre.startsWith(id));
  }) ?? null;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const adapter = useMemo(() => createStorageAdapter(), []);
  const [db, setDb] = useState<Database>(() => seedDatabase());
  const dbRef = useRef(db);
  const [usuario, setUsuario] = useState<User | null>(null);
  const [page, setPage] = useState<Page>('inicio');
  const [theme, setThemeState] = useState<Theme>(() => {
    const guardado = localStorage.getItem(THEME_KEY) as Theme | null;
    if (guardado === 'light' || guardado === 'dark') return guardado;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const [cargando, setCargando] = useState(true);
  const [recordarSesion, setRecordarSesion] = useState(() => localStorage.getItem(RECORDAR_KEY) !== '0');
  const [toast, setToast] = useState<Toast | null>(null);
  const [vozAbierta, setVozAbierta] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    let activo = true;
    (async () => {
      const datos = await adapter.load();
      if (!activo) return;
      const final = datos ?? seedDatabase();
      if (!datos) await adapter.save(final);
      dbRef.current = final;
      setDb(final);
      const userId = localStorage.getItem(USER_KEY) ?? sessionStorage.getItem(USER_SESSION_KEY);
      const user = userId ? final.users.find((u) => u.id === userId && u.activo) ?? null : null;
      if (user) {
        setUsuario(user);
        if (!localStorage.getItem(THEME_KEY)) setThemeState(user.tema_preferido);
      }
      setCargando(false);
    })();
    return () => {
      activo = false;
    };
  }, [adapter]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const mostrarToast = useCallback((mensaje: string, tipo: Toast['tipo'] = 'ok') => {
    setToast({ id: uid('toast'), mensaje, tipo });
  }, []);

  const update = useCallback(
    (mutator: (draft: Database) => void) => {
      const next: Database = JSON.parse(JSON.stringify(dbRef.current)) as Database;
      mutator(next);
      next.updated_at = nowISO();
      dbRef.current = next;
      setDb(next);
      void adapter.save(next);
    },
    [adapter],
  );

  const notify = useCallback(
    (titulo: string, mensaje: string, tipo: AppNotification['tipo'] = 'info', usuario_id?: string) => {
      update((draft) => {
        draft.notifications.unshift({
          id: uid('not'),
          usuario_id,
          titulo,
          mensaje,
          tipo,
          leida: false,
          created_at: nowISO(),
        });
      });
    },
    [update],
  );

  const setTheme = useCallback((t: Theme) => setThemeState(t), []);
  const toggleTheme = useCallback(() => setThemeState((t) => (t === 'dark' ? 'light' : 'dark')), []);

  const buscarUsuario = useCallback((identificador: string) => buscarEn(dbRef.current, identificador), []);

  const verificarCredenciales = useCallback((identificador: string, password: string) => {
    const user = buscarEn(dbRef.current, identificador);
    return !!user && user.pin === password;
  }, []);

  const login = useCallback((identificador: string, password: string, recordar = true) => {
    const user = buscarEn(dbRef.current, identificador);
    if (!user || user.pin !== password) return false;
    setUsuario(user);
    setRecordarSesion(recordar);
    localStorage.setItem(RECORDAR_KEY, recordar ? '1' : '0');
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(USER_SESSION_KEY);
    if (recordar) localStorage.setItem(USER_KEY, user.id);
    else sessionStorage.setItem(USER_SESSION_KEY, user.id);
    setPage('inicio');
    return true;
  }, []);

  const cambiarPassword = useCallback((userId: string, nuevaPassword: string) => {
    const nueva = nuevaPassword.trim();
    if (!nueva) return false;
    let cambiado = false;
    update((draft) => {
      const user = draft.users.find((u) => u.id === userId);
      if (user) {
        user.pin = nueva;
        cambiado = true;
      }
    });
    return cambiado;
  }, [update]);

  const logout = useCallback(() => {
    setUsuario(null);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(USER_SESSION_KEY);
  }, []);

  const marcarNotificacionesLeidas = useCallback(() => {
    update((draft) => {
      draft.notifications.forEach((n) => {
        if (!usuario || usuario.rol === 'admin' || !n.usuario_id || n.usuario_id === usuario.id) n.leida = true;
      });
    });
  }, [update, usuario]);

  const reiniciarDatos = useCallback(async () => {
    const fresco = seedDatabase();
    await adapter.reset();
    await adapter.save(fresco);
    dbRef.current = fresco;
    setDb(fresco);
    setUsuario(null);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(USER_SESSION_KEY);
    localStorage.removeItem('taller-carpinteria-recuperacion');
    mostrarToast('Datos de prueba restaurados');
  }, [adapter, mostrarToast]);

  const value: AppContextValue = {
    db,
    usuario,
    page,
    theme,
    cargando,
    adapter,
    toast,
    vozAbierta,
    setPage,
    setTheme,
    toggleTheme,
    recordarSesion,
    buscarUsuario,
    verificarCredenciales,
    login,
    cambiarPassword,
    logout,
    update,
    notify,
    marcarNotificacionesLeidas,
    mostrarToast,
    abrirVoz: () => setVozAbierta(true),
    cerrarVoz: () => setVozAbierta(false),
    reiniciarDatos,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
