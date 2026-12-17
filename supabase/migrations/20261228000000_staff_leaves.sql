-- Leave requests: staff ask for days off; the president, vice president, head of HR or the head of the
-- requester's department approves or rejects. Only the API (service role) reads or writes this table.
-- Safe to run more than once.
create table if not exists public.staff_leaves (
  id            bigint generated always as identity primary key,
  user_id       uuid not null,
  name          text not null,
  department    text,
  kind          text not null check (kind in ('sick', 'personal', 'vacation', 'other')),
  start_date    date not null,
  end_date      date not null,
  part          text not null default 'full' check (part in ('full', 'am', 'pm')),
  days          numeric(5,1) not null check (days > 0),
  reason        text not null check (char_length(reason) between 1 and 1000),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  reviewer_id   uuid,
  reviewer_name text,
  review_note   text check (review_note is null or char_length(review_note) <= 500),
  created_at    timestamptz not null default now(),
  reviewed_at   timestamptz,
  constraint staff_leaves_dates check (end_date >= start_date),
  constraint staff_leaves_half_day check (part = 'full' or start_date = end_date)
);
create index if not exists staff_leaves_user_idx on public.staff_leaves (user_id, start_date desc);
create index if not exists staff_leaves_status_idx on public.staff_leaves (status, start_date);
alter table public.staff_leaves enable row level security;
