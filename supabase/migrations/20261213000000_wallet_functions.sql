-- Wallet functions matching the live wallet_transactions schema (reference_id, balance_before/after).
-- Fixes: ambiguous "price" variable, wrong column names, and anon/authenticated could call these
-- SECURITY DEFINER functions directly with any user id. Applied in the SQL editor on 2026-12-13.

create unique index if not exists wallet_tx_topup_ref on public.wallet_transactions (reference_id) where type = 'topup' and reference_id is not null;

create or replace function public.wallet_credit_topup(p_user_id uuid, p_amount numeric, p_trans_ref text) returns numeric language plpgsql security definer set search_path = public as $$
declare v_before numeric; v_after numeric;
begin
if p_user_id is null or p_amount is null or p_amount <= 0 then raise exception 'Invalid amount'; end if;
if p_trans_ref is null or p_trans_ref = '' then raise exception 'Missing transfer reference'; end if;
insert into wallet_accounts (user_id, balance) values (p_user_id, 0) on conflict (user_id) do nothing;
select wa.balance into v_before from wallet_accounts wa where wa.user_id = p_user_id for update;
if exists (select 1 from wallet_transactions wt where wt.type = 'topup' and wt.reference_id = p_trans_ref) then raise exception 'Slip already used'; end if;
v_after := v_before + p_amount;
update wallet_accounts wa set balance = v_after, updated_at = now() where wa.user_id = p_user_id;
insert into wallet_transactions (user_id, type, amount, balance_before, balance_after, reference_id, description) values (p_user_id, 'topup', p_amount, v_before, v_after, p_trans_ref, 'PromptPay wallet top-up');
return v_after;
end $$;

create or replace function public.wallet_pay_for_products(p_user_id uuid, p_product_ids uuid[]) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_total numeric(12,2); v_before numeric; v_after numeric; v_bought uuid[] := '{}'; v_pid uuid; v_price numeric(12,2); v_ref text := 'WALLET-' || gen_random_uuid()::text;
begin
if p_user_id is null or p_product_ids is null or array_length(p_product_ids, 1) is null then return jsonb_build_object('success', false, 'message', 'Cart is empty.'); end if;
insert into wallet_accounts (user_id, balance) values (p_user_id, 0) on conflict (user_id) do nothing;
select wa.balance into v_before from wallet_accounts wa where wa.user_id = p_user_id for update;
select coalesce(sum(p.price), 0) into v_total from products p where p.id = any (p_product_ids) and p.price > 0 and not exists (select 1 from purchases pu where pu.user_id = p_user_id and pu.product_id = p.id);
if v_total <= 0 then return jsonb_build_object('success', false, 'message', 'Nothing to pay.'); end if;
if v_before < v_total then return jsonb_build_object('success', false, 'message', 'Insufficient wallet balance.', 'balance', v_before, 'required', v_total); end if;
for v_pid in select distinct unnest(p_product_ids) loop
select p.price into v_price from products p where p.id = v_pid;
if v_price is null or v_price <= 0 then continue; end if;
if exists (select 1 from purchases pu where pu.user_id = p_user_id and pu.product_id = v_pid) then continue; end if;
insert into purchases (user_id, product_id, trans_ref, amount_paid) values (p_user_id, v_pid, v_ref, v_price);
v_bought := array_append(v_bought, v_pid);
end loop;
v_after := v_before - v_total;
update wallet_accounts wa set balance = v_after, updated_at = now() where wa.user_id = p_user_id;
insert into wallet_transactions (user_id, type, amount, balance_before, balance_after, reference_id, description) values (p_user_id, 'purchase', -v_total, v_before, v_after, v_ref, 'Minecraft addon purchase');
return jsonb_build_object('success', true, 'balance', v_after, 'purchasedIds', v_bought, 'amount', v_total);
end $$;

revoke all on function public.wallet_pay_for_products(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.wallet_credit_topup(uuid, numeric, text) from public, anon, authenticated;
grant execute on function public.wallet_pay_for_products(uuid, uuid[]) to service_role;
grant execute on function public.wallet_credit_topup(uuid, numeric, text) to service_role;
