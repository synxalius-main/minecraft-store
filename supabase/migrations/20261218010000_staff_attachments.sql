-- Work submissions can carry files (images, videos, any file) kept in the private "staff-files" bucket.
alter table public.staff_submissions
  add column if not exists attachments jsonb not null default '[]'::jsonb;
