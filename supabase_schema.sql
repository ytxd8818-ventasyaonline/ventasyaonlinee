-- ============================================================================
-- ESQUEMA DE PRODUCCIÃ“N CON SUPABASE AUTH + RLS + PUBLIC_STORES
-- Ejecuta este script en Supabase -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. Tabla de Super Admins (agrega aquÃ­ tu correo de acceso al panelmadre.html)
create table if not exists public.superadmins (
  email text primary key,
  created_at timestamptz not null default now()
);

-- IMPORTANTE: Reemplaza 'tu-correo@ventasya.online' por tu correo real de Supabase Auth
-- insert into public.superadmins (email) values ('tu-correo@ventasya.online') on conflict do nothing;

create or replace function public.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.superadmins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 2. Tabla principal de tiendas (sin contraseÃ±as en texto plano; vinculada a auth.users)
create table if not exists public.stores (
  id text primary key,
  owner_id uuid references auth.users(id) on delete set null,
  slug text unique not null,
  custom_domain text unique,
  email text unique not null,
  plan text not null default 'pro',
  monthly_fee numeric(10, 2) not null default 10.00,
  status text not null default 'active',
  expires_at date not null default (current_date + interval '30 days')::date,
  config jsonb not null default '{}'::jsonb,
  products jsonb not null default '[]'::jsonb,
  stats jsonb not null default '{"visits": 0, "whatsappClicks": 0, "daily": {}}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_stores_custom_domain on public.stores (lower(custom_domain));
create index if not exists idx_stores_slug on public.stores (lower(slug));
create index if not exists idx_stores_owner_id on public.stores (owner_id);

-- 3. Vista pÃºblica segura para catalogo.html (solo datos pÃºblicos de tiendas activas)
create or replace view public.public_stores as
select
  id,
  slug,
  custom_domain,
  plan,
  status,
  expires_at,
  config,
  products
from public.stores
where status = 'active' and (expires_at >= current_date or right(plan, 11) = '_permanente');

grant select on public.public_stores to anon, authenticated;

-- 4. RPC pÃºblica para incrementar visitas y clics a WhatsApp de forma segura
create or replace function public.increment_store_metric(
  p_store_id text,
  p_metric text,
  p_day text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stats jsonb;
  v_total int;
  v_day_count int;
begin
  if p_metric is null or p_metric not in ('visits', 'whatsappClicks')
    or p_day is distinct from to_char(now() at time zone 'UTC', 'YYYY-MM-DD') then
    return;
  end if;

  select stats into v_stats from public.stores where id = p_store_id and status = 'active'
    and (expires_at >= current_date or right(plan, 11) = '_permanente') for update;
  if not found then
    return;
  end if;

  v_stats := coalesce(v_stats, '{"visits": 0, "whatsappClicks": 0, "daily": {}}'::jsonb);
  v_stats := jsonb_set(v_stats, '{daily}', coalesce(v_stats->'daily', '{}'::jsonb), true);
  v_total := coalesce((v_stats->>p_metric)::int, 0) + 1;
  v_day_count := coalesce((v_stats->'daily'->p_day->>p_metric)::int, 0) + 1;

  v_stats := jsonb_set(v_stats, array[p_metric], to_jsonb(v_total), true);
  v_stats := jsonb_set(
    v_stats,
    array['daily', p_day],
    coalesce(v_stats->'daily'->p_day, '{}'::jsonb) || jsonb_build_object(p_metric, v_day_count),
    true
  );

  update public.stores set stats = v_stats where id = p_store_id;
end;
$$;

grant execute on function public.increment_store_metric(text, text, text) to anon, authenticated;

-- 5. RLS estricto en public.stores y public.superadmins
alter table public.superadmins enable row level security;
alter table public.stores enable row level security;

drop policy if exists "Superadmin lee superadmins" on public.superadmins;
create policy "Superadmin lee superadmins"
  on public.superadmins for select
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "DueÃ±o o Superadmin lee stores" on public.stores;
create policy "DueÃ±o o Superadmin lee stores"
  on public.stores for select
  using (auth.uid() = owner_id or public.is_superadmin());

drop policy if exists "DueÃ±o o Superadmin actualiza stores" on public.stores;
create policy "DueÃ±o o Superadmin actualiza stores"
  on public.stores for update
  to authenticated
  using (public.is_superadmin() or
    (auth.uid() = owner_id and status = 'active'
      and (expires_at >= current_date or right(plan, 11) = '_permanente')))
  with check (public.is_superadmin() or
    (auth.uid() = owner_id and status = 'active'
      and (expires_at >= current_date or right(plan, 11) = '_permanente')));

drop policy if exists "Solo Superadmin crea stores" on public.stores;
create policy "Solo Superadmin crea stores"
  on public.stores for insert
  with check (public.is_superadmin());

drop policy if exists "Solo Superadmin elimina stores" on public.stores;
create policy "Solo Superadmin elimina stores"
  on public.stores for delete
  using (public.is_superadmin());


-- Los dueños conservan la edición del catálogo. La suscripción y las métricas
-- se modifican desde el panel maestro o desde la función de métricas.
create or replace function public.protect_store_subscription()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and not public.is_superadmin() then
    if row(new.id, new.owner_id, new.slug, new.email, new.plan, new.monthly_fee,
           new.status, new.expires_at, new.stats, new.created_at)
       is distinct from
       row(old.id, old.owner_id, old.slug, old.email, old.plan, old.monthly_fee,
           old.status, old.expires_at, old.stats, old.created_at) then
      raise exception 'No autorizado para cambiar la suscripción o las métricas' using errcode = '42501';
    end if;
    if left(old.plan, 6) = 'basico' and jsonb_array_length(new.products) > 20
       and jsonb_array_length(new.products) > jsonb_array_length(old.products) then
      raise exception 'El Plan Básico admite hasta 20 productos' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_store_subscription on public.stores;
create trigger protect_store_subscription
before update on public.stores
for each row execute function public.protect_store_subscription();
