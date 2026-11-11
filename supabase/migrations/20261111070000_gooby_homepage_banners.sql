-- Homepage banners and announcements, managed by owner/manager staff.
create table if not exists private.gooby_banners (
 id text primary key check(id ~ '^[a-zA-Z0-9_-]{1,100}$'),
 kind text not null check(kind in ('announcement','image','video')),
 title text not null default '' check(char_length(title)<=150),
 body text not null default '' check(char_length(body)<=1000),
 media_url text,
 button_text text not null default '' check(char_length(button_text)<=60),
 button_url text not null default '' check(char_length(button_url)<=500),
 active boolean not null default true,
 sort_order integer not null default 0,
 starts_at timestamptz,
 ends_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint gooby_banner_media_kind check(
  (kind='announcement' and media_url is null) or
  (kind='image' and media_url is not null and media_url ~ '^/media/[a-zA-Z0-9_-]+\.(jpg|png|webp)$') or
  (kind='video' and media_url is not null and media_url ~ '^/media/[a-zA-Z0-9_-]+\.(mp4|webm)$')
 )
);
revoke all on private.gooby_banners from public,anon,authenticated;
grant all on private.gooby_banners to service_role;
create or replace function public.gooby_banners(p_user uuid,p_admin boolean,p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r text:=private.role_for(p_user); row_data jsonb; item_id text;
begin
 if p_action='list' then
  if p_admin then
   if r not in ('owner','manager') or r is null then raise exception 'Yönetim yetkisi gerekiyor.'; end if;
   select coalesce(jsonb_agg(to_jsonb(b) order by b.sort_order,b.created_at desc),'[]'::jsonb) into row_data from private.gooby_banners b;
  else
   select coalesce(jsonb_agg(to_jsonb(b) order by b.sort_order,b.created_at desc),'[]'::jsonb) into row_data from private.gooby_banners b where b.active and (b.starts_at is null or b.starts_at<=now()) and (b.ends_at is null or b.ends_at>now());
  end if;
  return row_data;
 end if;
 if r not in ('owner','manager') or r is null then raise exception 'Yönetim yetkisi gerekiyor.'; end if;
 if p_action='delete' then
  item_id:=p_data->>'id'; delete from private.gooby_banners where id=item_id; return jsonb_build_object('ok',true);
 elsif p_action='save' then
  insert into private.gooby_banners as b(id,kind,title,body,media_url,button_text,button_url,active,sort_order,starts_at,ends_at,updated_at)
  values(p_data->>'id',p_data->>'kind',coalesce(p_data->>'title',''),coalesce(p_data->>'body',''),nullif(p_data->>'media_url',''),coalesce(p_data->>'button_text',''),coalesce(p_data->>'button_url',''),coalesce((p_data->>'active')::boolean,true),coalesce((p_data->>'sort_order')::integer,0),nullif(p_data->>'starts_at','')::timestamptz,nullif(p_data->>'ends_at','')::timestamptz,now())
  on conflict(id) do update set kind=excluded.kind,title=excluded.title,body=excluded.body,media_url=excluded.media_url,button_text=excluded.button_text,button_url=excluded.button_url,active=excluded.active,sort_order=excluded.sort_order,starts_at=excluded.starts_at,ends_at=excluded.ends_at,updated_at=now()
  returning to_jsonb(b.*) into row_data;
  return row_data;
 end if;
 raise exception 'Geçersiz işlem.';
end $$;
revoke all on function public.gooby_banners(uuid,boolean,text,jsonb) from public,anon,authenticated;
grant execute on function public.gooby_banners(uuid,boolean,text,jsonb) to service_role;
