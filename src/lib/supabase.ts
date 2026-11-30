import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Cliente nulo cuando faltan variables: la PWA sigue funcionando offline. */
export const supabase = url && anonKey
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'taller-lp-auth',
      },
      realtime: { params: { eventsPerSecond: 10 } },
    })
  : null;

export const nubeDisponible = !!supabase;

export function hayConexion(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

export function sesionActiva(): boolean {
  return !!supabase;
}
