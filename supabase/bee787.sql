-- Optional deployment for the named school. No global device grants.
do $$
declare
  school uuid;
  world_id uuid := '78700000-0000-4000-8000-000000000787';
begin
  select id into strict school from public.vr_schools
    where trim(name) in ('המנחיל','בית הספר המנחיל','בית ספר המנחיל') and trim(city)='רמת גן';
  insert into public.vr_content(id,school_id,title,type,url,thumbnail,category,description)
  values(world_id,school,'בעקבות הדבורה','webxr','builtin:bee787','games/bee787/cover.jpg','מדע','המובילים 787 · המנחיל, רמת גן')
  on conflict(id) do nothing;
  if not exists(select 1 from public.vr_content where id=world_id and school_id=school and url='builtin:bee787') then
    raise exception 'Existing id belongs to another school or content item';
  end if;
  insert into public.vr_school_content(school_id,content_id) values(school,world_id) on conflict do nothing;
end $$;
