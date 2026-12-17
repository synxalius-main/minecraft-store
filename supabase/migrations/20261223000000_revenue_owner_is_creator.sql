-- The add-on owner is the website owner who listed it (products.creator_id), so the split uses creator_id
-- unless revenue_owner_id is set. Safe to run more than once.
create or replace function public.purchases_split_revenue()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_owner uuid; v_pct numeric; v_name text; v_owner_amt numeric; v_amt numeric;
begin
  v_amt := round(coalesce(new.amount_paid, 0)::numeric, 2);
  if v_amt <= 0 then return new; end if;
  select coalesce(p.revenue_owner_id, p.creator_id), p.owner_share_pct, p.name into v_owner, v_pct, v_name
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
exception when others then
  raise warning 'revenue split failed for purchase %: %', new.id, sqlerrm;
  return new;
end $$;

-- Re-split sales recorded before this change that gave the company 100% of an add-on the website owner listed.
do $$
declare r record; v_own numeric;
begin
  for r in
    select l.id, l.purchase_id, l.product_id, l.product_name, l.buyer_name, l.sale_amount, l.created_at, p.creator_id, p.owner_share_pct
    from public.revenue_ledger l join public.products p on p.id::text = l.product_id
    where l.kind = 'company' and l.pct = 100 and p.creator_id is not null and p.revenue_owner_id is null and p.owner_share_pct > 0
      and not exists (select 1 from public.revenue_ledger o where o.purchase_id = l.purchase_id and o.kind = 'owner')
  loop
    v_own := round(r.sale_amount * r.owner_share_pct / 100, 2);
    insert into public.revenue_ledger (purchase_id, product_id, product_name, buyer_name, sale_amount, kind, holder, pct, amount, created_at)
    values (r.purchase_id, r.product_id, r.product_name, r.buyer_name, r.sale_amount, 'owner', r.creator_id::text, r.owner_share_pct, v_own, r.created_at);
    update public.revenue_ledger set pct = 100 - r.owner_share_pct, amount = r.sale_amount - v_own where id = r.id;
  end loop;
end $$;
