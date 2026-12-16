-- Receipts: columns and lookup function used by /api/receipts and /api/owner/customers/lookup.
-- Safe to run more than once. Run in the Supabase SQL editor.

alter table public.purchases add column if not exists receipt_no text;
alter table public.purchases add column if not exists product_name text;
alter table public.purchases add column if not exists buyer_name text;

-- One receipt per payment: every row of one checkout shares a trans_ref, so it gets the same number.
create or replace function public.receipt_no_for(p_user_id uuid, p_trans_ref text)
returns text language sql immutable as $$
  select 'R-' || upper(substr(md5(p_user_id::text || ':' || coalesce(p_trans_ref, '')), 1, 10))
$$;

-- Fill receipt fields on every insert, including inserts made inside wallet_pay_for_products.
create or replace function public.purchases_fill_receipt()
returns trigger language plpgsql security definer set search_path = public, auth as $$
begin
  if new.receipt_no is null then
    new.receipt_no := public.receipt_no_for(new.user_id, coalesce(new.trans_ref, new.id::text));
  end if;
  if new.product_name is null then
    select p.name into new.product_name from public.products p where p.id = new.product_id;
  end if;
  if new.buyer_name is null then
    select coalesce(u.raw_user_meta_data->>'username', u.raw_user_meta_data->>'minecraft_ign', u.email)
      into new.buyer_name from auth.users u where u.id = new.user_id;
  end if;
  return new;
end $$;

drop trigger if exists purchases_fill_receipt on public.purchases;
create trigger purchases_fill_receipt before insert on public.purchases
  for each row execute function public.purchases_fill_receipt();

-- Backfill existing purchases.
update public.purchases pu
set receipt_no = public.receipt_no_for(pu.user_id, coalesce(pu.trans_ref, pu.id::text))
where pu.receipt_no is null;

update public.purchases pu set product_name = p.name
from public.products p where p.id = pu.product_id and pu.product_name is null;

update public.purchases pu
set buyer_name = coalesce(u.raw_user_meta_data->>'username', u.raw_user_meta_data->>'minecraft_ign', u.email)
from auth.users u where u.id = pu.user_id and pu.buyer_name is null;

create index if not exists purchases_receipt_no on public.purchases (receipt_no);

-- Owner lookup by short customer code C-XXXXXXXX (first hex digits of the user id).
-- Returns null when the code matches no user or more than one.
create or replace function public.find_user_by_code(p_code text)
returns uuid language plpgsql stable security definer set search_path = public, auth as $$
declare v_prefix text := lower(regexp_replace(coalesce(p_code, ''), '^[cC]-', ''));
        v_ids uuid[];
begin
  if v_prefix !~ '^[0-9a-f]{4,8}$' then return null; end if;
  select array_agg(u.id) into v_ids from (
    select id from auth.users where replace(id::text, '-', '') like v_prefix || '%' limit 2
  ) u;
  if coalesce(array_length(v_ids, 1), 0) <> 1 then return null; end if;
  return v_ids[1];
end $$;

revoke all on function public.find_user_by_code(text) from public, anon, authenticated;
grant execute on function public.find_user_by_code(text) to service_role;
