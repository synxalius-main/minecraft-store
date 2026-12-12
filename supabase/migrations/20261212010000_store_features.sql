-- Store features: reviews & ratings, download counts, versions & changelog,
-- game versions & tags, reports, discount codes.
-- Run after 20261212000000_payment_slips.sql. Safe to run more than once.
-- All tables are only accessed by the API (service role): RLS on, no policies.

-- ---------- products: new columns ----------
alter table public.products add column if not exists download_count integer not null default 0;
alter table public.products add column if not exists rating_avg     numeric(3, 2) not null default 0;
alter table public.products add column if not exists rating_count   integer not null default 0;
alter table public.products add column if not exists current_version text;
alter table public.products add column if not exists game_versions  text[] not null default '{}';
alter table public.products add column if not exists tags           text[] not null default '{}';
alter table public.products add column if not exists updated_at     timestamptz;

create index if not exists products_tags_idx          on public.products using gin (tags);
create index if not exists products_game_versions_idx on public.products using gin (game_versions);
create index if not exists products_download_idx      on public.products (download_count desc);
create index if not exists products_rating_idx        on public.products (rating_avg desc, rating_count desc);

-- ---------- tables that reference products(id) ----------
-- products.id may be uuid or bigint depending on how the table was created, so use its real type.
do $$
declare pid text;
begin
  select format_type(a.atttypid, a.atttypmod) into pid
  from pg_attribute a
  where a.attrelid = 'public.products'::regclass and a.attname = 'id';

  execute format($f$
    create table if not exists public.product_reviews (
      id          bigint generated always as identity primary key,
      product_id  %1$s not null references public.products(id) on delete cascade,
      user_id     uuid not null,
      author_name text not null default '',
      rating      smallint not null check (rating between 1 and 5),
      body        text not null default '' check (char_length(body) <= 2000),
      created_at  timestamptz not null default now(),
      updated_at  timestamptz not null default now(),
      unique (product_id, user_id)
    )$f$, pid);

  -- One row per (product, user): the count is of people who downloaded, not of clicks.
  execute format($f$
    create table if not exists public.product_downloads (
      product_id  %1$s not null references public.products(id) on delete cascade,
      user_id     uuid not null,
      created_at  timestamptz not null default now(),
      primary key (product_id, user_id)
    )$f$, pid);

  execute format($f$
    create table if not exists public.product_versions (
      id          bigint generated always as identity primary key,
      product_id  %1$s not null references public.products(id) on delete cascade,
      version     text not null check (char_length(version) between 1 and 32),
      changelog   text not null default '' check (char_length(changelog) <= 5000),
      file_path   text not null,
      created_at  timestamptz not null default now(),
      unique (product_id, version)
    )$f$, pid);

  execute format($f$
    create table if not exists public.product_reports (
      id          bigint generated always as identity primary key,
      product_id  %1$s not null references public.products(id) on delete cascade,
      user_id     uuid not null,
      reason      text not null check (reason in ('broken', 'malware', 'stolen', 'inappropriate', 'other')),
      details     text not null default '' check (char_length(details) <= 1000),
      status      text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
      created_at  timestamptz not null default now(),
      resolved_at timestamptz
    )$f$, pid);
end $$;

create index if not exists product_reviews_product_idx  on public.product_reviews (product_id, created_at desc);
create index if not exists product_versions_product_idx on public.product_versions (product_id, created_at desc);
create index if not exists product_reports_status_idx   on public.product_reports (status, created_at desc);
-- A user can only have one open report per product.
create unique index if not exists product_reports_one_open
  on public.product_reports (product_id, user_id) where status = 'open';

alter table public.product_reviews   enable row level security;
alter table public.product_downloads enable row level security;
alter table public.product_versions  enable row level security;
alter table public.product_reports   enable row level security;

-- ---------- keep products.rating_avg / rating_count in sync ----------
create or replace function public.refresh_product_rating() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid_text text := coalesce(new.product_id, old.product_id)::text;
begin
  update public.products p set
    rating_avg   = coalesce((select round(avg(r.rating)::numeric, 2) from public.product_reviews r where r.product_id = p.id), 0),
    rating_count = (select count(*) from public.product_reviews r where r.product_id = p.id)
  where p.id::text = pid_text;
  return null;
end $$;

drop trigger if exists product_reviews_rating on public.product_reviews;
create trigger product_reviews_rating
  after insert or update of rating or delete on public.product_reviews
  for each row execute function public.refresh_product_rating();

-- ---------- keep products.download_count in sync ----------
create or replace function public.bump_download_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.products set download_count = download_count + 1 where id = new.product_id;
  return null;
end $$;

drop trigger if exists product_downloads_count on public.product_downloads;
create trigger product_downloads_count
  after insert on public.product_downloads
  for each row execute function public.bump_download_count();

-- ---------- discount codes ----------
create table if not exists public.discount_codes (
  code       text primary key check (code ~ '^[A-Z0-9_-]{3,32}$'),
  kind       text not null check (kind in ('percent', 'fixed')),
  value      numeric(10, 2) not null check (value > 0),
  min_total  numeric(10, 2) not null default 0 check (min_total >= 0),
  max_uses   integer check (max_uses is null or max_uses > 0),
  used_count integer not null default 0,
  expires_at timestamptz,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind <> 'percent' or value <= 100)
);

create table if not exists public.discount_redemptions (
  id         bigint generated always as identity primary key,
  code       text not null references public.discount_codes(code) on delete cascade,
  user_id    uuid not null,
  trans_ref  text not null,
  amount_off numeric(10, 2) not null,
  created_at timestamptz not null default now(),
  unique (code, user_id)
);

alter table public.discount_codes       enable row level security;
alter table public.discount_redemptions enable row level security;

-- Uses one redemption of a code atomically. Returns false if the code is no longer
-- usable or this user already used it (nothing is changed in that case).
create or replace function public.redeem_discount(p_code text, p_user_id uuid, p_trans_ref text, p_amount_off numeric)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.discount_codes set used_count = used_count + 1
  where code = p_code and active
    and (expires_at is null or expires_at > now())
    and (max_uses is null or used_count < max_uses);
  if not found then return false; end if;
  insert into public.discount_redemptions (code, user_id, trans_ref, amount_off)
  values (p_code, p_user_id, p_trans_ref, p_amount_off);
  return true;
exception when unique_violation then
  return false;   -- the used_count update above is rolled back with this block
end $$;

revoke all on function public.redeem_discount(text, uuid, text, numeric) from public, anon, authenticated;

-- ---------- existing products get a first version row ----------
insert into public.product_versions (product_id, version, changelog, file_path, created_at)
select p.id, coalesce(p.current_version, '1.0.0'), '', p.file_path, p.created_at
from public.products p
where p.file_path is not null
  and not exists (select 1 from public.product_versions v where v.product_id = p.id);

update public.products set current_version = '1.0.0' where current_version is null;
