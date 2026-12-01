-- עדכון: פרופילים + בקשות הצטרפות. להדביק ב-Supabase → SQL Editor → Run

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
