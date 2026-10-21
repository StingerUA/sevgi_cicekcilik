-- Gooby marketing list and campaigns, separate from transactional outbox.
-- No recipients are imported from auth.users automatically.
create table private.marketing_subscriptions (
 user_id uuid primary key references auth.users(id) on delete cascade,
 email text not null,
 subscribed_at timestamptz not null default now(),
 source text not null default 'gooby_account_explicit_checkbox',
 revoked_at timestamptz,
 iys_verified_at timestamptz,
 iys_reference text,
 unsubscribe_token uuid not null unique default gen_random_uuid()
);
create table private.marketing_campaigns (
 id uuid primary key default gen_random_uuid(),
 created_by uuid not null references auth.users(id),
 subject text not null check(length(subject) between 4 and 140),
 message text not null check(length(message) between 10 and 2000),
 created_at timestamptz not null default now()
);
create table private.marketing_outbox (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references private.marketing_campaigns(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 state text not null default 'queued' check(state in ('queued','leased','sent','failed','suppressed')),
 attempts integer not null default 0 check(attempts between 0 and 5),
 lease_until timestamptz,
 sent_at timestamptz,
 provider_id text,
 unique(campaign_id,user_id)
);
create index marketing_pending_idx on private.marketing_outbox(state,lease_until) where state in ('queued','leased');
alter table private.marketing_subscriptions enable row level security;
alter table private.marketing_campaigns enable row level security;
alter table private.marketing_outbox enable row level security;
revoke all on private.marketing_subscriptions,private.marketing_campaigns,private.marketing_outbox from public,anon,authenticated;
grant all on private.marketing_subscriptions,private.marketing_campaigns,private.marketing_outbox to service_role;

create function private.marketing_is_owner(u uuid) returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.staff_members where user_id=u and role='owner')
$$;

create function public.gooby_marketing_consent(p_user uuid,p_consent boolean) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare addr text;
begin
 if p_user is null then raise exception 'Giriş yapın.'; end if;
 select u.email into addr from auth.users u where u.id=p_user and u.email_confirmed_at is not null;
 if addr is null then raise exception 'E-posta adresinizi doğrulayın.'; end if;
 perform private.throttle(p_user,'marketing.consent',8);
 if p_consent then
  insert into private.marketing_subscriptions(user_id,email,source)
  values(p_user,addr,'gooby_account_explicit_checkbox')
  on conflict(user_id) do update set
   email=excluded.email,
   subscribed_at=case when private.marketing_subscriptions.revoked_at is null then private.marketing_subscriptions.subscribed_at else now() end,
   revoked_at=null,
   iys_verified_at=case when private.marketing_subscriptions.revoked_at is null and private.marketing_subscriptions.email=excluded.email then private.marketing_subscriptions.iys_verified_at else null end,
   iys_reference=case when private.marketing_subscriptions.revoked_at is null and private.marketing_subscriptions.email=excluded.email then private.marketing_subscriptions.iys_reference else null end,
   unsubscribe_token=case when private.marketing_subscriptions.revoked_at is null then private.marketing_subscriptions.unsubscribe_token else gen_random_uuid() end;
 else
  update private.marketing_subscriptions set revoked_at=now(),iys_verified_at=null,iys_reference=null
  where user_id=p_user and revoked_at is null;
  update private.marketing_outbox set state='suppressed',lease_until=null
  where user_id=p_user and state in ('queued','leased');
 end if;
 return jsonb_build_object('subscribed',p_consent,'iysApproved',false);
end $$;

create function public.gooby_marketing_audience(p_owner uuid) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not private.marketing_is_owner(p_owner) then raise exception 'Yetki gerekli.'; end if;
 select jsonb_build_object(
  'subscribed',(select count(*) from private.marketing_subscriptions where revoked_at is null),
  'approved',(select count(*) from private.marketing_subscriptions where revoked_at is null and iys_verified_at is not null and iys_reference is not null),
  'contacts',(select coalesce(jsonb_agg(jsonb_build_object('email',email,'approved',iys_verified_at is not null,'userId',user_id) order by email),'[]'::jsonb)
    from (select user_id,email,iys_verified_at from private.marketing_subscriptions where revoked_at is null order by email limit 100) s)
 ) into result;
 return result;
end $$;

-- Only use this after verifying that this specific address has a valid İYS EMAIL record.
create function public.gooby_marketing_iys_approve(p_owner uuid,p_user uuid,p_reference text) returns void
 language plpgsql security definer set search_path='' as $$
begin
 if not private.marketing_is_owner(p_owner) then raise exception 'Yetki gerekli.'; end if;
 if length(trim(p_reference))<6 or length(p_reference)>120 then raise exception 'Geçerli İYS kayıt referansı gerekli.'; end if;
 update private.marketing_subscriptions
 set iys_verified_at=now(),iys_reference=trim(p_reference)
 where user_id=p_user and revoked_at is null;
 if not found then raise exception 'Etkin abonelik bulunamadı.'; end if;
 insert into private.audit(actor,event,object_id) values(p_owner,'marketing.iys_verified',p_user::text);
end $$;

