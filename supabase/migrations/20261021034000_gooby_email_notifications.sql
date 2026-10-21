-- Gooby transactional email queue. Sender/API remain disabled until explicitly enabled.
-- No email data is accessible to browser roles; only service_role may invoke dispatcher RPCs.
create table private.email_outbox(
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  kind text not null check(kind in ('order_received','payment_confirmed','order_shipped','order_delivered')),
  order_id uuid not null references public.orders(id) on delete cascade,
  recipient text not null,
  payload jsonb not null default '{}'::jsonb,
  state text not null default 'queued' check(state in ('queued','leased','sent','failed')),
  attempts integer not null default 0 check(attempts between 0 and 5),
  lease_until timestamptz,
  provider_id text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index email_outbox_work on private.email_outbox(state,lease_until,created_at) where state in ('queued','leased');
alter table private.email_outbox enable row level security;
revoke all on private.email_outbox from public,anon,authenticated;
grant all on private.email_outbox to service_role;

create function private.queue_order_email() returns trigger
language plpgsql security definer set search_path='' as $$
declare addr text; k text; t text;
begin
  select u.email into addr from auth.users u
  where u.id=new.user_id and u.email is not null and u.email_confirmed_at is not null;
  if addr is null then return new; end if;

  if tg_op='INSERT' then
    t:='order_received';
  elsif new.payment_status='paid' and old.payment_status is distinct from 'paid' then
    t:='payment_confirmed';
  elsif new.status='Yola çıktı' and old.status is distinct from 'Yola çıktı' then
    t:='order_shipped';
  elsif new.status='Teslim edildi' and old.status is distinct from 'Teslim edildi' then
    t:='order_delivered';
  else
    return new;
  end if;

  k:=new.id::text||':'||t;
  insert into private.email_outbox(event_key,kind,order_id,recipient,payload)
  values (k,t,new.id,addr,jsonb_build_object(
    'orderId',new.id::text,
    'total',new.total,
    'items',coalesce(new.snapshot->'items','[]'::jsonb),
    'test',new.test
  )) on conflict(event_key) do nothing;
  return new;
end $$;

create trigger gooby_order_email_events after insert or update of payment_status,status on public.orders
for each row execute function private.queue_order_email();

create function private.claim_order_emails(p_max integer default 10) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  with take as (
    select id from private.email_outbox
    where (state='queued' or (state='leased' and lease_until<now())) and attempts<5
    order by created_at,id for update skip locked limit least(greatest(p_max,1),10)
  ), claimed as (
    update private.email_outbox m
    set state='leased', attempts=m.attempts+1, lease_until=now()+interval '10 minutes'
    from take where m.id=take.id
    returning m.id,m.kind,m.recipient,m.payload
  )
  select coalesce(jsonb_agg(to_jsonb(claimed)),'[]'::jsonb) into result from claimed;
  return result;
end $$;
create function private.finish_order_email(p_id uuid,p_success boolean,p_provider_id text default null) returns void
language plpgsql security definer set search_path='' as $$
begin
  update private.email_outbox
  set state=case when p_success then 'sent' when attempts>=5 then 'failed' else 'queued' end,
      provider_id=case when p_success then left(p_provider_id,150) else provider_id end,
      sent_at=case when p_success then now() else sent_at end,
      lease_until=null
  where id=p_id and state='leased';
end $$;
create function public.gooby_email_claim(p_max integer default 10) returns jsonb
language sql security invoker set search_path='' as $$
  select private.claim_order_emails(p_max)
$$;
create function public.gooby_email_finish(p_id uuid,p_success boolean,p_provider_id text default null) returns void
language sql security invoker set search_path='' as $$
  select private.finish_order_email(p_id,p_success,p_provider_id)
$$;

revoke all on function private.queue_order_email(),private.claim_order_emails(integer),private.finish_order_email(uuid,boolean,text),public.gooby_email_claim(integer),public.gooby_email_finish(uuid,boolean,text) from public,anon,authenticated;
grant execute on function private.queue_order_email(),private.claim_order_emails(integer),private.finish_order_email(uuid,boolean,text),public.gooby_email_claim(integer),public.gooby_email_finish(uuid,boolean,text) to service_role;
