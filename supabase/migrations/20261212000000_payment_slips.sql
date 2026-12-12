-- Ledger of every PromptPay slip the store has accepted (cart purchases and wallet top-ups).
-- The primary key on trans_ref is what stops one slip being used twice, even by two
-- requests at the same moment. Run this in the Supabase SQL editor before deploying.

create table if not exists public.payment_slips (
  trans_ref  text primary key,
  user_id    uuid not null,
  purpose    text not null check (purpose in ('cart', 'topup')),
  amount     numeric(12, 2) not null check (amount >= 0),
  created_at timestamptz not null default now()
);

-- Only the server (service role) touches this table; no policies = no access for anon/authenticated.
alter table public.payment_slips enable row level security;

-- Record slips that were already used for cart purchases before this table existed.
insert into public.payment_slips (trans_ref, user_id, purpose, amount, created_at)
select trans_ref,
       (array_agg(user_id order by created_at))[1],
       'cart',
       coalesce(sum(amount_paid), 0),
       min(created_at)
from public.purchases
where trans_ref is not null
  and trans_ref <> ''
  and trans_ref not like 'FREE-%'
group by trans_ref
on conflict (trans_ref) do nothing;

-- Prices can never be negative, whatever writes the row.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_price_non_negative') then
    alter table public.products
      add constraint products_price_non_negative check (price >= 0 and price <= 100000) not valid;
  end if;
end $$;

-- If wallet_credit_topup stores its slip refs in its own table, copy them in too, e.g.:
-- insert into public.payment_slips (trans_ref, user_id, purpose, amount, created_at)
-- select trans_ref, user_id, 'topup', amount, created_at
-- from public.wallet_transactions
-- where type = 'topup' and trans_ref is not null
-- on conflict (trans_ref) do nothing;
