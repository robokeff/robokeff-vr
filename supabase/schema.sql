-- =====================================================================
--  RoboKeff VR Control — מערכת מבוקרת תכנים לבתי ספר
--  להריץ פעם אחת ב-Supabase → SQL Editor
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- טבלאות ----------

create table if not exists public.vr_schools (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  city        text,
  created_at  timestamptz not null default now()
);

-- מנהלים: super_admin רואה הכול, school_admin רואה רק את בית הספר שלו
create table if not exists public.vr_profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text,
  full_name  text,
  pin_hash   text,                                  -- קוד כניסה בן 4 ספרות (מוצפן)
  active     boolean not null default true,
  role       text not null default 'pending' check (role in ('super_admin','school_admin','pending')),
  school_id  uuid references public.vr_schools(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.vr_devices (
  id                 uuid primary key default gen_random_uuid(),
  school_id          uuid not null references public.vr_schools(id) on delete cascade,
  name               text not null,
  classroom          text,
  pairing_code       text unique,                       -- קוד חד-פעמי לצימוד המשקפת
  device_token       uuid unique,                       -- נוצר בצימוד; מזהה סודי של המכשיר
  kiosk_pin          text not null default '1234',      -- PIN ליציאה מנעילה במשקפת
  locked             boolean not null default false,
  last_seen          timestamptz,
  battery            int,
  current_content_id uuid,
  current_title      text,
  user_agent         text,
  serial             text,                              -- מספר סידורי של Meta (לא חובה)
  created_at         timestamptz not null default now()
);

-- school_id = null → תוכן כללי מספריית רובוכיף (רק super_admin עורך)
create table if not exists public.vr_content (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid references public.vr_schools(id) on delete cascade,
  title      text not null,
  type       text not null check (type in ('link','robokeff','webxr','image360','video360','video','pdf')),
  url        text not null,
  thumbnail  text,
  description text,
  open_mode  text not null default 'embed' check (open_mode in ('embed','window')),
  created_at timestamptz not null default now()
);

-- אילו תכנים מאושרים לאיזה בית ספר (רשימה לבנה)
create table if not exists public.vr_school_content (
  school_id  uuid not null references public.vr_schools(id) on delete cascade,
  content_id uuid not null references public.vr_content(id) on delete cascade,
  primary key (school_id, content_id)
);

create table if not exists public.vr_commands (
  id         bigint generated always as identity primary key,
  device_id  uuid not null references public.vr_devices(id) on delete cascade,
  type       text not null check (type in ('open','home','lock','unlock','reload','message','identify')),
  payload    jsonb not null default '{}'::jsonb,
  issued_by  uuid default auth.uid(),
  created_at timestamptz not null default now(),
  acked_at   timestamptz
);
create index if not exists vr_commands_pending_idx on public.vr_commands(device_id) where acked_at is null;

-- ---------- פרופיל אוטומטי לכל משתמש חדש ----------
create or replace function public.vr_handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.vr_profiles(user_id, email) values (new.id, new.email)
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists vr_on_auth_user_created on auth.users;
create trigger vr_on_auth_user_created after insert on auth.users
  for each row execute function public.vr_handle_new_user();

-- ---------- פונקציות עזר להרשאות ----------
create or replace function public.vr_is_super() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from vr_profiles where user_id = auth.uid() and role = 'super_admin');
$$;

create or replace function public.vr_my_school() returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from vr_profiles where user_id = auth.uid() and role = 'school_admin';
$$;

-- ---------- RLS ----------
alter table public.vr_schools        enable row level security;
alter table public.vr_profiles       enable row level security;
alter table public.vr_devices        enable row level security;
alter table public.vr_content        enable row level security;
alter table public.vr_school_content enable row level security;
alter table public.vr_commands       enable row level security;

drop policy if exists schools_read  on public.vr_schools;
drop policy if exists schools_write on public.vr_schools;
create policy schools_read  on public.vr_schools for select using (vr_is_super() or id = vr_my_school());
create policy schools_write on public.vr_schools for all    using (vr_is_super()) with check (vr_is_super());

