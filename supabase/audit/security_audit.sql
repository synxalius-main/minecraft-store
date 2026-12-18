-- Read-only security audit. Changes nothing; every part is a SELECT on the system catalogs.
select json_build_object(
  'tables_without_rls', (select coalesce(json_agg(c.relname order by c.relname), '[]') from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity),
  'policies', (select coalesce(json_agg(json_build_object('table', tablename, 'policy', policyname, 'cmd', cmd, 'roles', roles) order by tablename, policyname), '[]')
      from pg_policies where schemaname = 'public'),
  'table_grants_to_anon_or_authenticated', (select coalesce(json_agg(json_build_object('table', table_name, 'role', grantee, 'privilege', privilege_type) order by table_name, grantee, privilege_type), '[]')
      from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','authenticated') and privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE')),
  'functions_callable_by_anon_or_authenticated', (select coalesce(json_agg(json_build_object('fn', p.proname, 'security_definer', p.prosecdef, 'anon', has_function_privilege('anon', p.oid, 'execute'), 'authenticated', has_function_privilege('authenticated', p.oid, 'execute')) order by p.proname), '[]')
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  'security_definer_without_search_path', (select coalesce(json_agg(p.proname order by p.proname), '[]') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  'public_storage_buckets', (select coalesce(json_agg(name order by name), '[]') from storage.buckets where public)
) as audit;
