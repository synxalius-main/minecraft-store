-- Revenue share: every paid sale is split between the add-on's owner and the company (default 70:30).
-- Each share lands in a separate wallet ("holder": a user id, or 'company'), each wallet has its own payout
-- bank account, and the owner/president record payouts against it. Safe to run more than once.

alter table public.products add column if not exists revenue_owner_id uuid references auth.users(id) on delete set null;
alter table public.products add column if not exists owner_share_pct numeric(5,2) not null default 70;
do $$ begin
  alter table public.products add constraint products_owner_share_pct_check check (owner_share_pct between 0 and 100);
exception when duplicate_object then null; end $$;

-- One row per share of one sale. holder = user id as text, or 'company'.
create table if not exists public.revenue_ledger (
  id           bigint generated always as identity primary key,
  purchase_id  text not null,
  product_id   text,
  product_name text,
  buyer_name   text,
  sale_amount  numeric(12,2) not null,
  kind         text not null check (kind in ('owner', 'company')),
  holder       text not null,
  pct          numeric(5,2) not null,
  amount       numeric(12,2) not null,
  created_at   timestamptz not null default now(),
  unique (purchase_id, kind)
);
create index if not exists revenue_ledger_holder on public.revenue_ledger (holder, created_at desc);
alter table public.revenue_ledger enable row level security;

-- Bank account each wallet is paid out to.
create table if not exists public.payout_accounts (
  holder       text primary key,
  bank         text not null check (char_length(bank) between 1 and 60),
  account_no   text not null check (account_no ~ '^[0-9-]{6,20}$'),
  account_name text not null check (char_length(account_name) between 1 and 100),
  updated_by   uuid,
  updated_at   timestamptz not null default now()
);
alter table public.payout_accounts enable row level security;

-- Money actually transferred out of a wallet (recorded by the owner/president after the bank transfer).
create table if not exists public.revenue_payouts (
  id           bigint generated always as identity primary key,
  holder       text not null,
  amount       numeric(12,2) not null check (amount > 0),
  bank         text,
  account_no   text,
  account_name text,
  reference    text check (char_length(reference) <= 100),
  note         text check (char_length(note) <= 300),
  paid_by      uuid,
  paid_by_name text,
  created_at   timestamptz not null default now()
);
create index if not exists revenue_payouts_holder on public.revenue_payouts (holder, created_at desc);
alter table public.revenue_payouts enable row level security;

-- Split each paid purchase as it is recorded (wallet checkout and slip checkout both insert into purchases).
create or replace function public.purchases_split_revenue()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_owner uuid; v_pct numeric; v_name text; v_owner_amt numeric; v_amt numeric;
begin
  v_amt := round(coalesce(new.amount_paid, 0)::numeric, 2);
  if v_amt <= 0 then return new; end if;
  select p.revenue_owner_id, p.owner_share_pct, p.name into v_owner, v_pct, v_name
    from public.products p where p.id = new.product_id;
  if v_owner is null then v_pct := 0; end if;
  v_owner_amt := round(v_amt * coalesce(v_pct, 0) / 100, 2);
  if v_owner_amt > 0 then
    insert into public.revenue_ledger (purchase_id, product_id, product_name, buyer_name, sale_amount, kind, holder, pct, amount)
    values (new.id::text, new.product_id::text, coalesce(new.product_name, v_name), new.buyer_name, v_amt, 'owner', v_owner::text, v_pct, v_owner_amt)
    on conflict (purchase_id, kind) do nothing;
  end if;
  if v_amt - v_owner_amt > 0 then
    insert into public.revenue_ledger (purchase_id, product_id, product_name, buyer_name, sale_amount, kind, holder, pct, amount)
    values (new.id::text, new.product_id::text, coalesce(new.product_name, v_name), new.buyer_name, v_amt, 'company', 'company', 100 - coalesce(v_pct, 0), v_amt - v_owner_amt)
    on conflict (purchase_id, kind) do nothing;
  end if;
  return new;
-- Never let the split block a checkout: the sale is recorded even if the split fails.
exception when others then
  raise warning 'revenue split failed for purchase %: %', new.id, sqlerrm;
  return new;
end $$;

drop trigger if exists purchases_split_revenue on public.purchases;
create trigger purchases_split_revenue after insert on public.purchases
  for each row execute function public.purchases_split_revenue();

-- Earned, paid out and balance per wallet.
create or replace function public.revenue_balances()
returns table (holder text, earned numeric, paid numeric, balance numeric, sales bigint)
language sql stable security definer set search_path = public as $$
  with e as (select l.holder, sum(l.amount) earned, count(*) sales from public.revenue_ledger l group by l.holder),
       p as (select r.holder, sum(r.amount) paid from public.revenue_payouts r group by r.holder)
  select coalesce(e.holder, p.holder), coalesce(e.earned, 0), coalesce(p.paid, 0),
         coalesce(e.earned, 0) - coalesce(p.paid, 0), coalesce(e.sales, 0)
  from e full join p on p.holder = e.holder
$$;

-- Record a payout; refuses more than the wallet holds. Serialised per wallet so two clicks can't overdraw it.
create or replace function public.revenue_payout(p_holder text, p_amount numeric, p_reference text, p_note text, p_paid_by uuid, p_paid_by_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_bal numeric; v_acc public.payout_accounts; v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('revenue_payout:' || p_holder));
  select coalesce(sum(amount), 0) into v_bal from public.revenue_ledger where holder = p_holder;
  v_bal := v_bal - (select coalesce(sum(amount), 0) from public.revenue_payouts where holder = p_holder);
  if p_amount is null or p_amount <= 0 then raise exception 'BAD_AMOUNT'; end if;
  if round(p_amount, 2) > v_bal then raise exception 'INSUFFICIENT'; end if;
  select * into v_acc from public.payout_accounts where holder = p_holder;
  if v_acc.holder is null then raise exception 'NO_ACCOUNT'; end if;
  insert into public.revenue_payouts (holder, amount, bank, account_no, account_name, reference, note, paid_by, paid_by_name)
  values (p_holder, round(p_amount, 2), v_acc.bank, v_acc.account_no, v_acc.account_name, nullif(p_reference, ''), nullif(p_note, ''), p_paid_by, p_paid_by_name)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'balance', v_bal - round(p_amount, 2));
end $$;

revoke all on function public.revenue_payout(text, numeric, text, text, uuid, text) from public, anon, authenticated;
revoke all on function public.revenue_balances() from public, anon, authenticated;