drop policy if exists profiles_read  on public.vr_profiles;
drop policy if exists profiles_write on public.vr_profiles;
create policy profiles_read  on public.vr_profiles for select using (user_id = auth.uid() or vr_is_super());
create policy profiles_write on public.vr_profiles for update using (vr_is_super()) with check (vr_is_super());

drop policy if exists devices_all on public.vr_devices;
create policy devices_all on public.vr_devices for all
  using (vr_is_super() or school_id = vr_my_school())
  with check (vr_is_super() or school_id = vr_my_school());

drop policy if exists content_read  on public.vr_content;
drop policy if exists content_write on public.vr_content;
create policy content_read  on public.vr_content for select
  using (vr_is_super() or school_id is null or school_id = vr_my_school());
create policy content_write on public.vr_content for all
  using (vr_is_super() or (school_id is not null and school_id = vr_my_school()))
  with check (vr_is_super() or (school_id is not null and school_id = vr_my_school()));

drop policy if exists sc_all on public.vr_school_content;
create policy sc_all on public.vr_school_content for all
  using (vr_is_super() or school_id = vr_my_school())
  with check (vr_is_super() or school_id = vr_my_school());

drop policy if exists commands_all on public.vr_commands;
create policy commands_all on public.vr_commands for all
  using (vr_is_super() or exists(select 1 from vr_devices d where d.id = device_id and d.school_id = vr_my_school()))
  with check (vr_is_super() or exists(select 1 from vr_devices d where d.id = device_id and d.school_id = vr_my_school()));

-- ---------- API למשקפות (בלי התחברות, רק עם device_token) ----------

-- צימוד: המשקפת שולחת קוד, מקבלת token. הקוד נמחק אחרי שימוש.
create or replace function public.vr_device_pair(p_code text, p_user_agent text default null)
returns json language plpgsql security definer set search_path = public as $$
declare d vr_devices;
begin
  update vr_devices
     set device_token = gen_random_uuid(), pairing_code = null,
         last_seen = now(), user_agent = p_user_agent
   where pairing_code = upper(trim(p_code))
   returning * into d;
  if d.id is null then raise exception 'קוד צימוד לא תקין'; end if;
  return json_build_object('token', d.device_token, 'device_id', d.id);
end $$;

-- דופק + משיכת מצב: מעדכן סטטוס, מחזיר תכנים מאושרים ופקודות ממתינות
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
        select json_agg(c order by c.title)
          from vr_content c join vr_school_content sc on sc.content_id = c.id
         where sc.school_id = d.school_id), '[]'::json),
    'commands', coalesce((
        select json_agg(cm order by cm.id)
          from vr_commands cm where cm.device_id = d.id and cm.acked_at is null), '[]'::json)
  );
end $$;

create or replace function public.vr_device_ack(p_token uuid, p_ids bigint[])
returns void language plpgsql security definer set search_path = public as $$
declare d_id uuid; v_last text;
begin
  select id into d_id from vr_devices where device_token = p_token;
  if d_id is null then raise exception 'unpaired'; end if;
  update vr_commands set acked_at = now() where device_id = d_id and id = any(p_ids);
  -- מצב נעילה נשמר על המכשיר כדי לשרוד הפעלה מחדש
  select type into v_last from vr_commands
   where device_id = d_id and id = any(p_ids) and type in ('lock','unlock')
   order by id desc limit 1;
  if v_last is not null then update vr_devices set locked = (v_last = 'lock') where id = d_id; end if;
end $$;

grant execute on function public.vr_device_pair(text, text)              to anon, authenticated;
grant execute on function public.vr_device_sync(uuid, int, uuid, text)   to anon, authenticated;
grant execute on function public.vr_device_ack(uuid, bigint[])            to anon, authenticated;

-- Realtime ללוח הבקרה
do $$ begin
  alter publication supabase_realtime add table public.vr_devices;
exception when others then null; end $$;

-- =====================================================================
--  מנהל-על ראשון: אחרי שיש משתמש ב-auth.users, להגדיר לו תפקיד וקוד:
--  update public.vr_profiles set role = 'super_admin' where user_id = '<USER_ID>';
--  select public.vr_set_pin('<USER_ID>', '1234');
-- =====================================================================


