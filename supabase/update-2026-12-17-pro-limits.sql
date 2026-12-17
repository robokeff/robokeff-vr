-- החשבון שודרג לתוכנית Pro של Supabase (17.12.2026): מד השימוש וההתראות לפי 8GB מסד ו-100GB אחסון
CREATE OR REPLACE FUNCTION public.vr_usage_check()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'storage'
AS $function$
declare v_db numeric; v_st numeric; v_tts numeric; v_dbl numeric := 8192; v_stl numeric := 102400;
begin
  if not vr_is_super() then raise exception 'רק מנהל-על'; end if;
  v_db := round(pg_database_size(current_database()) / 1048576.0, 1);
  select round(coalesce(sum((metadata->>'size')::bigint), 0) / 1048576.0, 1) into v_st from storage.objects;
  select round(coalesce(sum((metadata->>'size')::bigint), 0) / 1048576.0, 1) into v_tts from storage.objects where bucket_id = 'vr-tts';
  if v_db >= v_dbl * 0.8 then perform vr_alert_raise('supabase_db', 'quota', format('מסד הנתונים מתמלא: %s MB מתוך %s MB', v_db, v_dbl)); end if;
  if v_st >= v_stl * 0.8 then perform vr_alert_raise('supabase_storage', 'quota', format('האחסון מתמלא: %s MB מתוך %s MB', v_st, v_stl)); end if;
  return jsonb_build_object('db_mb', v_db, 'db_limit', v_dbl, 'storage_mb', v_st, 'storage_limit', v_stl, 'tts_mb', v_tts);
end $function$;
update public.vr_alerts set resolved_at = now() where service in ('supabase_storage','supabase_db') and resolved_at is null;
