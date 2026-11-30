-- =====================================================================
-- Taller LP · Configuración de Supabase (ejecutar en SQL Editor)
-- Crea cuentas reales, datos normalizados, RLS, Realtime y Storage.
-- La app depende de una tabla de snapshot (sync_state) para sincronizar
-- TODO el estado offline-first (cotizaciones, caja, herramientas, etc.)
-- entre celular, tablet y PC. Las tablas normalizadas sirven además como
-- espejo consultable y para aplicar permisos por comprador.
--
-- ORDEN IMPORTANTE (corrige error 42P01):
-- 1) Tablas  2) Funciones y trigger  3) RLS  4) Realtime  5) Storage.
-- El script es idempotente: puede ejecutarse completo las veces que haga falta.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. TABLAS (se crean primero; aún no hay funciones ni políticas que las consulten)
-- ---------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null default '',
  email text not null unique,
  rol text not null default 'operario' check (rol in ('admin', 'operario')),
  etiqueta_color text not null default '#0ea5e9',
  tema_preferido text not null default 'light' check (tema_preferido in ('light', 'dark')),
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.materials (
  id text primary key,
  owner_user_id uuid references public.profiles(id) on delete set null,
  nombre text not null,
  categoria text not null default '',
  unidad text not null default 'unidad',
  costo_base numeric(14, 2) not null default 0,
  precio_lista numeric(14, 2) not null default 0,
  precio_minimo_piso numeric(14, 2) not null default 0,
  madera_forma text check (madera_forma in ('tabla', 'cuarton')),
  madera_espesor_mm numeric(10, 2),
  madera_ancho_mm numeric(10, 2),
  madera_largo_mm numeric(10, 2),
  precio_modalidad text check (precio_modalidad in ('unidad', 'pie_tablar')),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id text primary key,
  owner_user_id uuid references public.profiles(id) on delete set null,
  nombre_modelo text not null,
  materiales_base jsonb not null default '[]'::jsonb,
  precio_sugerido numeric(14, 2) not null default 0,
  imagen_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.quotes (
  id text primary key,
  owner_user_id uuid references public.profiles(id) on delete set null,
  user_tag_id text not null default '',
  cliente_nombre text,
  tipo text not null default 'rapida',
  cantidad_unidades integer not null default 0,
  piezas jsonb not null default '[]'::jsonb,
  costos jsonb not null default '{}'::jsonb,
  precio_sugerido numeric(14, 2) not null default 0,
  created_at timestamptz not null default now(),
  notas text
);

create table if not exists public.purchase_orders (
  id text primary key,
  solicitante_id uuid references public.profiles(id) on delete set null,
  comprador_id uuid references public.profiles(id) on delete set null,
  requester_id uuid references public.profiles(id) on delete set null,
  buyer_id uuid references public.profiles(id) on delete set null,
  buyer_name text,
  accepted_at timestamptz,
  fecha_programada_compra timestamptz not null default now(),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'en_camino', 'parcial', 'finalizado')),
  viaje_estado text not null default 'comprando' check (viaje_estado in ('comprando', 'en_retorno', 'descargando', 'finalizado')),
  notas text,
  origen_voz_texto text,
  retorno_manual boolean not null default false,
  retorno_iniciado_at timestamptz,
  descarga_iniciada_at timestamptz,
  finalizado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchase_order_items (
  id text primary key,
  order_id text not null references public.purchase_orders(id) on delete cascade,
  nombre text not null,
  cantidad numeric(14, 2) not null default 0,
  cantidad_comprada numeric(14, 2) not null default 0,
  unidad text not null default 'unidad',
  costo_unitario numeric(14, 2) not null default 0,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'comprado')),
  solicitado_por uuid references public.profiles(id) on delete set null,
  instrucciones text,
  tienda text,
  seguimiento text not null default 'pendiente' check (seguimiento in ('pendiente', 'en_camino', 'cargando', 'cargado', 'descargado')),
  boleta_url text,
  cargado_en timestamptz,
  entregado boolean not null default false,
  entregado_en timestamptz,
  receipt_confirmed boolean not null default false,
  receipt_confirmed_at timestamptz,
  inventory_item_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.inventory (
  id text primary key,
  owner_user_id uuid references public.profiles(id) on delete cascade,
  material_id_opcional text,
  nombre_objeto text not null,
  cantidad numeric(14, 2) not null default 0,
  unidad text not null default 'unidad',
  ubicacion_guardado text not null default '',
  notas text not null default '',
  foto_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sales (
  id text primary key,
  customer_id text not null default '',
  owner_user_id uuid references public.profiles(id) on delete set null,
  es_compartida boolean not null default false,
  items jsonb not null default '[]'::jsonb,
  descuento_global numeric(14, 2) not null default 0,
  descuento_tipo text not null default 'monto' check (descuento_tipo in ('monto', 'porcentaje')),
  total_final numeric(14, 2) not null default 0,
  pagado_cliente numeric(14, 2) not null default 0,
  deuda_cliente numeric(14, 2) not null default 0,
  created_at timestamptz not null default now(),
  notas text,
  origen_voz_texto text
);

create table if not exists public.announcements (
  id text primary key,
  autor_id uuid references public.profiles(id) on delete set null,
  tipo text not null default 'info',
  titulo text not null,
  mensaje text not null default '',
  foto_url text,
  comentarios jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.sync_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create index if not exists idx_items_order on public.purchase_order_items(order_id);
create index if not exists idx_pedidos_buyer on public.purchase_orders(buyer_id);
create index if not exists idx_inventory_owner on public.inventory(owner_user_id);
create index if not exists idx_sales_owner on public.sales(owner_user_id);

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ---------------------------------------------------------------------
-- 2. FUNCIONES Y TRIGGER (ahora public.profiles ya existe)
-- ---------------------------------------------------------------------

create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and rol = 'admin' and activo = true
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  total int;
  correo text;
begin
  select count(*) into total from public.profiles;
  correo := coalesce(nullif(new.email, ''), 'usuario-' || new.id::text || '@taller.local');

  insert into public.profiles (id, email, nombre, rol, etiqueta_color, tema_preferido, activo)
  values (
    new.id,
    correo,
    coalesce(nullif(new.raw_user_meta_data->>'nombre', ''), split_part(correo, '@', 1)),
    case when total = 0 then 'admin' else 'operario' end,
    coalesce(nullif(new.raw_user_meta_data->>'etiqueta_color', ''), '#0ea5e9'),
    'light',
    true
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- 3. RLS: TODAS las tablas están protegidas. Solo cuentas autenticadas.
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.materials enable row level security;
alter table public.products enable row level security;
alter table public.quotes enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.inventory enable row level security;
alter table public.sales enable row level security;
alter table public.announcements enable row level security;
alter table public.sync_state enable row level security;

-- Perfiles
drop policy if exists "perfiles lectura equipo" on public.profiles;
create policy "perfiles lectura equipo" on public.profiles
  for select to authenticated using (true);

drop policy if exists "perfiles editable pordueño o admin" on public.profiles;
create policy "perfiles editable pordueño o admin" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.es_admin())
  with check (id = auth.uid() or public.es_admin());

-- Catálogo y recetas
drop policy if exists "materiales lectura" on public.materials;
create policy "materiales lectura" on public.materials for select to authenticated using (true);
drop policy if exists "materiales escritura" on public.materials;
create policy "materiales escritura" on public.materials
  for all to authenticated
  using (owner_user_id = auth.uid() or public.es_admin())
  with check (owner_user_id = auth.uid() or public.es_admin());

drop policy if exists "productos lectura" on public.products;
create policy "productos lectura" on public.products for select to authenticated using (true);
drop policy if exists "productos escritura" on public.products;
create policy "productos escritura" on public.products
  for all to authenticated
  using (owner_user_id = auth.uid() or public.es_admin())
  with check (owner_user_id = auth.uid() or public.es_admin());

drop policy if exists "cotizaciones lectura" on public.quotes;
create policy "cotizaciones lectura" on public.quotes
  for select to authenticated using (owner_user_id = auth.uid() or public.es_admin());
drop policy if exists "cotizaciones escritura" on public.quotes;
create policy "cotizaciones escritura" on public.quotes
  for all to authenticated
  using (owner_user_id = auth.uid() or public.es_admin())
  with check (owner_user_id = auth.uid() or public.es_admin());

-- Pedidos: cualquiera del equipo puede ver/crear; SOLO el comprador aceptado
-- puede modificar la gestión del pedido, incluso si es administrador.
drop policy if exists "pedidos lectura" on public.purchase_orders;
create policy "pedidos lectura" on public.purchase_orders for select to authenticated using (true);
drop policy if exists "pedidos crear" on public.purchase_orders;
create policy "pedidos crear" on public.purchase_orders
  for insert to authenticated with check (auth.uid() is not null);
drop policy if exists "pedidos editable comprador" on public.purchase_orders;
create policy "pedidos editable comprador" on public.purchase_orders
  for update to authenticated
  using (buyer_id = auth.uid())
  with check (buyer_id = auth.uid());

drop policy if exists "items lectura" on public.purchase_order_items;
create policy "items lectura" on public.purchase_order_items for select to authenticated using (true);
drop policy if exists "items crear" on public.purchase_order_items;
create policy "items crear" on public.purchase_order_items
  for insert to authenticated with check (auth.uid() is not null);
drop policy if exists "items editable comprador o solicitante" on public.purchase_order_items;
create policy "items editable comprador o solicitante" on public.purchase_order_items
  for update to authenticated
  using (
    exists (select 1 from public.purchase_orders o where o.id = order_id and o.buyer_id = auth.uid())
    or (solicitado_por = auth.uid() and entregado = true)
  )
  with check (
    exists (select 1 from public.purchase_orders o where o.id = order_id and o.buyer_id = auth.uid())
    or (solicitado_por = auth.uid() and entregado = true)
  );

-- Inventario personal: cada operario gestiona lo suyo; admin puede auditar.
drop policy if exists "inventario propio" on public.inventory;
create policy "inventario propio" on public.inventory
  for all to authenticated
  using (owner_user_id = auth.uid() or public.es_admin())
  with check (owner_user_id = auth.uid() or public.es_admin());

-- Ventas: propietario, compartidas y administrador.
drop policy if exists "ventas lectura" on public.sales;
create policy "ventas lectura" on public.sales
  for select to authenticated using (owner_user_id = auth.uid() or es_compartida or public.es_admin());
drop policy if exists "ventas escritura" on public.sales;
create policy "ventas escritura" on public.sales
  for all to authenticated
  using (owner_user_id = auth.uid() or public.es_admin())
  with check (owner_user_id = auth.uid() or public.es_admin());

-- Muro / avisos
drop policy if exists "avisos lectura" on public.announcements;
create policy "avisos lectura" on public.announcements for select to authenticated using (true);
drop policy if exists "avisos crear" on public.announcements;
create policy "avisos crear" on public.announcements
  for insert to authenticated with check (autor_id = auth.uid());
drop policy if exists "avisos editable autor" on public.announcements;
create policy "avisos editable autor" on public.announcements
  for update to authenticated using (autor_id = auth.uid() or public.es_admin())
  with check (autor_id = auth.uid() or public.es_admin());

-- Snapshot offline-first: cualquier miembro autenticado del taller puede
-- subir/bajar el estado global. El registro quién escribió (updated_by)
-- evita que un dispositivo re-aplique sus propios cambios por Realtime.
drop policy if exists "sync lectura" on public.sync_state;
create policy "sync lectura" on public.sync_state for select to authenticated using (true);
drop policy if exists "sync insertar" on public.sync_state;
create policy "sync insertar" on public.sync_state
  for insert to authenticated with check (auth.uid() is not null);
drop policy if exists "sync actualizar" on public.sync_state;
create policy "sync actualizar" on public.sync_state
  for update to authenticated using (true) with check (auth.uid() is not null);

-- =====================================================================
-- 4. Realtime: la app escucha sync_state, purchase_orders, purchase_order_items e inventory.
-- =====================================================================
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sync_state') then
    alter publication supabase_realtime add table public.sync_state;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'purchase_orders') then
    alter publication supabase_realtime add table public.purchase_orders;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'purchase_order_items') then
    alter publication supabase_realtime add table public.purchase_order_items;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'inventory') then
    alter publication supabase_realtime add table public.inventory;
  end if;
