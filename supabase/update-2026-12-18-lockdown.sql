-- שומר דפדפן במשקפות (18.12.2026) — לא הורץ בייצור. מריצים רק אחרי אישור של ברוך.
-- הדף של VRKeff בדפדפן המשקפת מדווח "אני גלוי" כל 8 שניות. אפליקציית VRKeff בודקת:
-- אם הדפדפן בחזית ואין דיווח טרי (25 שניות) — כנראה הילד גולש לאתר אחר, והוא מוחזר ל-VRKeff.
-- אתר שהמורה אישר ונפתח בלשונית נפרדת מקבל "החזקה" של עד 20 דקות (p_hold בשניות, עד 1800).
alter table public.vr_devices add column if not exists web_alive_at timestamptz;

create or replace function public.vr_web_alive(p_token uuid, p_hold int default 0)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if p_token is null then return; end if;
  update public.vr_devices
     set web_alive_at = greatest(coalesce(web_alive_at, now()), now() + make_interval(secs => greatest(0, least(coalesce(p_hold, 0), 1800)))),
         last_seen = now()
   where device_token = p_token;
end $$;

create or replace function public.vr_web_alive_ok(p_token uuid)
returns boolean language sql security definer set search_path to 'public' stable as $$
  select coalesce((select web_alive_at > now() - interval '25 seconds' from public.vr_devices where device_token = p_token), false);
$$;

revoke all on function public.vr_web_alive(uuid,int) from public;
revoke all on function public.vr_web_alive_ok(uuid) from public;
grant execute on function public.vr_web_alive(uuid,int) to anon, authenticated;
grant execute on function public.vr_web_alive_ok(uuid) to anon, authenticated;

-- לבחירת ברוך (שורה נפרדת): נעילת אפליקציות דולקת כברירת מחדל במשקפות חדשות,
-- ולהדליק בשתי המשקפות שבהן היא כבויה היום.
-- alter table public.vr_devices alter column app_guard set default true;
-- update public.vr_devices set app_guard = true where app_guard = false;
