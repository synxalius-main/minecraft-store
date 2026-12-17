-- Company staff: positions (president down) and internal chat.
-- Accessed only by the API (service role): RLS on, no policies. Safe to run more than once.

create table if not exists public.staff_members (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  position     text not null check (position in ('president', 'vice_president', 'head_hr', 'head_game_dev', 'staff')),
  display_name text not null default '',
  avatar_url   text,
  title        text,                       -- optional extra title shown under the position
  appointed_by uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.staff_members enable row level security;

-- One person per executive seat.
create unique index if not exists staff_members_one_per_seat
  on public.staff_members (position) where position <> 'staff';

create table if not exists public.staff_messages (
  id          bigint generated always as identity primary key,
  channel     text not null check (channel in ('general', 'executives')),
  user_id     uuid references auth.users(id) on delete set null,
  sender_name text not null default '',
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now()
);
alter table public.staff_messages enable row level security;
create index if not exists staff_messages_channel_id on public.staff_messages (channel, id desc);

-- Owner/HR adds staff by email.
create or replace function public.find_user_by_email(p_email text)
returns uuid language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1
$$;
revoke all on function public.find_user_by_email(text) from public, anon, authenticated;
grant execute on function public.find_user_by_email(text) to service_role;
