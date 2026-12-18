-- Attendance: one row per person per day (Thailand date), with work and break periods inside it.
-- segments: [["w"|"b", startISO, endISO|null], ...]  (w = working, b = break; null end = still going)
-- Clocking in again on the same day reopens that day's row instead of adding a new one.
begin;

alter table public.staff_attendance add column if not exists work_date date;
alter table public.staff_attendance add column if not exists segments jsonb not null default '[]'::jsonb;
alter table public.staff_attendance add column if not exists on_break boolean not null default false;

update public.staff_attendance
   set work_date = (clock_in at time zone 'Asia/Bangkok')::date
 where work_date is null;

update public.staff_attendance
   set segments = jsonb_build_array(jsonb_build_array('w', clock_in, clock_out))
 where segments = '[]'::jsonb;

-- Merge days that already have several rows into the first row of that day.
create temp table att_merge on commit drop as
select user_id, work_date,
       min(id) as keep_id,
       min(clock_in) as first_in,
       case when bool_or(clock_out is null) then null else max(clock_out) end as last_out,
       jsonb_agg(segments -> 0 order by clock_in) as segs,
       left(string_agg(note, ' · ' order by clock_in) filter (where note is not null and note <> ''), 200) as notes,
       (array_agg(early_minutes order by clock_in desc))[1] as early
  from public.staff_attendance
 group by user_id, work_date
having count(*) > 1;

delete from public.staff_attendance a
 using att_merge m
 where a.user_id = m.user_id and a.work_date = m.work_date and a.id <> m.keep_id;

update public.staff_attendance a
   set segments = m.segs,
       clock_in = m.first_in,
       clock_out = m.last_out,
       note = m.notes,
       early_minutes = m.early
  from att_merge m
 where a.id = m.keep_id;

alter table public.staff_attendance alter column work_date set not null;
alter table public.staff_attendance alter column work_date set default ((now() at time zone 'Asia/Bangkok')::date);

create unique index if not exists staff_attendance_user_day on public.staff_attendance (user_id, work_date);
create index if not exists staff_attendance_work_date on public.staff_attendance (work_date desc);

alter table public.staff_attendance drop constraint if exists staff_attendance_segments_max;
alter table public.staff_attendance add constraint staff_attendance_segments_max
  check (jsonb_typeof(segments) = 'array' and jsonb_array_length(segments) <= 100);

commit;
