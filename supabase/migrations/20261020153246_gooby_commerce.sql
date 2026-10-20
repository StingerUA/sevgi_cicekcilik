-- Gooby only. All money is integer kuruş. Never run this against City Guide.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;
create table public.staff_members(user_id uuid primary key references auth.users(id) on delete cascade, role text not null check(role in ('owner','manager','catalog','fulfilment')));
create table public.customers(user_id uuid primary key references auth.users(id) on delete cascade, data jsonb not null default '{"profile":{"name":"","phone":""},"addresses":[],"favorites":[],"preferences":{"email":false,"push":false,"sms":false,"theme":"light"}}', updated_at timestamptz not null default now());
create table public.products(id text primary key, data jsonb not null, published boolean not null default false, revision integer not null default 1, updated_at timestamptz not null default now());
create table public.variants(product_id text not null references public.products(id), id text not null, label text not null, price integer not null check(price>0 and price<=100000000), old_price integer check(old_price>price), stock integer not null check(stock>=0 and stock<=1000000), active boolean not null default true, primary key(product_id,id));
create table public.campaigns(id text primary key,data jsonb not null,code text unique not null);
create table public.shop_settings(id boolean primary key default true check(id), data jsonb not null, revision integer not null default 1);
insert into public.shop_settings(data) values ('{"fee":4900,"minimum":20000,"freeOver":100000,"districts":["Efeler","İncirliova"]}');
create table public.orders(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id), idempotency_key uuid not null, request jsonb not null, created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '30 minutes', status text not null default 'Alındı' check(status in ('Alındı','Hazırlanıyor','Yola çıktı','Teslim edildi','İptal edildi')), payment_status text not null default 'pending' check(payment_status in ('pending','paid','review','failed','expired','refund_pending','refunded')), total integer not null check(total>0), snapshot jsonb not null, stock_released boolean not null default false,test boolean not null, unique(user_id,idempotency_key));
create index orders_customer_created on public.orders(user_id,created_at desc);
create index orders_pending on public.orders(expires_at) where payment_status in ('pending','review');
create table public.tickets(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),data jsonb not null,status text not null default 'Yeni' check(status in ('Yeni','İnceleniyor','Çözüldü')),created_at timestamptz not null default now());
create index tickets_customer_created on public.tickets(user_id,created_at desc);
create table private.payments(order_id uuid primary key references public.orders(id),token text unique,checkout_url text,payment_id text unique,init_state text not null default 'initializing',details jsonb not null default '{}',updated_at timestamptz not null default now());
create table private.audit(id bigint generated always as identity primary key,actor uuid,event text not null,object_id text,created_at timestamptz not null default now());
create table private.request_limits(user_id uuid not null, bucket text not null, window_at timestamptz not null default now(),hits integer not null default 0, primary key(user_id,bucket));
create table public.deletion_requests(user_id uuid primary key references auth.users(id),created_at timestamptz not null default now(),status text not null default 'pending');
-- No browser role may write commerce tables. The Worker validates each session;
-- service-only RPCs enforce ownership and staff roles again inside one transaction.
alter table public.staff_members enable row level security;
alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.variants enable row level security;
alter table public.campaigns enable row level security;
alter table public.shop_settings enable row level security;
alter table public.orders enable row level security;
alter table public.tickets enable row level security;
alter table public.deletion_requests enable row level security;
revoke all on all tables in schema public from anon,authenticated;
grant select on public.products,public.variants,public.campaigns,public.shop_settings to anon,authenticated;
grant select on public.customers,public.orders,public.tickets,public.deletion_requests,public.staff_members to authenticated;
grant all on all tables in schema public to service_role;
grant all on all tables in schema private to service_role;
grant usage,select on all sequences in schema private to service_role;
create policy public_products on public.products for select to anon,authenticated using(published);
create policy public_variants on public.variants for select to anon,authenticated using(active and exists(select 1 from public.products p where p.id=product_id and p.published));
create policy public_campaigns on public.campaigns for select to anon,authenticated using((data->>'active')::boolean);
create policy public_settings on public.shop_settings for select to anon,authenticated using(true);
create policy own_customer on public.customers for select to authenticated using(user_id=(select auth.uid()));
create policy own_orders on public.orders for select to authenticated using(user_id=(select auth.uid()));
create policy own_tickets on public.tickets for select to authenticated using(user_id=(select auth.uid()));
create policy own_staff on public.staff_members for select to authenticated using(user_id=(select auth.uid()));
create policy own_deletion on public.deletion_requests for select to authenticated using(user_id=(select auth.uid()));

