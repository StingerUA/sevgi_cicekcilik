-- Permit the existing local hero artwork as a carousel slide and seed it as slide 3.
alter table private.gooby_banners drop constraint if exists gooby_banner_media_kind;
alter table private.gooby_banners add constraint gooby_banner_media_kind check(
 (kind='announcement' and media_url is null) or
 (kind='image' and media_url is not null and (media_url ~ '^/media/[a-zA-Z0-9_-]+\.(jpg|png|webp)$' or media_url='/assets/hero.png')) or
 (kind='video' and media_url is not null and media_url ~ '^/media/[a-zA-Z0-9_-]+\.(mp4|webm)$')
);
insert into private.gooby_banners(id,kind,title,body,media_url,button_text,button_url,active,sort_order)
values('gooby-existing-hero','image','','','/assets/hero.png','','',true,30)
on conflict(id) do update set kind='image',title='',body='',media_url='/assets/hero.png',active=true,sort_order=30,updated_at=now();
