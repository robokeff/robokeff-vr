-- RoboKeff VR: שיעורים במבנה סצנות (נוצרו ב-AI או הוזנו ידנית)
-- טיוטות נשמרות לבית ספר; שיעור כללי (school_id null) מפרסם רק מנהל-על.
create table if not exists public.vr_scene_lessons (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.vr_schools(id) on delete cascade,  -- null = שיעור כללי
  title text not null,
  grade text,
  subject text,
  duration_min int,
  data jsonb not null,                      -- השיעור המלא בפורמט הסצנות
  status text not null default 'draft' check (status in ('draft','published')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.vr_scene_lessons enable row level security;

drop policy if exists scene_lessons_read on public.vr_scene_lessons;
drop policy if exists scene_lessons_write on public.vr_scene_lessons;
create policy scene_lessons_read on public.vr_scene_lessons for select
  using (vr_is_super()
         or school_id = vr_my_school()
         or (school_id is null and status = 'published'));
create policy scene_lessons_write on public.vr_scene_lessons for all
  using (vr_is_super() or (school_id is not null and school_id = vr_my_school()))
  with check (vr_is_super() or (school_id is not null and school_id = vr_my_school()));