create function private.role_for(u uuid) returns text language sql stable set search_path='' as $$ select role from public.staff_members where user_id=u $$;
create function private.throttle(u uuid,b text,maximum integer) returns void language plpgsql set search_path='' as $$
begin
 insert into private.request_limits(user_id,bucket,hits) values(u,b,1) on conflict(user_id,bucket) do update set hits=case when private.request_limits.window_at<now()-interval '1 minute' then 1 else private.request_limits.hits+1 end,window_at=case when private.request_limits.window_at<now()-interval '1 minute' then now() else private.request_limits.window_at end;
 if (select hits from private.request_limits where user_id=u and bucket=b)>maximum then raise exception 'Çok fazla istek. Bir dakika sonra tekrar deneyin.'; end if;
end $$;
create function private.order_view(o public.orders) returns jsonb language sql stable set search_path='' as $$
 select o.snapshot || jsonb_build_object('id',o.id,'createdAt',o.created_at,'status',o.status,'paymentStatus',o.payment_status,'test',o.test,'expiresAt',o.expires_at)
$$;
create function private.snapshot(u uuid,admin_scope boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare r text:=private.role_for(u); c jsonb; p jsonb; os jsonb; ts jsonb;
begin
 if admin_scope and r is null then raise exception 'Yönetim yetkisi gerekiyor.'; end if;
 select data into c from public.customers where user_id=u;
 select coalesce(jsonb_agg(x),'[]') into p from (select p.data||jsonb_build_object('id',p.id,'published',p.published,'revision',p.revision,'variants',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',v.id,'label',v.label,'price',v.price,'oldPrice',v.old_price,'stock',v.stock)) order by v.id),'[]') from public.variants v where v.product_id=p.id and v.active)) x from public.products p where (p.published or admin_scope) order by p.updated_at desc limit 1000) q;
 select coalesce(jsonb_agg(private.order_view(o)),'[]') into os from (select * from public.orders where user_id=u or (admin_scope and r in ('owner','manager','fulfilment')) order by created_at desc,id desc limit 100) o;
 select coalesce(jsonb_agg(t.data||jsonb_build_object('id',t.id,'status',t.status,'createdAt',t.created_at)),'[]') into ts from (select * from public.tickets where user_id=u or (admin_scope and r in ('owner','manager','fulfilment')) order by created_at desc limit 100) t;
 return jsonb_build_object('products',p,'campaigns',(select coalesce(jsonb_agg(data),'[]') from public.campaigns where admin_scope or (data->>'active')::boolean),'delivery',(select data||jsonb_build_object('revision',revision) from public.shop_settings where id),'customer',c,'orders',os,'tickets',ts,'role',r);
end $$;

create function private.command(u uuid,a text,d jsonb) returns void language plpgsql security definer set search_path='' as $$
declare r text:=private.role_for(u); v jsonb; existing public.products; o public.orders; before_state text; id_text text; saved_customer jsonb;
begin
 if u is null or not exists(select 1 from auth.users where id=u) then raise exception 'Giriş yapın.'; end if;
 perform private.throttle(u,'command',60);
 insert into public.customers(user_id) values(u) on conflict do nothing;
 if a='customer.save' then
  -- Validated input has only customer fields; credentials/roles/email stay in Auth.
  update public.customers set data=data||d,updated_at=now() where user_id=u;
 elsif a='ticket.create' then
  perform private.throttle(u,'ticket',3);
  insert into public.tickets(user_id,data) values(u,d);
 elsif a='deletion.request' then
  insert into public.deletion_requests(user_id) values(u) on conflict do nothing;
  if found then insert into public.tickets(user_id,data) values(u,'{"topic":"Hesap silme","subject":"Hesap silme talebi","body":"Müşteri hesabının silinmesini talep etti. Açık siparişleri ve saklama yükümlülüklerini inceleyin. Talep kapatılması hesabı otomatik silmez."}'); end if;
 elsif a='product.save' then
  if r is null or r not in ('owner','manager','catalog') then raise exception 'Ürün yönetimi yetkisi gerekiyor.'; end if;
  select * into existing from public.products where id=d->>'id' for update;
  if found and existing.revision<>(d->>'revision')::integer then raise exception 'Ürün değişti. Yenileyip tekrar kaydedin.'; end if;
  if found and d->>'revision' is null then raise exception 'Ürün sürümü eksik.'; end if;
  if not found and coalesce((d->>'revision')::integer,0)<>0 then raise exception 'Ürün bulunamadı.'; end if;
  insert into public.products(id,data,published) values(d->>'id',d-'variants'-'revision'-'published',(d->>'published')::boolean)
  on conflict(id) do update set data=excluded.data,published=excluded.published,revision=public.products.revision+1,updated_at=now();
  update public.variants set active=false where product_id=d->>'id';
  for v in select value from jsonb_array_elements(d->'variants') loop
   insert into public.variants(product_id,id,label,price,old_price,stock) values(d->>'id',v->>'id',v->>'label',(v->>'price')::integer,(v->>'oldPrice')::integer,(v->>'stock')::integer)
   on conflict(product_id,id) do update set label=excluded.label,price=excluded.price,old_price=excluded.old_price,stock=excluded.stock,active=true;
  end loop;
 elsif a='product.hide' then
  if r is null or r not in ('owner','manager','catalog') then raise exception 'Ürün yönetimi yetkisi gerekiyor.'; end if;
  update public.products set published=false,revision=revision+1 where id=d->>'id';
 elsif a='campaign.save' then
  if r is null or r not in ('owner','manager') then raise exception 'Yönetici yetkisi gerekiyor.'; end if;
  insert into public.campaigns(id,data,code) values(d->>'id',d,upper(d->>'code')) on conflict(id) do update set data=excluded.data,code=excluded.code;
 elsif a='delivery.save' then
  if r is null or r not in ('owner','manager') then raise exception 'Yönetici yetkisi gerekiyor.'; end if;
  update public.shop_settings set data=d-'revision',revision=revision+1 where id and revision=(d->>'revision')::integer;
  if not found then raise exception 'Teslimat ayarları değişti. Yenileyin.'; end if;
 elsif a='ticket.status' then
  if r is null or r not in ('owner','manager','fulfilment') then raise exception 'Destek yetkisi gerekiyor.'; end if;
  update public.tickets set status=d->>'status' where id=(d->>'id')::uuid;
 elsif a='order.status' then
  if r is null or r not in ('owner','manager','fulfilment') then raise exception 'Sipariş yetkisi gerekiyor.'; end if;
  select * into o from public.orders where id=(d->>'id')::uuid for update;
  if not found then raise exception 'Sipariş bulunamadı.'; end if;
  before_state:=o.status;
  if before_state=d->>'status' then return; end if;
  if before_state in ('İptal edildi','Teslim edildi') then raise exception 'Tamamlanan sipariş değiştirilemez.'; end if;
  if d->>'status'='İptal edildi' then
   -- Refund remains explicit. Cancelling NEVER claims money was returned.
   perform private.release_stock(o.id);
   update public.orders set status='İptal edildi',payment_status=case when payment_status in ('paid','review','refund_pending') then 'refund_pending' else 'failed' end where id=o.id;
  else
   if o.payment_status<>'paid' then raise exception 'Ödeme onaylanmadan hazırlık başlatılamaz.'; end if;
   if not ((before_state='Alındı' and d->>'status'='Hazırlanıyor') or (before_state='Hazırlanıyor' and d->>'status'='Yola çıktı') or (before_state='Yola çıktı' and d->>'status'='Teslim edildi')) then raise exception 'Geçersiz sipariş geçişi.'; end if;
   update public.orders set status=d->>'status' where id=o.id;
  end if;
 else raise exception 'Geçersiz işlem.';
 end if;
 if a not in ('customer.save') then insert into private.audit(actor,event,object_id) values(u,a,coalesce(d->>'id',u::text)); end if;
end $$;

-- Lock order: customer, settings, products in id order, variants in id order.
create function private.reserve(u uuid,k uuid,d jsonb,is_test boolean) returns jsonb language plpgsql security definer set search_path='' as $$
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
  if not found or not v.published or v.stock<(item->>'quantity')::integer then raise exception 'Stok değişti. Sepetinizi yenileyin.'; end if;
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

create function private.release_stock(oid uuid) returns void language plpgsql set search_path='' as $$
declare o public.orders; item jsonb;
begin
 select * into o from public.orders where id=oid for update;
 if o.stock_released then return; end if;
 perform 1 from public.products where id in(select value->>'productId' from jsonb_array_elements(o.snapshot->'items')) order by id for update;
 for item in select value from jsonb_array_elements(o.snapshot->'items') order by value->>'productId',value->>'variantId' loop
  update public.variants set stock=stock+(item->>'quantity')::integer where product_id=item->>'productId' and id=item->>'variantId';
  update public.products set revision=revision+1 where id=item->>'productId';
 end loop;
 update public.orders set stock_released=true where id=oid;
end $$;
create function private.payment_action(a text,d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.orders; p private.payments; result_state text;
begin
 select * into o from public.orders where id=(d->>'orderId')::uuid for update;
 if not found then raise exception 'Sipariş bulunamadı.'; end if;
 select * into p from private.payments where order_id=o.id for update;
 if a='attach' then
  if p.token is not null and p.token<>d->>'token' then raise exception 'Ödeme oturumu zaten var.'; end if;
  update private.payments set token=d->>'token',checkout_url=d->>'checkoutUrl',init_state='ready',updated_at=now() where order_id=o.id;
 elsif a='init_failed' then
  if p.token is null and o.payment_status='pending' then
   perform private.release_stock(o.id);
   update public.orders set payment_status='failed' where id=o.id;
   update private.payments set init_state='failed' where order_id=o.id;
  end if;
 elsif a='settle' then
  if p.token is distinct from d->>'token' then raise exception 'Ödeme oturumu eşleşmiyor.'; end if;
  if o.total<>(d->>'amount')::integer or d->>'currency'<>'TRY' then raise exception 'Ödeme tutarı eşleşmiyor.'; end if;
  if o.payment_status in ('refunded','refund_pending') then return private.order_view(o); end if;
  if o.payment_status='paid' and d->>'state'<>'paid' then return private.order_view(o); end if;
  result_state:=d->>'state';
  if result_state not in ('paid','review','failed') then raise exception 'Geçersiz ödeme sonucu.'; end if;
  if result_state in ('paid','review') and (o.stock_released or o.status='İptal edildi') then result_state:='refund_pending'; end if;
  if result_state='failed' then perform private.release_stock(o.id); end if;
  update public.orders set payment_status=result_state where id=o.id returning * into o;
  update private.payments set payment_id=coalesce(d->>'paymentId',payment_id),details=coalesce(d->'details','{}'),updated_at=now() where order_id=o.id;
  insert into private.audit(event,object_id) values('payment.'||result_state,o.id::text);
 elsif a='touch' then
  update private.payments set updated_at=now() where order_id=o.id;
 elsif a='expire' then
  if o.payment_status='pending' and o.expires_at<now() then
   perform private.release_stock(o.id);
   update public.orders set payment_status='expired' where id=o.id;
  end if;
 else raise exception 'Geçersiz ödeme işlemi.';
 end if;
 return private.order_view(o);
end $$;
create function private.payment_lookup(t text,oid uuid) returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('order',private.order_view(o),'payment',to_jsonb(p)) from private.payments p join public.orders o on o.id=p.order_id where p.token=t or (p.token is null and p.order_id=oid)
$$;
create function private.pending_payments() returns jsonb language sql security definer set search_path='' as $$
 select coalesce(jsonb_agg(x),'[]') from (select jsonb_build_object('order',private.order_view(o),'payment',to_jsonb(p)) x from private.payments p join public.orders o on o.id=p.order_id where o.payment_status in ('pending','review') and p.updated_at<now()-interval '2 minutes' order by p.updated_at limit 20) q
$$;
-- Only these invoker wrappers are exposed through PostgREST. Private definer
-- implementations have fixed empty search_path and no access for browser roles.
create function public.gooby_snapshot(p_user uuid,p_admin boolean default false) returns jsonb language sql security invoker set search_path='' as $$select private.snapshot(p_user,p_admin)$$;
create function public.gooby_command(p_user uuid,p_action text,p_data jsonb) returns void language sql security invoker set search_path='' as $$select private.command(p_user,p_action,p_data)$$;
create function public.gooby_reserve(p_user uuid,p_key uuid,p_data jsonb,p_test boolean) returns jsonb language sql security invoker set search_path='' as $$select private.reserve(p_user,p_key,p_data,p_test)$$;
create function public.gooby_payment(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.payment_action(p_action,p_data)$$;
create function public.gooby_payment_lookup(p_token text,p_order uuid default null) returns jsonb language sql security invoker set search_path='' as $$select private.payment_lookup(p_token,p_order)$$;
create function public.gooby_pending_payments() returns jsonb language sql security invoker set search_path='' as $$select private.pending_payments()$$;
revoke all on all functions in schema private from public,anon,authenticated;
grant execute on all functions in schema private to service_role;
revoke execute on function public.gooby_snapshot(uuid,boolean),public.gooby_command(uuid,text,jsonb),public.gooby_reserve(uuid,uuid,jsonb,boolean),public.gooby_payment(text,jsonb),public.gooby_payment_lookup(text,uuid),public.gooby_pending_payments() from public,anon,authenticated;
grant execute on function public.gooby_snapshot(uuid,boolean),public.gooby_command(uuid,text,jsonb),public.gooby_reserve(uuid,uuid,jsonb,boolean),public.gooby_payment(text,jsonb),public.gooby_payment_lookup(text,uuid),public.gooby_pending_payments() to service_role;

create function private.order_payment(oid uuid) returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('order',private.order_view(o),'payment',to_jsonb(p)) from private.payments p join public.orders o on o.id=p.order_id where o.id=oid
$$;
create function public.gooby_order_payment(p_order uuid) returns jsonb language sql security invoker set search_path='' as $$select private.order_payment(p_order)$$;
revoke execute on function private.order_payment(uuid),public.gooby_order_payment(uuid) from public,anon,authenticated;
grant execute on function private.order_payment(uuid),public.gooby_order_payment(uuid) to service_role;

create function private.list_orders(u uuid,admin_scope boolean,before_time timestamptz,before_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r text:=private.role_for(u); result jsonb;
begin
 if admin_scope and (r is null or r not in ('owner','manager','fulfilment')) then raise exception 'Sipariş yetkisi gerekiyor.'; end if;
 select coalesce(jsonb_agg(private.order_view(o)),'[]') into result from (select * from public.orders where (user_id=u or admin_scope) and (created_at,id)<(before_time,before_id) order by created_at desc,id desc limit 100) o;
 return result;
end $$;
create function public.gooby_orders(p_user uuid,p_admin boolean,p_before timestamptz,p_id uuid) returns jsonb language sql security invoker set search_path='' as $$select private.list_orders(p_user,p_admin,p_before,p_id)$$;
revoke execute on function private.list_orders(uuid,boolean,timestamptz,uuid),public.gooby_orders(uuid,boolean,timestamptz,uuid) from public,anon,authenticated;
grant execute on function private.list_orders(uuid,boolean,timestamptz,uuid),public.gooby_orders(uuid,boolean,timestamptz,uuid) to service_role;