end
$$;

-- =====================================================================
-- 5. Storage: bucket público para boletas / recibos de compra.
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('recibos', 'recibos', true)
on conflict (id) do update set public = true;

drop policy if exists "recibos lectura publica" on storage.objects;
create policy "recibos lectura publica" on storage.objects
  for select using (bucket_id = 'recibos');

drop policy if exists "recibos subir" on storage.objects;
create policy "recibos subir" on storage.objects
  for insert to authenticated with check (bucket_id = 'recibos');

drop policy if exists "recibos actualizar" on storage.objects;
create policy "recibos actualizar" on storage.objects
  for update to authenticated using (bucket_id = 'recibos') with check (bucket_id = 'recibos');

drop policy if exists "recibos borrar" on storage.objects;
create policy "recibos borrar" on storage.objects
  for delete to authenticated using (bucket_id = 'recibos');

-- =====================================================================
-- Notas para el cliente:
-- 1) La PRIMERA cuenta que se registre queda con rol 'admin'. Las demás,
--    'operario'. Para promover a alguien: update public.profiles set rol='admin' where email='...';
-- 2) Si el proyecto tiene confirmación de correo activa, el alta crea el
--    perfil igualmente; el operario confirma su correo antes de entrar.
-- 3) Las fotos se guardan en Storage -> recibos y su URL pública viaja en
--    purchase_order_items.boleta_url. Sin internet se conserva el data URL
--    en el dispositivo y se sube al reconectar.
-- 4) Si vuelves a ejecutar este script, no duplica tablas, políticas,
--    trigger, buckets ni suscripciones Realtime.
-- =====================================================================
