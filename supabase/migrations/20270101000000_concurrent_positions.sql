-- Concurrent positions (ตำแหน่งควบ): besides their main seat in staff_members, a staff member may hold extra
-- positions. Each extra seat gives the rights of that position. The president's seat is never an extra.
-- A single seat (every position but staff and intern) belongs to one person across both tables.
-- Only the API (service role) reads or writes this table. Safe to run more than once.
create table if not exists public.staff_extra_positions (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.staff_members(user_id) on delete cascade,
  position     text not null check (position in ('vice_president', 'vice_president_right', 'head_secretary', 'private_secretary', 'head_stp',
                                                 'head_hr', 'head_story', 'head_creative', 'head_marketing', 'head_arts',
                                                 'head_build', 'head_game_dev', 'head_video', 'head_audit', 'staff', 'intern')),
  department   text check (department is null or department in ('exec', 'hr', 'story', 'creative', 'marketing', 'arts', 'build', 'game_dev', 'video', 'secretary', 'stp', 'audit')),
  appointed_by uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);
alter table public.staff_extra_positions enable row level security;
create index if not exists staff_extra_positions_user_idx on public.staff_extra_positions (user_id);
create unique index if not exists staff_extra_positions_one_per_seat
  on public.staff_extra_positions (position) where position not in ('staff', 'intern');
create unique index if not exists staff_extra_positions_no_repeat
  on public.staff_extra_positions (user_id, position, coalesce(department, ''));

-- A single seat held as someone's main position cannot be another person's extra, and the other way round.
create or replace function public.staff_seat_check() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.position in ('staff', 'intern') then return new; end if;
  if tg_table_name = 'staff_members' then
    if exists (select 1 from public.staff_extra_positions e where e.position = new.position and e.user_id <> new.user_id) then
      raise exception 'SEAT_TAKEN' using errcode = '23505';
    end if;
  elsif exists (select 1 from public.staff_members m where m.position = new.position and m.user_id <> new.user_id) then
    raise exception 'SEAT_TAKEN' using errcode = '23505';
  end if;
  return new;
end $$;
drop trigger if exists staff_members_seat_check on public.staff_members;
create trigger staff_members_seat_check before insert or update of position on public.staff_members
  for each row execute function public.staff_seat_check();
drop trigger if exists staff_extra_positions_seat_check on public.staff_extra_positions;
create trigger staff_extra_positions_seat_check before insert or update of position on public.staff_extra_positions
  for each row execute function public.staff_seat_check();

-- Let the API see the new table right away.
notify pgrst, 'reload schema';
