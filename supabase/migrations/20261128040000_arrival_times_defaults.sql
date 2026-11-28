-- Rule 20 for families: arrival time per run without exposing teams.
-- Earliest team departure (or the run start) minus event_settings.arrival_buffer_minutes.
create or replace function public.run_arrival_times(p_event uuid)
returns table (run_id uuid, arrival time)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id,
         (coalesce((select min(t.departure_time) from public.teams t where t.run_id = r.id), r.starts_at)
           - make_interval(mins => coalesce(s.arrival_buffer_minutes, 15)))::time
  from public.runs r
  left join public.event_settings s on s.event_id = r.event_id
  where r.event_id = p_event;
$$;

revoke execute on function public.run_arrival_times(uuid) from public, anon;
grant execute on function public.run_arrival_times(uuid) to authenticated;

-- 2026 set list and announcement as starting defaults (editable in Settings).
update public.event_settings
set set_list = '[
  {"title": "Victory", "length": "2:04"},
  {"title": "St. Patrick''s Day", "length": "1:39", "optional": true},
  {"title": "Dance of Love", "length": "2:39", "optional": true},
  {"title": "Someone''s set dance", "length": "1:30", "optional": true, "note": "Nationals recallers / Worlds qualifiers only"},
  {"title": "Fiddling Around", "length": "2:30", "optional": true, "note": "Only with a fiddler on the team"},
  {"title": "Warriors", "length": "3:09"}
]'::jsonb
where set_list = '[]'::jsonb;

update public.event_settings
set announcement_template = 'Happy St. Patrick''s Day! We are the Doherty Petri School of Irish Dance, here to spread some Irish cheer! A huge shout out to {venue} for having us - we love performing here! We''re going to put on a little show for you, and afterwards we''ll pass the hat. Anything you give goes directly to these dancers to help them get to Regional, National and World competitions. We also take Venmo, Zeffy and Cash App - just scan the QR code! Thank you so much, and don''t forget to tip your servers. HAPPY SAINT PATRICK''S DAY!'
where announcement_template is null;
