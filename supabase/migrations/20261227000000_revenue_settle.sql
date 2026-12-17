-- How a wallet is settled:
--   confirm: an add-on owner's share. The sale money is already in the owner's own account, so they only confirm it.
--   slip:    the company's share. The add-on owner transfers it to the company account and the company side uploads
--            the slip; SlipOK checks it and the slip's transfer reference stops it being used twice.
--   manual / omise: the earlier ways (a recorded bank transfer, or an Omise transfer).

alter table public.payment_slips drop constraint if exists payment_slips_purpose_check;
alter table public.payment_slips add constraint payment_slips_purpose_check
  check (purpose in ('cart', 'topup', 'company_share'));

alter table public.revenue_payouts add column if not exists kind text not null default 'manual';
alter table public.revenue_payouts drop constraint if exists revenue_payouts_kind_check;
alter table public.revenue_payouts add constraint revenue_payouts_kind_check
  check (kind in ('manual', 'confirm', 'slip', 'omise'));

create or replace function public.revenue_settle(p_holder text, p_amount numeric, p_kind text, p_reference text, p_note text, p_paid_by uuid, p_paid_by_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_bal numeric; v_acc public.payout_accounts; v_id bigint;
begin
  if p_kind not in ('manual', 'confirm', 'slip', 'omise') then raise exception 'BAD_KIND'; end if;
  perform pg_advisory_xact_lock(hashtext('revenue_payout:' || p_holder));
  select coalesce(sum(amount), 0) into v_bal from public.revenue_ledger where holder = p_holder;
  v_bal := v_bal - (select coalesce(sum(amount), 0) from public.revenue_payouts where holder = p_holder);
  if p_amount is null or p_amount <= 0 then raise exception 'BAD_AMOUNT'; end if;
  if round(p_amount, 2) > v_bal then raise exception 'INSUFFICIENT'; end if;
  select * into v_acc from public.payout_accounts where holder = p_holder;
  if v_acc.holder is null and p_kind in ('manual', 'omise') then raise exception 'NO_ACCOUNT'; end if;
  insert into public.revenue_payouts (holder, amount, bank, account_no, account_name, reference, note, paid_by, paid_by_name, kind)
  values (p_holder, round(p_amount, 2), v_acc.bank, v_acc.account_no, v_acc.account_name, nullif(p_reference, ''), nullif(p_note, ''), p_paid_by, p_paid_by_name, p_kind)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'balance', v_bal - round(p_amount, 2));
end $$;
revoke all on function public.revenue_settle(text, numeric, text, text, text, uuid, text) from public, anon, authenticated;
