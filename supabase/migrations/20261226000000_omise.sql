-- Omise (Opn Payments): card-less checkout (PromptPay QR from Omise, TrueMoney, mobile banking) confirmed by
-- Omise itself instead of a slip, and revenue-share payouts sent as Omise transfers. Dormant until the
-- OMISE_SECRET_KEY secret is set on the Worker. Safe to run more than once.

-- One row per Omise charge the store created. The API fulfils a row exactly once (fulfilled_at), whether the
-- buyer's page polls first or Omise's webhook arrives first.
create table if not exists public.omise_charges (
  charge_id    text primary key check (charge_id ~ '^chrg_[A-Za-z0-9_]+$'),
  user_id      uuid not null,
  purpose      text not null check (purpose in ('cart', 'topup')),
  method       text not null,
  amount       numeric(12,2) not null check (amount > 0),
  items        jsonb not null default '[]'::jsonb,   -- cart: [{ "id": product uuid, "pay": baht }]
  discount     jsonb,                                -- cart: { "code", "amountOff" } when a code was used
  status       text not null default 'pending' check (status in ('pending', 'successful', 'failed', 'expired', 'mismatch')),
  failure      text,
  created_at   timestamptz not null default now(),
  paid_at      timestamptz,
  fulfilled_at timestamptz
);
create index if not exists omise_charges_user on public.omise_charges (user_id, created_at desc);
alter table public.omise_charges enable row level security;

-- The Omise recipient made from a payout account (cleared when the bank details change).
alter table public.payout_accounts add column if not exists omise_recipient_id text;