create function public.gooby_marketing_launch(p_owner uuid,p_subject text,p_message text) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare campaign_id uuid; selected_count integer;
begin
 if not private.marketing_is_owner(p_owner) then raise exception 'Yetki gerekli.'; end if;
 if length(trim(p_subject)) not between 4 and 140 or length(trim(p_message)) not between 10 and 2000
  then raise exception 'Konu veya mesaj uzunluğu geçersiz.'; end if;
 perform private.throttle(p_owner,'marketing.campaign',2);
 select count(*) into selected_count from private.marketing_subscriptions s
 join auth.users u on u.id=s.user_id
 where s.revoked_at is null and s.iys_verified_at is not null and s.iys_reference is not null and u.email_confirmed_at is not null and lower(s.email)=lower(u.email);
 if selected_count>500 then raise exception 'Tek kampanya en fazla 500 alıcıya gönderilebilir.'; end if;
 insert into private.marketing_campaigns(created_by,subject,message)
 values(p_owner,trim(p_subject),trim(p_message)) returning id into campaign_id;
 insert into private.marketing_outbox(campaign_id,user_id)
 select campaign_id,s.user_id from private.marketing_subscriptions s
 join auth.users u on u.id=s.user_id
 where s.revoked_at is null and s.iys_verified_at is not null and s.iys_reference is not null and u.email_confirmed_at is not null and lower(s.email)=lower(u.email);
 insert into private.audit(actor,event,object_id) values(p_owner,'marketing.campaign_created',campaign_id::text);
 return jsonb_build_object('campaignId',campaign_id,'recipients',selected_count);
end $$;

create function public.gooby_marketing_claim(p_max integer default 10) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 with eligible as (
  select o.id from private.marketing_outbox o
  join private.marketing_subscriptions s on s.user_id=o.user_id
  join auth.users u on u.id=s.user_id
  where (o.state='queued' or (o.state='leased' and o.lease_until<now())) and o.attempts<5
  and s.revoked_at is null and s.iys_verified_at is not null and s.iys_reference is not null
  and u.email_confirmed_at is not null and lower(s.email)=lower(u.email)
  order by o.id for update of o skip locked limit least(greatest(p_max,1),10)
 ), claimed as (
  update private.marketing_outbox o
  set state='leased',lease_until=now()+interval '10 minutes',attempts=o.attempts+1
  from eligible e where o.id=e.id returning o.id,o.campaign_id,o.user_id
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',c.id,'recipient',s.email,'subject',m.subject,'message',m.message,'token',s.unsubscribe_token::text
 )),'[]'::jsonb) into result
 from claimed c join private.marketing_campaigns m on m.id=c.campaign_id
 join private.marketing_subscriptions s on s.user_id=c.user_id;
 return result;
end $$;

create function public.gooby_marketing_can_send(p_id uuid) returns boolean
 language sql security definer set search_path='' as $$
 select exists(
  select 1 from private.marketing_outbox o
  join private.marketing_subscriptions s on s.user_id=o.user_id
  join auth.users u on u.id=s.user_id
  where o.id=p_id and o.state='leased'
   and s.revoked_at is null and s.iys_verified_at is not null and s.iys_reference is not null
   and u.email_confirmed_at is not null and lower(s.email)=lower(u.email)
 )
$$;

create function public.gooby_marketing_finish(p_id uuid,p_state text,p_provider_id text default null) returns void
 language plpgsql security definer set search_path='' as $$
begin
 if p_state not in ('sent','retry','suppressed') then raise exception 'Geçersiz sonuç.'; end if;
 update private.marketing_outbox set
 state=case when p_state='sent' then 'sent' when p_state='suppressed' then 'suppressed' when attempts>=5 then 'failed' else 'queued' end,
 lease_until=null,provider_id=case when p_state='sent' then left(p_provider_id,150) else provider_id end,
 sent_at=case when p_state='sent' then now() else sent_at end
 where id=p_id and state='leased';
end $$;

create function public.gooby_marketing_unsubscribe(p_token uuid) returns boolean
 language plpgsql security definer set search_path='' as $$
declare selected_user uuid;
begin
 select user_id into selected_user from private.marketing_subscriptions where unsubscribe_token=p_token;
 if selected_user is null then return false; end if;
 update private.marketing_subscriptions set revoked_at=now(),iys_verified_at=null,iys_reference=null
 where user_id=selected_user and revoked_at is null;
 update private.marketing_outbox set state='suppressed',lease_until=null
 where user_id=selected_user and state in ('queued','leased');
 insert into private.audit(actor,event,object_id) values(selected_user,'marketing.unsubscribed',selected_user::text);
 return true;
end $$;

revoke all on function
 private.marketing_is_owner(uuid),
 public.gooby_marketing_consent(uuid,boolean),
 public.gooby_marketing_audience(uuid),
 public.gooby_marketing_iys_approve(uuid,uuid,text),
 public.gooby_marketing_launch(uuid,text,text),
 public.gooby_marketing_claim(integer),
 public.gooby_marketing_can_send(uuid),
 public.gooby_marketing_finish(uuid,text,text),
 public.gooby_marketing_unsubscribe(uuid)
 from public,anon,authenticated;
grant execute on function
 private.marketing_is_owner(uuid),
 public.gooby_marketing_consent(uuid,boolean),
 public.gooby_marketing_audience(uuid),
 public.gooby_marketing_iys_approve(uuid,uuid,text),
 public.gooby_marketing_launch(uuid,text,text),
 public.gooby_marketing_claim(integer),
 public.gooby_marketing_can_send(uuid),
 public.gooby_marketing_finish(uuid,text,text),
 public.gooby_marketing_unsubscribe(uuid)
 to service_role;

-- Account preference state must reflect unsubscribe links, not an old browser checkbox.
create function public.gooby_marketing_status(p_user uuid) returns boolean
 language sql security definer set search_path='' as $$
 select exists(select 1 from private.marketing_subscriptions
  where user_id=p_user and revoked_at is null)
$$;
revoke all on function public.gooby_marketing_status(uuid) from public,anon,authenticated;
grant execute on function public.gooby_marketing_status(uuid) to service_role;
