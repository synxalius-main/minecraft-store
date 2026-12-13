-- ProxVoice Premium, monthly: paid from MC Wallet, each payment adds 30 days.
-- One row per user; Premium is active while expires_at is in the future.

create table if not exists public.voice_premium (
  user_id uuid primary key references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  months integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.voice_premium enable row level security;
-- no policies: only the server (service role) reads and writes this table

-- Charges the wallet and extends Premium in one transaction.
-- Called by the server only, with the price from its own settings.
create or replace function public.voice_premium_buy(p_user_id uuid, p_price numeric, p_days integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_before numeric; v_after numeric; v_from timestamptz; v_until timestamptz;
        v_ref text := 'VOICE-' || gen_random_uuid()::text;
begin
  if p_user_id is null or p_price is null or p_price <= 0 or p_days is null or p_days < 1 or p_days > 366 then
    raise exception 'Invalid request';
  end if;
  insert into wallet_accounts (user_id, balance) values (p_user_id, 0) on conflict (user_id) do nothing;
  select wa.balance into v_before from wallet_accounts wa where wa.user_id = p_user_id for update;
  if v_before < p_price then
    return jsonb_build_object('success', false, 'message', 'Insufficient wallet balance.', 'balance', v_before, 'required', p_price);
  end if;
  select greatest(vp.expires_at, now()) into v_from from voice_premium vp where vp.user_id = p_user_id for update;
  v_until := coalesce(v_from, now()) + make_interval(days => p_days);
  insert into voice_premium (user_id, expires_at, months, updated_at) values (p_user_id, v_until, 1, now())
    on conflict (user_id) do update set expires_at = v_until, months = voice_premium.months + 1, updated_at = now();
  v_after := v_before - p_price;
  update wallet_accounts wa set balance = v_after, updated_at = now() where wa.user_id = p_user_id;
  insert into wallet_transactions (user_id, type, amount, balance_before, balance_after, reference_id, description)
    values (p_user_id, 'purchase', p_price, v_before, v_after, v_ref, 'ProxVoice Premium ' || p_days || ' วัน');
  return jsonb_build_object('success', true, 'balance', v_after, 'expiresAt', v_until, 'amount', p_price);
end $$;

revoke all on function public.voice_premium_buy(uuid, numeric, integer) from public, anon, authenticated;
grant execute on function public.voice_premium_buy(uuid, numeric, integer) to service_role;
