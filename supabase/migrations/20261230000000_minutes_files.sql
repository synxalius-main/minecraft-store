-- Meeting minutes can carry summary documents (files kept in the private "staff-files" bucket).
alter table public.staff_meeting_minutes
  add column if not exists attachments jsonb not null default '[]'::jsonb;
