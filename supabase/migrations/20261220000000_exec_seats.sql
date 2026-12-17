-- Executive seats from the Worlex Group org chart (two vice presidents, STP, CFO, head secretary),
-- applications for a specific position, and lookup of a user by Discord ID.
alter table public.staff_members drop constraint if exists staff_members_position_check;
alter table public.staff_members add constraint staff_members_position_check
  check (position in ('president', 'vice_president', 'vice_president_right', 'head_stp', 'cfo', 'head_secretary',
                      'head_hr', 'head_game_dev', 'staff'));

alter table public.staff_applications add column if not exists position text not null default 'staff';
alter table public.staff_applications drop constraint if exists staff_applications_position_check;
alter table public.staff_applications add constraint staff_applications_position_check
  check (position in ('vice_president', 'vice_president_right', 'head_stp', 'cfo', 'head_secretary',
                      'head_hr', 'head_game_dev', 'staff'));

create or replace function public.find_user_by_discord(p_id text)
returns uuid language sql stable security definer set search_path = public, auth as $$
  select user_id from auth.identities where provider = 'discord' and provider_id = trim(p_id) limit 1
$$;
revoke all on function public.find_user_by_discord(text) from public, anon, authenticated;
grant execute on function public.find_user_by_discord(text) to service_role;
