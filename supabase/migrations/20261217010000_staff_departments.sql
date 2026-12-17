-- Departments for staff and department chat rooms.
alter table public.staff_members
  add column if not exists department text check (department in ('hr', 'game_dev'));

alter table public.staff_messages drop constraint if exists staff_messages_channel_check;
alter table public.staff_messages add constraint staff_messages_channel_check
  check (channel in ('general', 'executives', 'hr', 'game_dev'));
