-- Executive department, attendance (clock in/out), work submissions and department voice rooms.
-- Accessed only by the API (service role): RLS on, no policies. Safe to run more than once.

-- Every member now belongs to a department; executives sit in the executive department.
alter table public.staff_members drop constraint if exists staff_members_department_check;
alter table public.staff_members add constraint staff_members_department_check
  check (department in ('exec', 'hr', 'game_dev'));
update public.staff_members set department = case position
    when 'president' then 'exec' when 'vice_president' then 'exec'
    when 'head_hr' then 'hr' when 'head_game_dev' then 'game_dev' end
  where position <> 'staff';

alter table public.staff_messages drop constraint if exists staff_messages_channel_check;
alter table public.staff_messages add constraint staff_messages_channel_check
  check (channel in ('general', 'executives', 'exec', 'hr', 'game_dev'));

-- Attendance: one row per shift; times come from the server.
create table if not exists public.staff_attendance (
  id        bigint generated always as identity primary key,
  user_id   uuid not null references auth.users(id) on delete cascade,
  clock_in  timestamptz not null default now(),
  clock_out timestamptz,
  note      text check (char_length(note) <= 200),
  check (clock_out is null or clock_out >= clock_in)
);
alter table public.staff_attendance enable row level security;
create unique index if not exists staff_attendance_one_open on public.staff_attendance (user_id) where clock_out is null;
create index if not exists staff_attendance_clock_in on public.staff_attendance (clock_in desc);

-- Work submissions, reviewed by the executive department.
create table if not exists public.staff_submissions (
  id          bigint generated always as identity primary key,
  user_id     uuid references auth.users(id) on delete set null,
  sender_name text not null default '',
  department  text check (department in ('exec', 'hr', 'game_dev')),
  title       text not null check (char_length(title) between 1 and 120),
  body        text not null default '' check (char_length(body) <= 4000),
  link        text check (char_length(link) <= 500),
  status      text not null default 'submitted' check (status in ('submitted', 'reviewed', 'approved', 'revise')),
  review_note text check (char_length(review_note) <= 1000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at  timestamptz not null default now()
);
alter table public.staff_submissions enable row level security;

-- Voice rooms: who is in a room (heartbeat) and WebRTC offers/answers between them.
create table if not exists public.staff_voice_peers (
  room      text not null check (room in ('exec', 'hr', 'game_dev')),
  user_id   uuid not null references auth.users(id) on delete cascade,
  name      text not null default '',
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (room, user_id)
);
alter table public.staff_voice_peers enable row level security;

create table if not exists public.staff_voice_signals (
  id         bigint generated always as identity primary key,
  room       text not null,
  from_user  uuid not null,
  to_user    uuid not null,
  kind       text not null check (kind in ('offer', 'answer')),
  payload    text not null check (char_length(payload) <= 20000),
  created_at timestamptz not null default now()
);
alter table public.staff_voice_signals enable row level security;
create index if not exists staff_voice_signals_to on public.staff_voice_signals (to_user, id);
