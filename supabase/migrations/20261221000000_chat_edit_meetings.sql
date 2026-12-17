-- Chat: edit and delete messages (soft delete keeps the row so other clients learn about it while polling).
alter table public.staff_messages add column if not exists edited_at  timestamptz;
alter table public.staff_messages add column if not exists deleted_at timestamptz;
alter table public.staff_messages add column if not exists updated_at timestamptz not null default now();
alter table public.staff_messages drop constraint if exists staff_messages_body_check;
alter table public.staff_messages add constraint staff_messages_body_check check (char_length(body) <= 2000);
create index if not exists staff_messages_channel_updated on public.staff_messages (channel, updated_at);

-- Voice: a room for every staff member, and the meeting room.
alter table public.staff_voice_peers drop constraint if exists staff_voice_peers_room_check;
alter table public.staff_voice_peers add constraint staff_voice_peers_room_check
  check (room in ('general', 'meeting', 'exec', 'hr', 'game_dev'));

-- Meetings: opened by the executive department, scheduled or started right away; every staff member is notified.
create table if not exists public.staff_meetings (
  id              bigint generated always as identity primary key,
  title           text not null check (char_length(title) between 1 and 120),
  agenda          text not null check (char_length(agenda) between 1 and 4000),
  starts_at       timestamptz not null,
  status          text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended', 'cancelled')),
  created_by      uuid not null references auth.users(id) on delete cascade,
  creator_name    text not null default '',
  created_at      timestamptz not null default now(),
  started_at      timestamptz,
  ended_at        timestamptz,
  remind_notified boolean not null default false,
  start_notified  boolean not null default false
);
create index if not exists staff_meetings_status_starts on public.staff_meetings (status, starts_at);
alter table public.staff_meetings enable row level security;
