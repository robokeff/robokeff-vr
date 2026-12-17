-- חלון הגדרות במשקפת (17.12.2026): כשהתלמיד או המורה לוחצים "הגדרת גבולות ואזור עבודה",
-- נעילת האפליקציות של VRKeff מאפשרת את הגדרות Meta למשך כמה דקות (ברירת מחדל 10, עד 15).
alter table public.vr_devices add column if not exists settings_until timestamptz;

create or replace function public.vr_settings_open(p_token uuid, p_minutes int default 10)
returns timestamptz language plpgsql security definer set search_path to 'public' as $$
declare v timestamptz;
begin
  if p_token is null then return null; end if;
  update public.vr_devices
     set settings_until = now() + make_interval(mins => greatest(1, least(coalesce(p_minutes,10), 15))), last_seen = now()
   where device_token = p_token
   returning settings_until into v;
  return v;
end $$;

create or replace function public.vr_settings_ok(p_token uuid)
returns boolean language sql security definer set search_path to 'public' stable as $$
  select coalesce((select settings_until > now() from public.vr_devices where device_token = p_token), false);
$$;

revoke all on function public.vr_settings_open(uuid,int) from public;
revoke all on function public.vr_settings_ok(uuid) from public;
grant execute on function public.vr_settings_open(uuid,int) to anon, authenticated;
grant execute on function public.vr_settings_ok(uuid) to anon, authenticated;

-- פקודה חדשה: עדכון אפליקציית VRKeff מרחוק (כפתור "📲 עדכון האפליקציה בכל המשקפות")
alter table public.vr_commands drop constraint vr_commands_type_check;
alter table public.vr_commands add constraint vr_commands_type_check check (type = any (array['open','home','lock','unlock','reload','message','identify','apps_open','apps_lock','app_update']));
