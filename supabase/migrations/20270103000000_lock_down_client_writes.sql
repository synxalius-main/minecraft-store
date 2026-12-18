-- Every write goes through the site's API with the service role. Browsers only read (realtime
-- subscriptions) and upload with signed URLs, so the public anon key must not be able to change rows.
-- Found by supabase/audit/security_audit.sql: old policies let any signed-in user insert purchase
-- rows and create or edit products directly, and anon/authenticated kept write grants on every table.
begin;

drop policy if exists "Creators manage own products" on public.products;
drop policy if exists "Users can insert own products" on public.products;
drop policy if exists "Users can update own products" on public.products;
drop policy if exists "Users can delete own products" on public.products;
drop policy if exists "Creators manage own media" on public.product_media;
drop policy if exists "Users can insert own purchases" on public.purchases;
drop policy if exists "Users insert own purchases" on public.purchases;

revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon, authenticated;

commit;
