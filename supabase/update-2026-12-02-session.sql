-- הגבלת זמן רצוף למשקפת (בדקות; null = ללא הגבלה)
alter table public.vr_devices add column if not exists session_minutes int check (session_minutes is null or session_minutes between 1 and 240);

create or replace function public.vr_device_sync(
  p_token uuid, p_battery int default null,
  p_content_id uuid default null, p_title text default null)
returns json language plpgsql security definer set search_path = public as $$
declare d vr_devices; prev uuid;
begin
  select current_content_id into prev from vr_devices where device_token = p_token;
  update vr_devices
     set last_seen = now(), battery = coalesce(p_battery, battery),
         current_content_id = p_content_id, current_title = p_title
   where device_token = p_token
   returning * into d;
  if d.id is null then raise exception 'unpaired'; end if;
  if prev is distinct from p_content_id then
    update vr_activity set ended_at = now() where device_id = d.id and ended_at is null;
    if p_content_id is not null then
      insert into vr_activity(device_id, school_id, content_id, title) values (d.id, d.school_id, p_content_id, left(p_title, 150));
    end if;
  elsif p_content_id is not null and not exists(select 1 from vr_activity where device_id = d.id and ended_at is null) then
    insert into vr_activity(device_id, school_id, content_id, title) values (d.id, d.school_id, p_content_id, left(p_title, 150));
  end if;
  return json_build_object(
    'device', json_build_object('id', d.id, 'name', d.name, 'classroom', d.classroom,
                                'locked', d.locked, 'kiosk_pin', d.kiosk_pin, 'session_minutes', d.session_minutes),
    'school', (select json_build_object('id', s.id, 'name', s.name) from vr_schools s where s.id = d.school_id),
    'content', coalesce((
        select json_agg(c order by c.category nulls last, c.title) from vr_content c
         where c.id in (select vr_school_allowed(d.school_id))), '[]'::json),
    'commands', coalesce((
        select json_agg(cm order by cm.id)
          from vr_commands cm where cm.device_id = d.id and cm.acked_at is null), '[]'::json)
  );
end $$;
grant execute on function public.vr_device_sync(uuid, int, uuid, text) to anon, authenticated;
