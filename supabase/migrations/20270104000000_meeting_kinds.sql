-- Two kinds of meeting: 'staff' (staff only, as before) and 'server' (open to staff and players, shown on
-- the home page), and an optional link to the room where it happens (for example a Discord voice channel).
-- Existing meetings become staff meetings. Safe to run more than once.
alter table public.staff_meetings add column if not exists kind text not null default 'staff';
alter table public.staff_meetings add column if not exists join_url text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'staff_meetings_kind_check') then
    alter table public.staff_meetings add constraint staff_meetings_kind_check check (kind in ('staff', 'server'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'staff_meetings_join_url_check') then
    alter table public.staff_meetings add constraint staff_meetings_join_url_check
      check (join_url is null or (join_url like 'https://%' and char_length(join_url) <= 500));
  end if;
end $$;
create index if not exists staff_meetings_kind_idx on public.staff_meetings (kind, status, starts_at);
