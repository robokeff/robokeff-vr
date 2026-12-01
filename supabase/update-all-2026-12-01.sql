create table if not exists public.vr_content_profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  created_at timestamptz not null default now()
);
create table if not exists public.vr_profile_content (
  profile_id uuid not null references public.vr_content_profiles(id) on delete cascade,
  content_id uuid not null references public.vr_content(id) on delete cascade,
  primary key (profile_id, content_id)
);
create table if not exists public.vr_school_profiles (
  school_id uuid not null references public.vr_schools(id) on delete cascade,
  profile_id uuid not null references public.vr_content_profiles(id) on delete cascade,
  primary key (school_id, profile_id)
);
alter table public.vr_content_profiles enable row level security;
alter table public.vr_profile_content enable row level security;
alter table public.vr_school_profiles enable row level security;
create or replace function public.vr_profile_visible(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select vr_is_super() or exists(select 1 from vr_school_profiles where profile_id = p and school_id = vr_my_school());
$$;
drop policy if exists cp_read on public.vr_content_profiles;
drop policy if exists cp_write on public.vr_content_profiles;
create policy cp_read on public.vr_content_profiles for select using (vr_profile_visible(id));
create policy cp_write on public.vr_content_profiles for all using (vr_is_super()) with check (vr_is_super());
drop policy if exists pc_read on public.vr_profile_content;
drop policy if exists pc_write on public.vr_profile_content;
create policy pc_read on public.vr_profile_content for select using (vr_profile_visible(profile_id));
create policy pc_write on public.vr_profile_content for all using (vr_is_super()) with check (vr_is_super());
drop policy if exists sp_read on public.vr_school_profiles;
drop policy if exists sp_write on public.vr_school_profiles;
create policy sp_read on public.vr_school_profiles for select using (vr_is_super() or school_id = vr_my_school());
create policy sp_write on public.vr_school_profiles for all using (vr_is_super()) with check (vr_is_super());
create or replace function public.vr_school_allowed(p_school uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select content_id from vr_school_content where school_id = p_school
  union
  select pc.content_id from vr_profile_content pc
    join vr_school_profiles sp on sp.profile_id = pc.profile_id
   where sp.school_id = p_school;
$$;
revoke execute on function public.vr_school_allowed(uuid) from public, anon, authenticated;
create or replace function public.vr_device_sync(
  p_token uuid, p_battery int default null,
  p_content_id uuid default null, p_title text default null)
returns json language plpgsql security definer set search_path = public as $$
declare d vr_devices;
begin
  update vr_devices
     set last_seen = now(), battery = coalesce(p_battery, battery),
         current_content_id = p_content_id, current_title = p_title
   where device_token = p_token
   returning * into d;
  if d.id is null then raise exception 'unpaired'; end if;
  return json_build_object(
    'device', json_build_object('id', d.id, 'name', d.name, 'classroom', d.classroom,
                                'locked', d.locked, 'kiosk_pin', d.kiosk_pin),
    'school', (select json_build_object('id', s.id, 'name', s.name) from vr_schools s where s.id = d.school_id),
    'content', coalesce((
        select json_agg(c order by c.title) from vr_content c
         where c.id in (select vr_school_allowed(d.school_id))), '[]'::json),
    'commands', coalesce((
        select json_agg(cm order by cm.id)
          from vr_commands cm where cm.device_id = d.id and cm.acked_at is null), '[]'::json)
  );
end $$;
create table if not exists public.vr_join_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  role_title text,
  school_name text not null,
  city text,
  phone text,
  email text,
  headsets int,
  message text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  handled_by uuid
);
alter table public.vr_join_requests enable row level security;
drop policy if exists jr_super on public.vr_join_requests;
create policy jr_super on public.vr_join_requests for all using (vr_is_super()) with check (vr_is_super());
create or replace function public.vr_submit_join(
  p_full_name text, p_role text, p_school text, p_city text,
  p_phone text, p_email text, p_headsets int, p_message text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(p_full_name), '') = '' or coalesce(trim(p_school), '') = '' then
    raise exception 'יש למלא שם ובית ספר';
  end if;
  if coalesce(trim(p_phone), '') = '' and coalesce(trim(p_email), '') = '' then
    raise exception 'יש להשאיר טלפון או אימייל';
  end if;
  if (select count(*) from vr_join_requests where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'התקבלו יותר מדי בקשות. נסו שוב מאוחר יותר';
  end if;
  insert into vr_join_requests(full_name, role_title, school_name, city, phone, email, headsets, message)
  values (left(trim(p_full_name), 100), left(p_role, 60), left(trim(p_school), 150), left(p_city, 80),
          left(p_phone, 30), left(p_email, 120), least(greatest(coalesce(p_headsets, 0), 0), 10000), left(p_message, 1000));
end $$;
grant execute on function public.vr_submit_join(text, text, text, text, text, text, int, text) to anon, authenticated;
alter table public.vr_content add column if not exists category text;
create table if not exists public.vr_lessons (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.vr_schools(id) on delete cascade,   -- null = שיעור כללי של רובוכיף
  name text not null,
  description text,
  steps uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.vr_lessons enable row level security;
drop policy if exists lessons_read on public.vr_lessons;
drop policy if exists lessons_write on public.vr_lessons;
create policy lessons_read on public.vr_lessons for select
  using (vr_is_super() or school_id is null or school_id = vr_my_school());
create policy lessons_write on public.vr_lessons for all
  using (vr_is_super() or (school_id is not null and school_id = vr_my_school()))
  with check (vr_is_super() or (school_id is not null and school_id = vr_my_school()));
create table if not exists public.vr_activity (
  id bigint generated always as identity primary key,
  device_id uuid not null references public.vr_devices(id) on delete cascade,
  school_id uuid not null references public.vr_schools(id) on delete cascade,
  content_id uuid,
  title text,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists vr_activity_school_idx on public.vr_activity(school_id, started_at);
create index if not exists vr_activity_open_idx on public.vr_activity(device_id) where ended_at is null;
alter table public.vr_activity enable row level security;
drop policy if exists activity_read on public.vr_activity;
create policy activity_read on public.vr_activity for select using (vr_is_super() or school_id = vr_my_school());
create table if not exists public.vr_quiz_results (
  id bigint generated always as identity primary key,
  device_id uuid not null references public.vr_devices(id) on delete cascade,
  school_id uuid not null references public.vr_schools(id) on delete cascade,
  content_id uuid,
  title text,
  correct int not null,
  total int not null,
  created_at timestamptz not null default now()
);
create index if not exists vr_quiz_school_idx on public.vr_quiz_results(school_id, created_at);
alter table public.vr_quiz_results enable row level security;
drop policy if exists quiz_read on public.vr_quiz_results;
create policy quiz_read on public.vr_quiz_results for select using (vr_is_super() or school_id = vr_my_school());
alter table public.vr_devices add column if not exists last_quiz text;
create or replace function public.vr_device_report(p_token uuid, p_content_id uuid, p_title text, p_correct int, p_total int)
returns void language plpgsql security definer set search_path = public as $$
declare d vr_devices;
begin
  select * into d from vr_devices where device_token = p_token;
  if d.id is null then raise exception 'unpaired'; end if;
  if p_total < 1 or p_total > 500 or p_correct < 0 or p_correct > p_total then raise exception 'נתונים לא תקינים'; end if;
  -- אותו סבב חידון (בעשר הדקות האחרונות) מתעדכן במקום להוסיף שורה חדשה
  update vr_quiz_results set correct = p_correct, total = p_total, created_at = now()
   where id = (select id from vr_quiz_results where device_id = d.id and content_id is not distinct from p_content_id
                 and created_at > now() - interval '10 minutes' and total < p_total order by id desc limit 1);
  if not found then
    insert into vr_quiz_results(device_id, school_id, content_id, title, correct, total)
    values (d.id, d.school_id, p_content_id, left(p_title, 150), p_correct, p_total);
  end if;
  update vr_devices set last_quiz = p_correct || '/' || p_total where id = d.id;
end $$;
grant execute on function public.vr_device_report(uuid, uuid, text, int, int) to anon, authenticated;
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
    -- התוכן השתנה: סוגרים את הקודם ופותחים חדש
    update vr_activity set ended_at = now() where device_id = d.id and ended_at is null;
    if p_content_id is not null then
      insert into vr_activity(device_id, school_id, content_id, title) values (d.id, d.school_id, p_content_id, left(p_title, 150));
    end if;
  elsif p_content_id is not null and not exists(select 1 from vr_activity where device_id = d.id and ended_at is null) then
    -- המשקפת חזרה אחרי ניתוק באותו תוכן
    insert into vr_activity(device_id, school_id, content_id, title) values (d.id, d.school_id, p_content_id, left(p_title, 150));
  end if;
  return json_build_object(
    'device', json_build_object('id', d.id, 'name', d.name, 'classroom', d.classroom,
                                'locked', d.locked, 'kiosk_pin', d.kiosk_pin),
    'school', (select json_build_object('id', s.id, 'name', s.name) from vr_schools s where s.id = d.school_id),
    'content', coalesce((
        select json_agg(c order by c.category nulls last, c.title) from vr_content c
         where c.id in (select vr_school_allowed(d.school_id))), '[]'::json),
    'commands', coalesce((
        select json_agg(cm order by cm.id)
          from vr_commands cm where cm.device_id = d.id and cm.acked_at is null), '[]'::json)
  );
end $$;
create or replace function public.vr_close_stale_activity() returns void
language sql security definer set search_path = public as $$
  update vr_activity a set ended_at = d.last_seen
    from vr_devices d
   where a.device_id = d.id and a.ended_at is null and d.last_seen < now() - interval '2 minutes';
$$;
grant execute on function public.vr_close_stale_activity() to authenticated;

alter table public.vr_join_requests add column if not exists notified_at timestamptz;
