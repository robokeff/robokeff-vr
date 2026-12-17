-- 17.12.2026, באישור ברוך: הערות של בדיקת ההגייה (משפט שנשמע אחרת ממה שכתוב) לא פותחות התראה.
-- הן נשארות ביומן השגיאות (vr_error_log, kind='pronunciation'). כל שאר ההתראות לא השתנו.
create or replace function public.vr_error_to_alert()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare v_svc text; v_kind text; v_title text; m text := coalesce(new.message, '') || ' ' || coalesce(left(new.detail, 600), '');
begin
  if new.source = 'vr-tts' then v_svc := 'gemini_tts';
  elsif new.source in ('vr-cover', 'vr-world-images') then v_svc := 'gemini_ai';
  elsif new.source = 'vr-whatsapp' then v_svc := 'whatsapp';
  else return new; end if;
  -- הערת הגייה היא לא תקלה ולא מכסה
  if v_svc = 'gemini_tts' and (coalesce(new.kind, '') = 'pronunciation' or coalesce(new.message, '') ~* '^pronunciation:') then return new; end if;
  if m ~* '(quota|429|resource_exhausted)' then v_kind := 'quota';
  elsif m ~* '(billing|credit|payment|402|insufficient)' then v_kind := 'billing';
  else v_kind := 'error'; end if;
  v_title := case v_svc
    when 'gemini_tts' then case v_kind when 'quota' then 'נגמרה המכסה של שירות הקריינות (Gemini TTS)' when 'billing' then 'בעיית חיוב בשירות הקריינות (Google)' else 'שגיאה בשירות הקריינות' end
    when 'gemini_ai' then case v_kind when 'quota' then 'נגמרה המכסה של יצירת התמונות (Gemini)' when 'billing' then 'בעיית חיוב ביצירת התמונות (Google)' else 'שגיאה ביצירת תמונות AI' end
    else case v_kind when 'billing' then 'בעיית חיוב או חבילה בוואטסאפ (Green API)' else 'שליחת הודעות וואטסאפ נכשלת' end end;
  perform vr_alert_raise(v_svc, v_kind, v_title, left(new.message, 300));
  return new;
end $function$;

-- שחזור (הגרסה הקודמת): אותה פונקציה בלי השורה "הערת הגייה היא לא תקלה ולא מכסה".
