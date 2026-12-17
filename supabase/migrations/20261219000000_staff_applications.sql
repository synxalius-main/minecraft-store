-- Staff job applications: anyone signed in applies to a department; HR and executives review.
-- Accessed only through the API (service role); RLS on with no policies.
create table if not exists public.staff_applications (
  id            bigserial primary key,
  user_id       uuid not null references auth.users (id) on delete cascade,
  department    text not null check (department in ('exec', 'hr', 'game_dev')),
  display_name  text not null,
  full_name     text not null,
  age           int check (age between 10 and 99),
  discord       text,
  ign           text,
  experience    text not null default '',
  motivation    text not null default '',
  availability  text not null default '',
  links         text not null default '',
  status        text not null default 'pending' check (status in ('pending', 'interview', 'accepted', 'rejected', 'withdrawn')),
  review_note   text,
  reviewed_by   uuid,
  reviewer_name text,
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists staff_applications_status_idx on public.staff_applications (status, created_at desc);
create index if not exists staff_applications_user_idx on public.staff_applications (user_id, created_at desc);
-- One open application per person at a time.
create unique index if not exists staff_applications_one_open
  on public.staff_applications (user_id) where status in ('pending', 'interview');
alter table public.staff_applications enable row level security;
