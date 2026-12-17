-- Two vice presidents: "vice_president" runs the left wing, the new "vice_president_right" the right wing.
alter table public.staff_members drop constraint if exists staff_members_position_check;
alter table public.staff_members add constraint staff_members_position_check
  check (position in ('president', 'vice_president', 'vice_president_right', 'head_secretary', 'private_secretary', 'head_stp',
                      'head_hr', 'head_story', 'head_creative', 'head_marketing', 'head_arts',
                      'head_build', 'head_game_dev', 'head_video', 'head_audit', 'staff', 'intern'));
alter table public.staff_applications drop constraint if exists staff_applications_position_check;
alter table public.staff_applications add constraint staff_applications_position_check
  check (position in ('vice_president', 'vice_president_right', 'head_secretary', 'private_secretary', 'head_stp',
                      'head_hr', 'head_story', 'head_creative', 'head_marketing', 'head_arts',
                      'head_build', 'head_game_dev', 'head_video', 'head_audit', 'staff', 'intern'));
