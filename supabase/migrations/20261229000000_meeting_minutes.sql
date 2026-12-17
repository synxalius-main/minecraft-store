-- Meeting minutes: one summary per meeting from the site's meeting history (staff_meetings), written by
-- the executive department (secretaries included) and readable by all staff. Only the API (service role)
-- reads or writes this table. Safe to run more than once.
create table if not exists public.staff_meeting_minutes (
  id              bigint generated always as identity primary key,
  meeting_id      bigint not null unique references public.staff_meetings(id) on delete cascade,
  summary         text not null check (char_length(summary) between 1 and 8000),
  decisions       text not null default '' check (char_length(decisions) <= 4000),
  attendees       jsonb not null default '[]'::jsonb check (jsonb_typeof(attendees) = 'array'),
  actions         jsonb not null default '[]'::jsonb check (jsonb_typeof(actions) = 'array'),
  author_id       uuid not null,
  author_name     text not null default '',
  updated_by_name text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists staff_meeting_minutes_created_idx on public.staff_meeting_minutes (created_at desc);
alter table public.staff_meeting_minutes enable row level security;
