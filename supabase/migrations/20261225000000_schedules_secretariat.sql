-- 1) The secretariat becomes a department of the central group (led by the head secretary, who keeps
--    their executive-department seat), with its own staff, interns, chat room and voice room.
-- 2) Weekly work timetables set by the executive department; clock-ins record lateness against them.
-- Safe to run more than once.

alter table public.staff_members drop constraint if exists staff_members_department_check;
alter table public.staff_members add constraint staff_members_department_check
  check (department in ('exec', 'hr', 'story', 'creative', 'marketing', 'arts', 'build', 'game_dev', 'video', 'secretary', 'stp', 'audit'));
alter table public.staff_applications drop constraint if exists staff_applications_department_check;
alter table public.staff_applications add constraint staff_applications_department_check
  check (department in ('exec', 'hr', 'story', 'creative', 'marketing', 'arts', 'build', 'game_dev', 'video', 'secretary', 'stp', 'audit'));
alter table public.staff_submissions drop constraint if exists staff_submissions_department_check;
alter table public.staff_submissions add constraint staff_submissions_department_check
  check (department in ('exec', 'hr', 'story', 'creative', 'marketing', 'arts', 'build', 'game_dev', 'video', 'secretary', 'stp', 'audit'));
alter table public.staff_messages drop constraint if exists staff_messages_channel_check;
alter table public.staff_messages add constraint staff_messages_channel_check
  check (channel in ('general', 'executives', 'exec', 'hr', 'story', 'creative', 'marketing', 'arts', 'build', 'game_dev', 'video', 'secretary', 'stp', 'audit'));
alter table public.staff_voice_peers drop constraint if exists staff_voice_peers_room_check;
alter table public.staff_voice_peers add constraint staff_voice_peers_room_check
  check (room in ('general', 'meeting', 'exec', 'hr', 'story', 'creative', 'marketing', 'arts', 'build', 'game_dev', 'video', 'secretary', 'stp', 'audit'));

-- Timetables: target is 'all', 'dept:<department>' or 'user:<uuid>'.
-- days: {"1": {"start": "09:00", "end": "17:00"}, ...} keyed by weekday (0 = Sunday); a missing day is a day off.
create table if not exists public.staff_schedules (
  target          text primary key check (target ~ '^(all|dept:[a-z_]+|user:[0-9a-f-]{36})$'),
  days            jsonb not null default '{}'::jsonb,
  grace_min       integer not null default 10 check (grace_min between 0 and 120),
  updated_by      uuid,
  updated_by_name text,
  updated_at      timestamptz not null default now()
);
alter table public.staff_schedules enable row level security;

-- Each shift keeps the timetable it was worked against.
alter table public.staff_attendance add column if not exists sched_start text;
alter table public.staff_attendance add column if not exists sched_end text;
alter table public.staff_attendance add column if not exists late_minutes integer;
alter table public.staff_attendance add column if not exists early_minutes integer;