-- ---------- כניסה עם קוד בן 4 ספרות ----------
-- הקוד לא נחשף ללקוח: הרשאת קריאה רק לעמודות הגלויות
revoke select, insert, update, delete on public.vr_profiles from anon, authenticated;
grant select (user_id, email, full_name, role, school_id, active, created_at) on public.vr_profiles to authenticated;

create table if not exists public.vr_login_attempts (
  id bigint generated always as identity primary key,
  ip text not null,
  ok boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists vr_login_attempts_ip_idx on public.vr_login_attempts(ip, created_at);
alter table public.vr_login_attempts enable row level security;

create or replace function public.vr_pin_lookup(p_pin text) returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select user_id from vr_profiles
   where active and pin_hash is not null and pin_hash = extensions.crypt(p_pin, pin_hash) limit 1;
$$;

create or replace function public.vr_set_pin(p_user uuid, p_pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_pin !~ '^[0-9]{4}$' then raise exception 'הקוד חייב להיות 4 ספרות'; end if;
  if exists(select 1 from vr_profiles where user_id <> p_user and pin_hash is not null
            and pin_hash = extensions.crypt(p_pin, pin_hash)) then
    raise exception 'הקוד כבר בשימוש אצל משתמש אחר';
  end if;
  update vr_profiles set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')) where user_id = p_user;
end $$;

revoke execute on function public.vr_pin_lookup(text) from public, anon, authenticated;
revoke execute on function public.vr_set_pin(uuid, text) from public, anon, authenticated;
grant execute on function public.vr_pin_lookup(text) to service_role;
grant execute on function public.vr_set_pin(uuid, text) to service_role;

-- ---------- פרופילים (חבילות תוכן) ----------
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

-- תכנים מותרים לבית ספר = מהפרופילים שלו + תוספות ישירות
create or replace function public.vr_school_allowed(p_school uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select content_id from vr_school_content where school_id = p_school
  union
  select pc.content_id from vr_profile_content pc
    join vr_school_profiles sp on sp.profile_id = pc.profile_id
   where sp.school_id = p_school;
$$;
revoke execute on function public.vr_school_allowed(uuid) from public, anon, authenticated;

-- המשקפת מקבלת את התכנים מהפרופילים ומהתוספות הישירות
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

-- ---------- בקשות הצטרפות מדף הנחיתה ----------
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

-- כל אחד יכול להגיש בקשה (בלי התחברות), רק מנהל-על יכול לקרוא אותן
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

-- קטגוריה לכל תוכן (למסך הבית של המשקפת)
alter table public.vr_content add column if not exists category text;

-- ---------- שיעורים מוכנים ----------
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

-- ---------- דוח פעילות: כמה זמן כל משקפת הייתה בכל תוכן ----------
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

-- ---------- תוצאות חידונים מהמשקפות ----------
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

-- המשקפת מדווחת תוצאת חידון (שומרים רק את התוצאה האחרונה לכל סבב)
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

-- הדופק של המשקפת: גם רושם פעילות כשהתוכן הפתוח משתנה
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

-- פעילות פתוחה של משקפת שהתנתקה נסגרת לפי הפעם האחרונה שנראתה
create or replace function public.vr_close_stale_activity() returns void
language sql security definer set search_path = public as $$
  update vr_activity a set ended_at = d.last_seen
    from vr_devices d
   where a.device_id = d.id and a.ended_at is null and d.last_seen < now() - interval '2 minutes';
$$;
grant execute on function public.vr_close_stale_activity() to authenticated;

alter table public.vr_join_requests add column if not exists notified_at timestamptz;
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

-- 2026-12-07: עולמות שנוצרים במערכת (type 'world'), הנתונים נשמרים בעמודה world
alter table public.vr_content add column if not exists world jsonb;
alter table public.vr_content drop constraint if exists vr_content_type_check;
-- Storage bucket ציבורי לקריינות: vr-tts (audio/mpeg, audio/wav)
-- Edge functions: vr-tts (Gemini TTS, GEMINI_API_KEY), vr-world-ai (Gemini, GEMINI_API_KEY)
