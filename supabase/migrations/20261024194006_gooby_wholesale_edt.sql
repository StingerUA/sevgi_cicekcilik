-- Gooby EDT wholesale. Retail and wholesale share each variant's stock.
-- Business identities and tier prices are private; only service RPCs can read them.
create table private.wholesale_accounts (
 user_id uuid primary key references auth.users(id) on delete cascade,
 profile jsonb not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')),
 revision integer not null default 1,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table private.wholesale_prices (
 product_id text not null, variant_id text not null, enabled boolean not null default false,
 minimum integer not null check(minimum between 1 and 1000000),
 step integer not null check(step between 1 and 1000000), tiers jsonb not null,
 primary key(product_id,variant_id),
 foreign key(product_id,variant_id) references public.variants(product_id,id)
);
alter table private.wholesale_accounts enable row level security;
alter table private.wholesale_prices enable row level security;
revoke all on private.wholesale_accounts,private.wholesale_prices from public,anon,authenticated;
grant all on private.wholesale_accounts,private.wholesale_prices to service_role;
alter table public.orders add column channel text not null default 'retail' check(channel in ('retail','wholesale'));
alter table public.orders drop constraint orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check check(payment_status in ('pending','paid','review','failed','expired','refund_pending','refunded','awaiting_transfer'));
create index orders_channel_created on public.orders(channel,created_at desc,id desc);
alter policy public_products on public.products using(published and coalesce((data->>'retailEnabled')::boolean,true));

create or replace function private.order_view(o public.orders) returns jsonb language sql stable set search_path='' as $$
 select o.snapshot || jsonb_build_object('id',o.id,'createdAt',o.created_at,'status',o.status,'paymentStatus',o.payment_status,'test',o.test,'expiresAt',o.expires_at,'channel',o.channel)
$$;

create function private.wholesale_snapshot(u uuid,admin_scope boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare r text:=private.role_for(u); account jsonb; accounts jsonb:='[]'; products jsonb:='[]';
begin
 if admin_scope and r is null then raise exception 'Yönetim yetkisi gerekiyor.'; end if;
 select jsonb_build_object('userId',a.user_id,'profile',a.profile,'status',a.status,'revision',a.revision,'createdAt',a.created_at,'updatedAt',a.updated_at) into account from private.wholesale_accounts a where a.user_id=u;
 if (admin_scope and r in ('owner','manager','catalog')) or account->>'status'='approved' then
  select coalesce(jsonb_agg(x),'[]') into products from (
   select p.data||jsonb_build_object('id',p.id,'published',p.published,'revision',p.revision,'variants',(
    select jsonb_agg(jsonb_build_object('id',v.id,'label',v.label,'price',v.price,'stock',v.stock,'wholesale',jsonb_build_object('enabled',w.enabled,'minimum',w.minimum,'step',w.step,'tiers',w.tiers)) order by v.id)
    from public.variants v join private.wholesale_prices w on w.product_id=v.product_id and w.variant_id=v.id
    where v.product_id=p.id and v.active and w.enabled
   )) x from public.products p where p.published and exists(select 1 from private.wholesale_prices w join public.variants v on v.product_id=w.product_id and v.id=w.variant_id where w.product_id=p.id and w.enabled and v.active)
   order by p.updated_at desc limit 1000
  ) q;
 end if;
 if admin_scope and r in ('owner','manager') then
  select coalesce(jsonb_agg(x),'[]') into accounts from (
   select jsonb_build_object('userId',a.user_id,'profile',a.profile,'status',a.status,'revision',a.revision,'createdAt',a.created_at,'updatedAt',a.updated_at,'email',au.email) x
   from private.wholesale_accounts a join auth.users au on au.id=a.user_id order by (a.status='pending') desc,a.updated_at desc limit 1000
  ) q;
 end if;
 return jsonb_build_object('account',account,'accounts',accounts,'products',products);
end $$;

alter function private.snapshot(uuid,boolean) rename to snapshot_before_wholesale;
create function private.snapshot(u uuid,admin_scope boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; products jsonb;
begin
 result:=private.snapshot_before_wholesale(u,admin_scope);
 if admin_scope then
  select coalesce(jsonb_agg(p||jsonb_build_object('variants',(
   select jsonb_agg(v||case when w.product_id is null then '{}'::jsonb else jsonb_build_object('wholesale',jsonb_build_object('enabled',w.enabled,'minimum',w.minimum,'step',w.step,'tiers',w.tiers)) end order by ord)
   from jsonb_array_elements(p->'variants') with ordinality a(v,ord)
   left join private.wholesale_prices w on w.product_id=p->>'id' and w.variant_id=v->>'id'
  ))),'[]') into products from jsonb_array_elements(result->'products') p;
 else
  select coalesce(jsonb_agg(p),'[]') into products from jsonb_array_elements(result->'products') p where coalesce((p->>'retailEnabled')::boolean,true);
 end if;
 return jsonb_set(result,'{products}',products)||jsonb_build_object('wholesale',private.wholesale_snapshot(u,admin_scope));
end $$;
-- Rebind the wrapper after renaming the implementation (SQL functions may keep OIDs).
create or replace function public.gooby_snapshot(p_user uuid,p_admin boolean default false) returns jsonb language sql security invoker set search_path='' as $$select private.snapshot(p_user,p_admin)$$;

alter function private.command(uuid,text,jsonb) rename to command_before_wholesale;
create function private.command(u uuid,a text,d jsonb) returns void language plpgsql security definer set search_path='' as $$
declare r text:=private.role_for(u); v jsonb; w jsonb; t jsonb; last_min integer; last_price integer; ac private.wholesale_accounts; o public.orders; current_retail boolean;
begin
 if u is null or not exists(select 1 from auth.users where id=u) then raise exception 'Giriş yapın.'; end if;
 if a='product.save' then
  select coalesce((data->>'retailEnabled')::boolean,true) into current_retail from public.products where id=d->>'id';
  d:=d||jsonb_build_object('retailEnabled',coalesce((d->>'retailEnabled')::boolean,current_retail,true));
  perform private.command_before_wholesale(u,a,d);
  for v in select value from jsonb_array_elements(d->'variants') loop
   if not (v ? 'wholesale') then continue; end if;
   w:=v->'wholesale';
   if (w->>'minimum')::numeric<>(w->>'minimum')::integer or (w->>'minimum')::integer not between 1 and 1000000 or (w->>'step')::numeric<>(w->>'step')::integer or (w->>'step')::integer not between 1 and 1000000 then raise exception 'Geçersiz toptan miktar.'; end if;
   if jsonb_typeof(w->'tiers')<>'array' or jsonb_array_length(w->'tiers')>20 then raise exception 'Geçersiz fiyat kademesi.'; end if;
   if (w->>'enabled')::boolean then
    last_min:=0; last_price:=100000000;
    if jsonb_array_length(w->'tiers')=0 then raise exception 'En az bir toptan fiyat gerekli.'; end if;
    for t in select value from jsonb_array_elements(w->'tiers') order by (value->>'minQuantity')::numeric loop
     if (t->>'minQuantity')::numeric<>(t->>'minQuantity')::integer or (t->>'minQuantity')::integer not between 1 and 1000000 or (t->>'minQuantity')::integer<=last_min or ((t->>'minQuantity')::integer-(w->>'minimum')::integer)%(w->>'step')::integer<>0 or (t->>'price')::numeric<>(t->>'price')::integer or (t->>'price')::integer not between 1 and last_price then raise exception 'Fiyat kademelerini kontrol edin.'; end if;
     if last_min=0 and (t->>'minQuantity')::integer<>(w->>'minimum')::integer then raise exception 'İlk kademe minimum miktardan başlamalı.'; end if;
     last_min:=(t->>'minQuantity')::integer;last_price:=(t->>'price')::integer;
    end loop;
   end if;
   insert into private.wholesale_prices(product_id,variant_id,enabled,minimum,step,tiers) values(d->>'id',v->>'id',(w->>'enabled')::boolean,(w->>'minimum')::integer,(w->>'step')::integer,w->'tiers')
   on conflict(product_id,variant_id) do update set enabled=excluded.enabled,minimum=excluded.minimum,step=excluded.step,tiers=excluded.tiers;
  end loop;
  delete from private.wholesale_prices w where w.product_id=d->>'id' and not exists(select 1 from public.variants v where v.product_id=w.product_id and v.id=w.variant_id and v.active);
 elsif a='wholesale.apply' then
  perform private.throttle(u,'wholesale.apply',5);
  -- Serialize first applications as well as edits; lock in checkout's order.
  insert into public.customers(user_id) values(u) on conflict do nothing;
  perform 1 from public.customers where user_id=u for update;
  select * into ac from private.wholesale_accounts where user_id=u for update;
  if coalesce(ac.revision,0)<>coalesce((d->>'revision')::integer,-1) then raise exception 'Başvuru değişti. Sayfayı yenileyin.'; end if;
  if length(trim(d->'profile'->>'companyName'))<2 or d->'profile'->>'taxNumber' !~ '^\d{10,11}$' or d->'profile'->>'businessType' not in ('restaurant','cafe','hotel','catering','other') then raise exception 'İşletme bilgilerini kontrol edin.'; end if;
  insert into private.wholesale_accounts(user_id,profile) values(u,d->'profile') on conflict(user_id) do update set profile=excluded.profile,status='pending',revision=private.wholesale_accounts.revision+1,updated_at=now();
  insert into private.audit(actor,event,object_id) values(u,a,u::text);
 elsif a='wholesale.review' then
  if r is null or r not in ('owner','manager') then raise exception 'Yönetici yetkisi gerekiyor.'; end if;
  if d->>'status' not in ('approved','rejected','suspended') then raise exception 'Geçersiz başvuru durumu.'; end if;
  update private.wholesale_accounts set status=d->>'status',revision=revision+1,updated_at=now() where user_id=(d->>'userId')::uuid and revision=(d->>'revision')::integer;
  if not found then raise exception 'Başvuru değişti. Sayfayı yenileyin.'; end if;
  insert into private.audit(actor,event,object_id) values(u,a||'.'||(d->>'status'),d->>'userId');
 elsif a='wholesale.payment.confirm' then
  if r is null or r not in ('owner','manager') then raise exception 'Yönetici yetkisi gerekiyor.'; end if;
  if length(trim(d->>'reference'))<6 then raise exception 'Ödeme kayıt referansı gerekli.'; end if;
  select * into o from public.orders where id=(d->>'id')::uuid for update;
  if not found or o.channel<>'wholesale' or o.stock_released or o.status='İptal edildi' then raise exception 'Bu sipariş için havale onaylanamaz.'; end if;
  if o.payment_status='paid' then return; end if;
  if o.payment_status<>'awaiting_transfer' then raise exception 'Bu ödeme durumu değiştirilemez.'; end if;
  update public.orders set payment_status='paid' where id=o.id;
  update private.payments set init_state='ready',details=details||jsonb_build_object('method','bank_transfer','reference',d->>'reference','confirmedBy',u,'confirmedAt',now()),updated_at=now() where order_id=o.id;
  insert into private.audit(actor,event,object_id) values(u,a,o.id::text);
 else
  perform private.command_before_wholesale(u,a,d);
 end if;
end $$;
create or replace function public.gooby_command(p_user uuid,p_action text,p_data jsonb) returns void language sql security invoker set search_path='' as $$select private.command(p_user,p_action,p_data)$$;

create or replace function private.reserve(u uuid,k uuid,d jsonb,is_test boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.orders; item jsonb; v record; s jsonb; address jsonb; coupon jsonb; items jsonb:='[]'; subtotal integer:=0; discount integer:=0; delivery integer; total integer; customer jsonb; old_payment private.payments;
begin
 if u is null then raise exception 'Giriş yapın.'; end if;
 insert into public.customers(user_id) values(u) on conflict do nothing;
 select data into customer from public.customers where user_id=u for update;
 select * into o from public.orders where user_id=u and idempotency_key=k;
 if found then
  if o.request<>d or o.test<>is_test then raise exception 'Bu istek anahtarı farklı bir sepet için kullanıldı.'; end if;
  select * into old_payment from private.payments where order_id=o.id;
  return jsonb_build_object('created',false,'order',private.order_view(o),'checkoutUrl',old_payment.checkout_url,'initState',old_payment.init_state);
 end if;
 perform private.throttle(u,'checkout',5);
 if (select count(*) from public.orders where user_id=u and payment_status in ('pending','review') and not stock_released)>=3 then raise exception 'Bekleyen ödemelerinizi tamamlayın veya sona ermesini bekleyin.'; end if;
 if jsonb_typeof(d->'cart')<>'array' or jsonb_array_length(d->'cart') not between 1 and 50 then raise exception 'Geçersiz sepet.'; end if;
 if (select count(distinct (value->>'productId',value->>'variantId')) from jsonb_array_elements(d->'cart'))<>jsonb_array_length(d->'cart') then raise exception 'Tekrarlanan sepet satırı.'; end if;
 select data into s from public.shop_settings where id for share;
 select value into address from jsonb_array_elements(customer->'addresses') where value->>'id'=d->>'addressId';
 if address is null or not ((s->'districts') ? (address->>'district')) then raise exception 'Teslimat adresini kontrol edin.'; end if;
 perform 1 from public.products where id in(select value->>'productId' from jsonb_array_elements(d->'cart')) order by id for update;
 for item in select value from jsonb_array_elements(d->'cart') order by value->>'productId',value->>'variantId' loop
  if (item->>'quantity')::integer not between 1 and 100 or (item->>'quantity')::numeric<>(item->>'quantity')::integer then raise exception 'Geçersiz adet.'; end if;
  select vv.*,p.data,p.published into v from public.variants vv join public.products p on p.id=vv.product_id where vv.product_id=item->>'productId' and vv.id=item->>'variantId' and vv.active for update of vv;
  if not found or not v.published or not coalesce((v.data->>'retailEnabled')::boolean,true) or v.stock<(item->>'quantity')::integer then raise exception 'Stok değişti. Sepetinizi yenileyin.'; end if;
  subtotal:=subtotal+v.price*(item->>'quantity')::integer;
  items:=items||jsonb_build_array(jsonb_build_object('productId',v.product_id,'variantId',v.id,'name',v.data->>'name','unit',v.label,'price',v.price,'quantity',(item->>'quantity')::integer,'image',v.data->'images'->>0));
  update public.variants set stock=stock-(item->>'quantity')::integer where product_id=v.product_id and id=v.id;
  update public.products set revision=revision+1 where id=v.product_id;
 end loop;
 if subtotal<(s->>'minimum')::integer then raise exception 'Minimum sepet tutarına ulaşılmadı.'; end if;
 if coalesce(d->>'coupon','')<>'' then
  select data into coupon from public.campaigns where code=upper(d->>'coupon') and (data->>'active')::boolean;
  if coupon is null or subtotal<(coupon->>'min')::integer then raise exception 'İndirim kodu bu sepette geçerli değil.'; end if;
  if coalesce((coupon->>'firstOrderOnly')::boolean,false) and exists(select 1 from public.orders where user_id=u and payment_status in ('pending','review','paid','refund_pending','refunded')) then raise exception 'Kod yalnızca ilk sipariş için geçerlidir.'; end if;
  discount:=least(subtotal,(coupon->>'amount')::integer);
 end if;
 delivery:=case when subtotal-discount>=(s->>'freeOver')::integer then 0 else (s->>'fee')::integer end;
 total:=subtotal-discount+delivery;
 if total<>(d->>'expectedTotal')::integer then raise exception 'Fiyat değişti. Sepetinizi yenileyip tekrar onaylayın.'; end if;
 insert into public.orders(user_id,idempotency_key,request,total,test,snapshot) values(u,k,d,total,is_test,jsonb_build_object('items',items,'subtotal',subtotal,'discount',discount,'delivery',delivery,'total',total,'address',address,'note',d->>'note','leaveAtDoor',d->'leaveAtDoor','noBell',d->'noBell')) returning * into o;
 insert into private.payments(order_id) values(o.id);
 return jsonb_build_object('created',true,'order',private.order_view(o));
end $$;


create function private.reserve_wholesale(u uuid,k uuid,d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.orders; customer jsonb; ac private.wholesale_accounts; s jsonb; address jsonb; item jsonb; v record; w private.wholesale_prices; unit_price integer; qty integer; items jsonb:='[]'; subtotal bigint:=0; delivery integer; total bigint;
begin
 if u is null then raise exception 'Giriş yapın.'; end if;
 insert into public.customers(user_id) values(u) on conflict do nothing;
 select data into customer from public.customers where user_id=u for update;
 select * into o from public.orders where user_id=u and idempotency_key=k;
 if found then
  if o.request<>d or o.channel<>'wholesale' then raise exception 'Bu istek anahtarı farklı bir sepet için kullanıldı.'; end if;
  return jsonb_build_object('created',false,'order',private.order_view(o));
 end if;
 select * into ac from private.wholesale_accounts where user_id=u for share;
 if not found or ac.status<>'approved' then raise exception 'Toptan alışveriş için onaylı işletme hesabı gerekiyor.'; end if;
 perform private.throttle(u,'checkout',5);
 if (select count(*) from public.orders where user_id=u and payment_status in ('pending','review','awaiting_transfer') and not stock_released)>=3 then raise exception 'Bekleyen siparişlerinizi tamamlayın veya mağazayla iletişime geçin.'; end if;
 if jsonb_typeof(d->'cart')<>'array' or jsonb_array_length(d->'cart') not between 1 and 50 then raise exception 'Geçersiz sepet.'; end if;
 if (select count(distinct(value->>'productId',value->>'variantId')) from jsonb_array_elements(d->'cart'))<>jsonb_array_length(d->'cart') then raise exception 'Tekrarlanan sepet satırı.'; end if;
 select data into s from public.shop_settings where id for share;
 select value into address from jsonb_array_elements(customer->'addresses') where value->>'id'=d->>'addressId';
 if address is null or not ((s->'districts') ? (address->>'district')) then raise exception 'Teslimat adresini kontrol edin.'; end if;
 perform 1 from public.products where id in(select value->>'productId' from jsonb_array_elements(d->'cart')) order by id for update;
 for item in select value from jsonb_array_elements(d->'cart') order by value->>'productId',value->>'variantId' loop
  qty:=(item->>'quantity')::integer;
  if qty not between 1 and 1000000 or (item->>'quantity')::numeric<>qty then raise exception 'Geçersiz miktar.'; end if;
  select vv.*,p.data,p.published into v from public.variants vv join public.products p on p.id=vv.product_id where vv.product_id=item->>'productId' and vv.id=item->>'variantId' and vv.active for update of vv;
  if not found or not v.published or v.stock<qty then raise exception 'Stok değişti. Sepetinizi yenileyin.'; end if;
  select * into w from private.wholesale_prices where product_id=v.product_id and variant_id=v.id;
  if not found or not w.enabled or qty<w.minimum or (qty-w.minimum)%w.step<>0 then raise exception 'Minimum toptan miktarı ve sipariş adımını kontrol edin.'; end if;
  select (value->>'price')::integer into unit_price from jsonb_array_elements(w.tiers) where (value->>'minQuantity')::integer<=qty order by (value->>'minQuantity')::integer desc limit 1;
  if unit_price is null or unit_price<=0 then raise exception 'Toptan fiyat tanımlı değil.'; end if;
  subtotal:=subtotal+unit_price::bigint*qty;
  if subtotal>100000000 then raise exception 'Sipariş tutarı üst sınırı aşıldı. Mağazayla iletişime geçin.'; end if;
  items:=items||jsonb_build_array(jsonb_build_object('productId',v.product_id,'variantId',v.id,'name',v.data->>'name','unit',v.label,'price',unit_price,'quantity',qty,'image',v.data->'images'->>0));
  update public.variants set stock=stock-qty where product_id=v.product_id and id=v.id;
  update public.products set revision=revision+1 where id=v.product_id;
 end loop;
 if subtotal<(s->>'minimum')::integer then raise exception 'Minimum sepet tutarına ulaşılmadı.'; end if;
 delivery:=case when subtotal>=(s->>'freeOver')::integer then 0 else (s->>'fee')::integer end;
 total:=subtotal+delivery;
 if total>100000000 or total<>(d->>'expectedTotal')::bigint then raise exception 'Fiyat değişti. Sepetinizi yenileyip tekrar onaylayın.'; end if;
 insert into public.orders(user_id,idempotency_key,request,total,test,channel,payment_status,snapshot) values(u,k,d,total::integer,false,'wholesale','awaiting_transfer',jsonb_build_object('items',items,'subtotal',subtotal,'discount',0,'delivery',delivery,'total',total,'address',address,'business',ac.profile,'note',d->>'note','leaveAtDoor',false,'noBell',false,'paymentMethod','bank_transfer')) returning * into o;
 insert into private.payments(order_id,init_state,details) values(o.id,'ready','{"method":"bank_transfer"}');
 return jsonb_build_object('created',true,'order',private.order_view(o));
end $$;
create function public.gooby_wholesale_reserve(p_user uuid,p_key uuid,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.reserve_wholesale(p_user,p_key,p_data)$$;
revoke all on function public.gooby_wholesale_reserve(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.gooby_wholesale_reserve(uuid,uuid,jsonb) to service_role;
revoke all on all functions in schema private from public,anon,authenticated;
grant execute on all functions in schema private to service_role;
