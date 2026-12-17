-- New Worlex Group structure: chairman, executive vice president, the executive department's seats
-- (head secretary, private secretary to the chairman, head of STP), left wing / right wing / central departments
-- each with a head, staff and interns. Safe to run more than once.

-- Seats that no longer exist: the CFO's duties move to the private secretary; a second vice president becomes
-- executive-department staff (the executive vice president seat is single).
alter table public.staff_members drop constraint if exists staff_members_position_check;
alter table public.staff_applications drop constraint if exists staff_applications_position_check;
update public.staff_members set position = 'private_secretary', department = null
  where position = 'cfo' and not exists (select 1 from public.staff_members where position = 'private_secretary');
update public.staff_members set position = 'staff', department = 'exec' where position in ('cfo', 'vice_president_right');
update public.staff_applications set position = 'private_secretary' where position = 'cfo';
update public.staff_applications set position = 'vice_president' where position = 'vice_president_right';

alter table public.staff_members add constraint staff_members_position_check
  check (position in ('president', 'vice_president', 'head_secretary', 'private_secretary', 'head_stp',
                      'head_hr', 'head_story', 'head_creative', 'head_marketing', 'head_arts',
                      'head_build', 'head_game_dev', 'head_video', 'head_audit', 'staff', 'intern'));
alter table public.staff_applications add constraint staff_applications_position_check
  check (position in ('vice_president', 'head_secretary', 'private_secretary', 'head_stp',
                      'head_hr', 'head_story', 'head_creative', 'head_marketing', 'head_arts',
                      'head_build', 'head_game_dev', 'head_video', 'head_audit', 'staff', 'intern'));

-- One person per seat; staff and interns are many per department.
drop index if exists public.staff_members_one_per_seat;
create unique index staff_members_one_per_seat on public.staff_members (position) where position not in ('staff', 'intern');

-- Departments (exec + 5 left wing + 3 right wing + 2 central units).
alter table public.staff_members drop constraint if exists staff_members_department_check;
alter table public.staff_members add constraint staff_members_department_check
  check (department in ('exec', 'hr', 'story', 'creative', 'marketing', 'arts', 'build', 'game_dev', 'video', 'stp', 'audit'));
alter table public.staff_applications drop constraint if exists staff_applications_department_check;
alter table public.staff_applications add constraint staff_applications_department_check
  check (department in ('exec', 'hr', 'story', 'creative', 'marketing', 'arts', 'build', 'game_dev', 'video', 'stp', 'audit'));
alter table public.staff_submissions drop constraint if exists staff_submissions_department_check;
alter table public.staff_submissions add constraint staff_submissions_department_check
  check (department in ('exec', 'hr', 'story', 'creative', 'marketing', 'arts', 'build', 'game_dev', 'video', 'stp', 'audit'));

-- A chat room and a voice room per department.
alter table public.staff_messages drop constraint if exists staff_messages_channel_check;
alter table public.staff_messages add constraint staff_messages_channel_check
  check (channel in ('general', 'executives', 'exec', 'hr', 'story', 'creative', 'marketing', 'arts', 'build', 'game_dev', 'video', 'stp', 'audit'));
alter table public.staff_voice_peers drop constraint if exists staff_voice_peers_room_check;
alter table public.staff_voice_peers add constraint staff_voice_peers_room_check
  check (room in ('general', 'meeting', 'exec', 'hr', 'story', 'creative', 'marketing', 'arts', 'build', 'game_dev', 'video', 'stp', 'audit'));
