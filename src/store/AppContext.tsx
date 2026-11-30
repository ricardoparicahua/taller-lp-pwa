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
import { hayConexion, nubeDisponible, supabase } from '../lib/supabase';
import {
  aplicarPerfiles,
  cambiarClaveRemota,
  cerrarSesionRemota,
  descargarEstado,
  establecerUsuarioActual,
  iniciarSesionRemota,
  obtenerPerfiles,
  perfilActual,
  programarSincronizacion,
  recuperarClaveRemota,
  registrarCuentaRemota,
  sincronizarAhora,
  subirEstado,
  suscribirCambios,
} from '../lib/sync';

export type Page = 'inicio' | 'cotizador' | 'compras' | 'taller' | 'ventas' | 'catalogo' | 'admin';

interface Toast {
  id: string;
  mensaje: string;
  tipo: 'ok' | 'error' | 'info';
}

type EstadoSync = 'offline' | 'sincronizando' | 'ok' | 'error';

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
  nubeDisponible: boolean;
  nubeActiva: boolean;
  sincronizado: EstadoSync;
  ultimaSincronizacion: string | null;
  iniciarSesion: (identificador: string, password: string, recordar?: boolean) => Promise<boolean>;
  registrarCuenta: (nombre: string, email: string, password: string, recordar?: boolean) => Promise<{ ok: boolean; error?: string; confirmaCorreo?: boolean }>;
  recuperarClave: (email: string) => Promise<{ ok: boolean; error?: string }>;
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
  const [nubeActiva, setNubeActiva] = useState(false);
  const nubeActivaRef = useRef(false);
  const [sincronizado, setSincronizado] = useState<EstadoSync>('offline');
  const [ultimaSincronizacion, setUltimaSincronizacion] = useState<string | null>(null);
  const aplicandoRemotoRef = useRef(false);
  const inicializandoRef = useRef(true);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  function guardarSesionLocal(user: User, recordar: boolean) {
    setRecordarSesion(recordar);
    localStorage.setItem(RECORDAR_KEY, recordar ? '1' : '0');
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(USER_SESSION_KEY);
    if (recordar) localStorage.setItem(USER_KEY, user.id);
    else sessionStorage.setItem(USER_SESSION_KEY, user.id);
  }

  function aplicarRemoto(remoto: Database) {
    aplicandoRemotoRef.current = true;
    const fusion: Database = { ...remoto, users: dbRef.current.users };
    dbRef.current = fusion;
    setDb(fusion);
    void adapter.save(fusion);
    setUltimaSincronizacion(nowISO());
    setSincronizado('ok');
    window.setTimeout(() => { aplicandoRemotoRef.current = false; }, 0);
  }

  async function activarSesionRemota(recordar: boolean) {
    setNubeActiva(true);
    nubeActivaRef.current = true;
    setSincronizado('sincronizando');
    const perfiles = await obtenerPerfiles();
    if (perfiles.length > 0) {
      await aplicarPerfiles(perfiles, dbRef, setDb, adapter);
    }
    const perfil = await perfilActual();
    establecerUsuarioActual(perfil?.id ?? null);
    if (perfil) {
      guardarSesionLocal(perfil, recordar);
      setUsuario(perfil);
      setPage('inicio');
      if (!localStorage.getItem(THEME_KEY)) setThemeState(perfil.tema_preferido);
    }
    const remoto = await descargarEstado();
    if (remoto && remoto.updated_at > dbRef.current.updated_at) aplicarRemoto(remoto);
    else await subirEstado(dbRef.current);
    setSincronizado(nubeDisponible && hayConexion() ? 'ok' : 'offline');
    return perfil;
  }

  useEffect(() => {
    let activo = true;
    (async () => {
      const datos = await adapter.load();
      if (!activo) return;
      const final = datos ?? seedDatabase();
      if (!datos) await adapter.save(final);
      dbRef.current = final;
      setDb(final);

      let user: User | null = null;
      if (supabase) {
        try {
          const { data } = await supabase.auth.getSession();
          if (data.session) {
            const perfiles = await obtenerPerfiles();
            if (perfiles.length > 0) await aplicarPerfiles(perfiles, dbRef, setDb, adapter);
            user = (await perfilActual())
              ?? perfiles.find((p) => p.id === data.session?.user.id)
              ?? null;
            setNubeActiva(true);
            nubeActivaRef.current = true;
            establecerUsuarioActual(user?.id ?? null);
            const remoto = await descargarEstado();
            if (remoto && remoto.updated_at > dbRef.current.updated_at) {
              aplicarRemoto(remoto);
            } else {
              await subirEstado(dbRef.current);
              setSincronizado('ok');
            }
          }
        } catch (error) {
          console.warn('Supabase no disponible; se continúa en modo local', error);
          setSincronizado('offline');
        }
      }

      if (!user) {
        const userId = localStorage.getItem(USER_KEY) ?? sessionStorage.getItem(USER_SESSION_KEY);
        user = userId ? dbRef.current.users.find((u) => u.id === userId && u.activo) ?? null : null;
      }
      if (user) {
        setUsuario(user);
        if (!localStorage.getItem(THEME_KEY)) setThemeState(user.tema_preferido);
      }
      inicializandoRef.current = false;
      setCargando(false);
    })();
    return () => { activo = false; };
  }, [adapter]);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((evento, session) => {
      if (inicializandoRef.current) return;
      if (!session) {
        setUsuario(null);
        setNubeActiva(false);
        nubeActivaRef.current = false;
        establecerUsuarioActual(null);
        setSincronizado('offline');
        return;
      }
      if (evento === 'SIGNED_IN' || evento === 'USER_UPDATED') {
        void activarSesionRemota(recordarSesion);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [adapter, recordarSesion]);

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
      if (nubeActivaRef.current) {
        setSincronizado('sincronizando');
        programarSincronizacion(next);
      }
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
    return !!user && (user.pin === password || (!user.pin && !!supabase));
  }, []);

  const login = useCallback((identificador: string, password: string, recordar = true) => {
    const user = buscarEn(dbRef.current, identificador);
    if (!user || user.pin !== password) return false;
    setUsuario(user);
    guardarSesionLocal(user, recordar);
    setPage('inicio');
    return true;
  }, []);

  const iniciarSesion = useCallback(async (identificador: string, password: string, recordar = recordarSesion) => {
    if (supabase && hayConexion()) {
      const encontrado = buscarEn(dbRef.current, identificador);
      const email = identificador.includes('@') ? identificador : encontrado?.email;
      if (email) {
        const resultado = await iniciarSesionRemota(email, password);
        if (resultado.ok) {
          await activarSesionRemota(recordar);
          return true;
        }
      }
    }
    return login(identificador, password, recordar);
  }, [login, recordarSesion]);

  const registrarCuenta = useCallback(async (nombre: string, email: string, password: string, recordar = true) => {
    const resultado = await registrarCuentaRemota(nombre, email, password);
    if (!resultado.ok) return { ok: false, error: resultado.error };
    if (resultado.confirmaCorreo) return { ok: true, confirmaCorreo: true };
    await activarSesionRemota(recordar);
    return { ok: true };
  }, []);

  const recuperarClave = useCallback(async (email: string) => recuperarClaveRemota(email), []);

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
    if (cambiado && nubeActivaRef.current && /^[0-9a-f-]{36}$/i.test(userId)) {
      void cambiarClaveRemota(nueva);
    }
    return cambiado;
  }, [update]);

  const logout = useCallback(() => {
    setUsuario(null);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(USER_SESSION_KEY);
    establecerUsuarioActual(null);
    nubeActivaRef.current = false;
    setNubeActiva(false);
    void cerrarSesionRemota();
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
    if (nubeActivaRef.current) await subirEstado(fresco);
    mostrarToast('Datos de prueba restaurados');
  }, [adapter, mostrarToast]);

  useEffect(() => {
    if (!nubeActiva) return;
    establecerUsuarioActual(usuario?.id ?? null);
    const desconectar = suscribirCambios((remoto) => {
      if (!remoto.updated_at || remoto.updated_at < dbRef.current.updated_at) return;
      if (remoto.updated_at === dbRef.current.updated_at) return;
      aplicarRemoto(remoto);
    });
    return desconectar;
  }, [nubeActiva, usuario?.id]);

  useEffect(() => {
    const alConectar = async () => {
      if (!nubeActivaRef.current) return;
      setSincronizado('sincronizando');
      try {
        const remoto = await sincronizarAhora(dbRef.current);
        if (remoto) aplicarRemoto(remoto);
        else setSincronizado('ok');
      } catch (error) {
        console.warn('Error al sincronizar', error);
        setSincronizado('error');
      }
    };
    const alDesconectar = () => setSincronizado('offline');
    window.addEventListener('online', alConectar);
    window.addEventListener('offline', alDesconectar);
    return () => {
      window.removeEventListener('online', alConectar);
      window.removeEventListener('offline', alDesconectar);
    };
  }, []);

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
    nubeDisponible,
    nubeActiva,
    sincronizado,
    ultimaSincronizacion,
    iniciarSesion,
    registrarCuenta,
    recuperarClave,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
