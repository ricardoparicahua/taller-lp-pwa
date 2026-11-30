import { openDB, type IDBPDatabase } from 'idb';
import type { Database } from '../../types';

export interface StorageAdapter {
  readonly kind: string;
  readonly descripcion: string;
  load(): Promise<Database | null>;
  save(db: Database): Promise<void>;
  reset(): Promise<void>;
}

const DB_NAME = 'taller-carpinteria-db';
const STORE = 'estado';
const KEY = 'principal';
const FALLBACK_KEY = 'taller-carpinteria-estado';

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      },
    });
  }
  return dbPromise;
}

/** Adaptador offline-first: IndexedDB como fuente principal y localStorage como espejo de emergencia. */
export class LocalStorageAdapter implements StorageAdapter {
  readonly kind = 'local';
  readonly descripcion = 'IndexedDB + localStorage (offline-first)';

  async load(): Promise<Database | null> {
    try {
      const db = await getDb();
      const value = await db.get(STORE, KEY);
      if (value) return value as Database;
    } catch {
      // Si IndexedDB no está disponible, se usa el espejo.
    }
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      return raw ? (JSON.parse(raw) as Database) : null;
    } catch {
      return null;
    }
  }

  async save(db: Database): Promise<void> {
    try {
      const storage = await getDb();
      await storage.put(STORE, db, KEY);
    } catch {
      // El espejo garantiza persistencia incluso en modo privado restrictivo.
    }
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(db));
    } catch {
      // Cuota excedida: IndexedDB conserva la copia principal.
    }
  }

  async reset(): Promise<void> {
    try {
      const storage = await getDb();
      await storage.clear(STORE);
    } catch {
      // ignorar
    }
    localStorage.removeItem(FALLBACK_KEY);
  }
}

/** Base para conectar Supabase/Firebase sin cambiar la lógica de la aplicación. */
abstract class RemoteRestAdapter implements StorageAdapter {
  abstract readonly kind: string;
  abstract readonly descripcion: string;
  protected local = new LocalStorageAdapter();

  async load(): Promise<Database | null> {
    const local = await this.local.load();
    try {
      const remoto = await this.fetchRemote();
      if (remoto && (!local || remoto.updated_at >= local.updated_at)) {
        await this.local.save(remoto);
        return remoto;
      }
    } catch {
      // Sin conexión: se opera con la copia local y se sincroniza al reconectar.
    }
    return local;
  }

  async save(db: Database): Promise<void> {
    await this.local.save(db);
    try {
      await this.pushRemote(db);
    } catch {
      // La cola efectiva es la copia local; pushRemote se reintenta en el próximo guardado.
    }
  }

  async reset(): Promise<void> {
    await this.local.reset();
  }

  protected abstract fetchRemote(): Promise<Database | null>;
  protected abstract pushRemote(db: Database): Promise<void>;
}

/** Supabase: tabla app_state (id text primary key, data jsonb, updated_at timestamptz). */
export class SupabaseAdapter extends RemoteRestAdapter {
  readonly kind = 'supabase';
  readonly descripcion = 'Supabase REST (sincronización + caché local)';

  constructor(private url: string, private key: string) {
    super();
  }

  private headers(): Record<string, string> {
    return {
      apikey: this.key,
      Authorization: `Bearer ${this.key}`,
      'Content-Type': 'application/json',
    };
  }

  protected async fetchRemote(): Promise<Database | null> {
    const res = await fetch(`${this.url}/rest/v1/app_state?id=eq.main&select=data`, {
      headers: this.headers(),
    });
    if (!res.ok) throw new Error(`Supabase load ${res.status}`);
    const rows = (await res.json()) as Array<{ data: Database }>;
    return rows[0]?.data ?? null;
  }

  protected async pushRemote(db: Database): Promise<void> {
    const res = await fetch(`${this.url}/rest/v1/app_state?on_conflict=id`, {
      method: 'POST',
      headers: { ...this.headers(), Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({ id: 'main', data: db, updated_at: db.updated_at }),
    });
    if (!res.ok) throw new Error(`Supabase save ${res.status}`);
  }
}

/** Firebase Firestore REST: documento app_state/main con campo data (string JSON). */
export class FirebaseAdapter extends RemoteRestAdapter {
  readonly kind = 'firebase';
  readonly descripcion = 'Firebase Firestore REST (sincronización + caché local)';

  constructor(private projectId: string, private apiKey: string) {
    super();
  }

  private get url(): string {
    return `https://firestore.googleapis.com/v1/projects/${this.projectId}/databases/(default)/documents/app_state/main?key=${this.apiKey}`;
  }

  protected async fetchRemote(): Promise<Database | null> {
    const res = await fetch(this.url);
    if (!res.ok) throw new Error(`Firebase load ${res.status}`);
    const doc = (await res.json()) as { fields?: { data?: { stringValue?: string } } };
    const raw = doc.fields?.data?.stringValue;
    return raw ? (JSON.parse(raw) as Database) : null;
  }

  protected async pushRemote(db: Database): Promise<void> {
    const res = await fetch(this.url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { data: { stringValue: JSON.stringify(db) } } }),
    });
    if (!res.ok) throw new Error(`Firebase save ${res.status}`);
  }
}

export function createStorageAdapter(): StorageAdapter {
  const provider = (import.meta.env.VITE_STORAGE_PROVIDER ?? 'local').toLowerCase();
  if (provider === 'supabase' && import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY) {
    return new SupabaseAdapter(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
  }
  if (provider === 'firebase' && import.meta.env.VITE_FIREBASE_PROJECT_ID && import.meta.env.VITE_FIREBASE_API_KEY) {
    return new FirebaseAdapter(import.meta.env.VITE_FIREBASE_PROJECT_ID, import.meta.env.VITE_FIREBASE_API_KEY);
  }
  return new LocalStorageAdapter();
}
