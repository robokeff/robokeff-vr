-- תמונות ממוזערות לכרטיסים (14.12.2026)
-- thumb_sm: כתובת התמונה הקטנה (480x270). thumb_src: מאיזו תמונת שער היא נוצרה.
-- הכרטיסים משתמשים ב-thumb_sm רק כש-thumb_src שווה ל-thumbnail, אחרת בתמונה המקורית.
alter table vr_content add column if not exists thumb_sm text, add column if not exists thumb_src text;

-- בכל שינוי של תמונת השער: קוראים לפונקציה vr-thumb שתיצור עותק קטן (בלי AI, רק הקטנה).
create or replace function vr_content_thumb_job() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.thumbnail is not null and new.thumbnail is distinct from new.thumb_src then
    perform net.http_post(
      url := 'https://jgyoclrqkcblnjosxihu.supabase.co/functions/v1/vr-thumb',
      headers := jsonb_build_object('content-type', 'application/json',
        'authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpneW9jbHJxa2NibG5qb3N4aWh1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjczNTIxOTIsImV4cCI6MjA4MjkyODE5Mn0.TsyA61mtoL_361AT4L6-8tX9dhEmwrPKtfyHqRnQ0hc'),
      body := jsonb_build_object('content_id', new.id),
      timeout_milliseconds := 30000);
  end if;
  return new;
end $$;

drop trigger if exists vr_content_thumb on vr_content;
create trigger vr_content_thumb after insert or update of thumbnail on vr_content
  for each row execute function vr_content_thumb_job();
