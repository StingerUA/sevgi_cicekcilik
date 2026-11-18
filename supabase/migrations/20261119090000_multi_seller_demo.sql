-- Multi-seller marketplace foundation. Demo orders are internal records only.
-- This migration is additive: legacy Gooby products and provider payments remain unchanged.

create table public.sellers (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users(id) on delete restrict,
  display_name text not null check (length(trim(display_name)) between 2 and 150),
  seller_type text not null check (seller_type in ('individual','company')),
  phone text not null check (length(phone) between 8 and 30),
  status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz
);
create index sellers_status_created on public.sellers(status, created_at desc);

alter table public.products add column seller_id uuid references public.sellers(id) on delete restrict;
create index products_seller_updated on public.products(seller_id, updated_at desc) where seller_id is not null;
alter table public.orders add column seller_id uuid references public.sellers(id) on delete restrict;
alter table public.orders add column payment_method text not null default 'provider' check (payment_method in ('provider','internal_demo'));
alter table public.orders add column commission_amount integer not null default 0 check (commission_amount >= 0);
alter table public.orders add column seller_amount integer not null default 0 check (seller_amount >= 0);
alter table public.orders drop constraint orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check check (payment_status in ('pending','paid','demo_paid','review','failed','expired','refund_pending','refunded'));
create index orders_seller_created on public.orders(seller_id, created_at desc) where seller_id is not null;

alter table public.sellers enable row level security;
revoke all on public.sellers from anon, authenticated;
grant select on public.sellers to authenticated;
create policy own_seller_profile on public.sellers for select to authenticated using (owner_user_id = (select auth.uid()));

-- A seller-owned product can never enter the legacy Gooby/PayTR checkout.
-- The dedicated demo RPC sets a transaction-local guard before inserting its order.
create function private.guard_seller_order() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='UPDATE' then
    if new.payment_method='internal_demo' and (new.payment_status not in ('demo_paid','failed') or new.seller_id is null or new.test) then
      raise exception 'Demo siparişinin ödeme alanları geçersiz.';
    end if;
    return new;
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(new.snapshot->'items','[]'::jsonb)) i
    join public.products p on p.id=i->>'productId'
    where p.seller_id is not null
  ) and coalesce(current_setting('gooby.seller_demo', true),'') <> 'on' then
    raise exception 'Satıcı ürünleri ayrı demo ödeme akışından sipariş edilmelidir.';
  end if;
  if new.payment_method='internal_demo' and (new.payment_status<>'demo_paid' or new.seller_id is null or new.test) then
    raise exception 'Demo siparişinin ödeme alanları geçersiz.';
  end if;
  return new;
end $$;
create trigger orders_guard_seller_checkout before insert or update of snapshot,payment_method,payment_status,seller_id,test on public.orders
for each row execute function private.guard_seller_order();

create function private.seller_apply(u uuid, d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result public.sellers;
begin
  if u is null or not exists(select 1 from auth.users where id=u) then raise exception 'Giriş yapın.'; end if;
  perform private.throttle(u,'seller_apply',3);
  insert into public.sellers(owner_user_id,display_name,seller_type,phone)
  values(u,trim(d->>'displayName'),d->>'sellerType',trim(d->>'phone'))
  on conflict(owner_user_id) do update
    set display_name=excluded.display_name,seller_type=excluded.seller_type,phone=excluded.phone,
        status=case when public.sellers.status='rejected' then 'pending' else public.sellers.status end,
        updated_at=now()
  returning * into result;
  return jsonb_build_object('id',result.id,'displayName',result.display_name,'status',result.status);
end $$;

create function private.seller_review(u uuid, sid uuid, next_status text) returns void
language plpgsql security definer set search_path='' as $$
declare r text:=private.role_for(u);
begin
  if u is null or coalesce(r,'') not in ('owner','manager') then raise exception 'Satıcı onaylama yetkisi gerekiyor.'; end if;
  if next_status not in ('approved','rejected','suspended') then raise exception 'Geçersiz satıcı durumu.'; end if;
  update public.sellers set status=next_status,reviewed_by=u,reviewed_at=now(),updated_at=now() where id=sid;
  if not found then raise exception 'Satıcı bulunamadı.'; end if;
  if next_status<>'approved' then update public.products set published=false,revision=revision+1,updated_at=now() where seller_id=sid and published; end if;
  insert into private.audit(actor,event,object_id) values(u,'seller.'||next_status,sid::text);
end $$;

create function private.seller_product_save(u uuid, d jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare s public.sellers; existing public.products; v jsonb;
begin
  select * into s from public.sellers where owner_user_id=u and status='approved' for update;
  if not found then raise exception 'Onaylı satıcı hesabı gerekiyor.'; end if;
  if coalesce(length(trim(d->>'id')),0)<1 or jsonb_typeof(d->'variants')<>'array' or jsonb_array_length(d->'variants') not between 1 and 20 then raise exception 'Ürün bilgilerini kontrol edin.'; end if;
  select * into existing from public.products where id=d->>'id' for update;
  if found and existing.seller_id is distinct from s.id then raise exception 'Bu ürün bu satıcıya ait değil.'; end if;
  if found and d->>'revision' is null then raise exception 'Ürün sürümü eksik.'; end if;
  if found and existing.revision<>(d->>'revision')::integer then raise exception 'Ürün değişti. Yenileyip tekrar kaydedin.'; end if;
  if not found and coalesce((d->>'revision')::integer,0)<>0 then raise exception 'Ürün bulunamadı.'; end if;
  insert into public.products(id,data,published,seller_id)
  values(d->>'id',d-'variants'-'revision'-'published',(d->>'published')::boolean,s.id)
  on conflict(id) do update set data=excluded.data,published=excluded.published,revision=public.products.revision+1,updated_at=now()
  where public.products.seller_id=s.id;
  update public.variants set active=false where product_id=d->>'id';
  for v in select value from jsonb_array_elements(d->'variants') loop
    insert into public.variants(product_id,id,label,price,old_price,stock)
    values(d->>'id',v->>'id',v->>'label',(v->>'price')::integer,(v->>'oldPrice')::integer,(v->>'stock')::integer)
    on conflict(product_id,id) do update set label=excluded.label,price=excluded.price,old_price=excluded.old_price,stock=excluded.stock,active=true;
  end loop;
end $$;

create function private.seller_product_hide(u uuid, product_key text) returns void
language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
  select id into sid from public.sellers where owner_user_id=u and status='approved';
  if sid is null then raise exception 'Onaylı satıcı hesabı gerekiyor.'; end if;
  update public.products set published=false,revision=revision+1,updated_at=now()
  where id=product_key and seller_id=sid;
  if not found then raise exception 'Ürün bulunamadı veya bu satıcıya ait değil.'; end if;
end $$;

create function private.seller_demo_checkout(u uuid, k uuid, d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.sellers; o public.orders; item jsonb; v record; customer jsonb; address jsonb;
  rows jsonb:='[]'::jsonb; subtotal integer:=0; fee integer:=0; total integer:=0; q integer;
begin
  if u is null or not exists(select 1 from auth.users where id=u) then raise exception 'Giriş yapın.'; end if;
  select * into s from public.sellers where id=(d->>'sellerId')::uuid and status='approved' for share;
  if not found then raise exception 'Satıcı şu anda sipariş kabul etmiyor.'; end if;
  select * into o from public.orders where user_id=u and idempotency_key=k;
  if found then
    if o.payment_method<>'internal_demo' or o.seller_id<>s.id or o.request<>d then raise exception 'Bu istek anahtarı farklı bir sepet için kullanıldı.'; end if;
    return jsonb_build_object('created',false,'order',private.order_view(o),'demo',true);
  end if;
  perform private.throttle(u,'seller_demo_checkout',5);
  if jsonb_typeof(d->'cart')<>'array' or jsonb_array_length(d->'cart') not between 1 and 50 then raise exception 'Geçersiz sepet.'; end if;
  if (select count(distinct (value->>'productId',value->>'variantId')) from jsonb_array_elements(d->'cart'))<>jsonb_array_length(d->'cart') then raise exception 'Sepette tekrarlanan ürün var.'; end if;
  select data into customer from public.customers where user_id=u for update;
  if customer is null then raise exception 'Teslimat adresinizi ekleyin.'; end if;
  select value into address from jsonb_array_elements(customer->'addresses') where value->>'id'=d->>'addressId';
  if address is null then raise exception 'Teslimat adresinizi kontrol edin.'; end if;
  perform 1 from public.products where id in(select value->>'productId' from jsonb_array_elements(d->'cart')) order by id for update;
  for item in select value from jsonb_array_elements(d->'cart') order by value->>'productId',value->>'variantId' loop
    q:=(item->>'quantity')::integer;
    if q not between 1 and 100 then raise exception 'Geçersiz adet.'; end if;
    select vv.*,p.data,p.published,p.seller_id into v
    from public.variants vv join public.products p on p.id=vv.product_id
    where vv.product_id=item->>'productId' and vv.id=item->>'variantId' and vv.active
    for update of vv;
    if not found or not v.published or v.seller_id<>s.id or v.stock<q then raise exception 'Ürün, satıcı veya stok bilgisi değişti.'; end if;
    subtotal:=subtotal+v.price*q;
    rows:=rows||jsonb_build_array(jsonb_build_object('productId',v.product_id,'variantId',v.id,'name',v.data->>'name','unit',v.label,'price',v.price,'quantity',q,'image',v.data->'images'->>0));
    update public.variants set stock=stock-q where product_id=v.product_id and id=v.id;
    update public.products set revision=revision+1 where id=v.product_id;
  end loop;
  fee:=ceil(subtotal*0.10)::integer;
  total:=subtotal+fee;
  if total<>(d->>'expectedTotal')::integer then raise exception 'Fiyat değişti. Sepetinizi yenileyip tekrar onaylayın.'; end if;
  perform set_config('gooby.seller_demo','on',true);
  insert into public.orders(user_id,idempotency_key,request,total,test,snapshot,seller_id,payment_method,payment_status,commission_amount,seller_amount)
  values(u,k,d,total,false,jsonb_build_object('items',rows,'subtotal',subtotal,'discount',0,'delivery',0,'commission',fee,'sellerAmount',subtotal,'total',total,'address',address,'note',coalesce(d->>'note',''),'seller',jsonb_build_object('id',s.id,'name',s.display_name),'demo',true),s.id,'internal_demo','demo_paid',fee,subtotal)
  returning * into o;
  return jsonb_build_object('created',true,'order',private.order_view(o),'demo',true,'sellerAmount',subtotal,'commission',fee);
end $$;

create function private.seller_dashboard(u uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.sellers; products_json jsonb; orders_json jsonb; stats jsonb;
begin
  select * into s from public.sellers where owner_user_id=u;
  if not found then return jsonb_build_object('seller',null,'products','[]'::jsonb,'orders','[]'::jsonb); end if;
  select coalesce(jsonb_agg(p.data||jsonb_build_object('id',p.id,'published',p.published,'revision',p.revision,'variants',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',v.id,'label',v.label,'price',v.price,'oldPrice',v.old_price,'stock',v.stock)) order by v.id),'[]') from public.variants v where v.product_id=p.id and v.active)),'[]'::jsonb)
  into products_json from (select * from public.products where seller_id=s.id order by updated_at desc limit 200) p;
  select coalesce(jsonb_agg(private.order_view(o)||jsonb_build_object('commissionAmount',o.commission_amount,'sellerAmount',o.seller_amount,'paymentMethod',o.payment_method)),'[]'::jsonb)
  into orders_json from (select * from public.orders where seller_id=s.id order by created_at desc limit 100) o;
  select jsonb_build_object('demoOrders',count(*) filter(where payment_status='demo_paid'),
    'grossSales',coalesce(sum(seller_amount+commission_amount) filter(where payment_status='demo_paid'),0),
    'commission',coalesce(sum(commission_amount) filter(where payment_status='demo_paid'),0),
    'sellerRevenue',coalesce(sum(seller_amount) filter(where payment_status='demo_paid'),0))
  into stats from public.orders where seller_id=s.id;
  return jsonb_build_object('seller',jsonb_build_object('id',s.id,'displayName',s.display_name,'sellerType',s.seller_type,'phone',s.phone,'status',s.status),
    'products',products_json,'orders',orders_json,'stats',stats,'demoMode',true,'commissionRate',0.10);
end $$;

create function private.seller_order_status(u uuid, oid uuid, next_status text) returns void
language plpgsql security definer set search_path='' as $$
declare o public.orders; sid uuid;
begin
  select id into sid from public.sellers where owner_user_id=u and status='approved';
  if sid is null then raise exception 'Onaylı satıcı hesabı gerekiyor.'; end if;
  select * into o from public.orders where id=oid and seller_id=sid for update;
  if not found then raise exception 'Sipariş bulunamadı.'; end if;
  if o.payment_status<>'demo_paid' or o.payment_method<>'internal_demo' then raise exception 'Bu işlem yalnızca demo siparişleri için geçerlidir.'; end if;
  if o.status in ('İptal edildi','Teslim edildi') then raise exception 'Tamamlanan sipariş değiştirilemez.'; end if;
  if not ((o.status='Alındı' and next_status='Hazırlanıyor') or (o.status='Hazırlanıyor' and next_status='Yola çıktı') or (o.status='Yola çıktı' and next_status='Teslim edildi') or (next_status='İptal edildi')) then raise exception 'Geçersiz sipariş geçişi.'; end if;
  if next_status='İptal edildi' then
    perform private.release_stock(oid);
    update public.orders set status=next_status,payment_status='failed' where id=oid;
  else
    update public.orders set status=next_status where id=oid;
  end if;
end $$;

create function public.gooby_seller_apply(p_user uuid,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.seller_apply(p_user,p_data)$$;
create function public.gooby_seller_review(p_user uuid,p_seller uuid,p_status text) returns void language sql security invoker set search_path='' as $$select private.seller_review(p_user,p_seller,p_status)$$;
create function public.gooby_seller_product_save(p_user uuid,p_data jsonb) returns void language sql security invoker set search_path='' as $$select private.seller_product_save(p_user,p_data)$$;
create function public.gooby_seller_product_hide(p_user uuid,p_product text) returns void language sql security invoker set search_path='' as $$select private.seller_product_hide(p_user,p_product)$$;
create function public.gooby_seller_demo_checkout(p_user uuid,p_key uuid,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.seller_demo_checkout(p_user,p_key,p_data)$$;
create function public.gooby_seller_dashboard(p_user uuid) returns jsonb language sql security invoker set search_path='' as $$select private.seller_dashboard(p_user)$$;
create function public.gooby_seller_order_status(p_user uuid,p_order uuid,p_status text) returns void language sql security invoker set search_path='' as $$select private.seller_order_status(p_user,p_order,p_status)$$;

revoke all on all functions in schema private from public,anon,authenticated;
grant execute on all functions in schema private to service_role;
revoke execute on function public.gooby_seller_apply(uuid,jsonb),public.gooby_seller_review(uuid,uuid,text),public.gooby_seller_product_save(uuid,jsonb),public.gooby_seller_product_hide(uuid,text),public.gooby_seller_demo_checkout(uuid,uuid,jsonb),public.gooby_seller_dashboard(uuid),public.gooby_seller_order_status(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.gooby_seller_apply(uuid,jsonb),public.gooby_seller_review(uuid,uuid,text),public.gooby_seller_product_save(uuid,jsonb),public.gooby_seller_product_hide(uuid,text),public.gooby_seller_demo_checkout(uuid,uuid,jsonb),public.gooby_seller_dashboard(uuid),public.gooby_seller_order_status(uuid,uuid,text) to service_role;


-- Include seller ownership in the public catalogue while keeping legacy Gooby items
-- seller_id=null. Seller names are public storefront metadata, not private account data.
create or replace function private.snapshot(u uuid,admin_scope boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r text:=private.role_for(u); c jsonb; p jsonb; os jsonb; ts jsonb;
begin
 if admin_scope and r is null then raise exception 'Yönetim yetkisi gerekiyor.'; end if;
 select data into c from public.customers where user_id=u;
 select coalesce(jsonb_agg(x),'[]') into p from (
   select p.data||jsonb_build_object('id',p.id,'published',p.published,'revision',p.revision,
     'sellerId',p.seller_id,'sellerName',coalesce(s.display_name,'Gooby'),
     'variants',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',v.id,'label',v.label,'price',v.price,'oldPrice',v.old_price,'stock',v.stock)) order by v.id),'[]') from public.variants v where v.product_id=p.id and v.active)
   ) x
   from public.products p left join public.sellers s on s.id=p.seller_id
   where (p.published or admin_scope) and (p.seller_id is null or s.status='approved' or admin_scope) order by p.updated_at desc limit 1000
 ) q;
 select coalesce(jsonb_agg(private.order_view(o)),'[]') into os from (
   select * from public.orders where user_id=u or (admin_scope and r in ('owner','manager','fulfilment'))
   order by created_at desc,id desc limit 100
 ) o;
 select coalesce(jsonb_agg(t.data||jsonb_build_object('id',t.id,'status',t.status,'createdAt',t.created_at)),'[]') into ts
 from (select * from public.tickets where user_id=u or (admin_scope and r in ('owner','manager','fulfilment')) order by created_at desc limit 100) t;
 return jsonb_build_object('products',p,'campaigns',(select coalesce(jsonb_agg(data),'[]') from public.campaigns where admin_scope or (data->>'active')::boolean),
   'delivery',(select data||jsonb_build_object('revision',revision) from public.shop_settings where id),
   'customer',c,'orders',os,'tickets',ts,'role',r);
end $$;

create or replace function private.order_view(o public.orders) returns jsonb
language sql stable set search_path='' as $$
 select o.snapshot||jsonb_build_object('id',o.id,'createdAt',o.created_at,'status',o.status,
   'paymentStatus',o.payment_status,'test',o.test,'expiresAt',o.expires_at,
   'paymentMethod',o.payment_method,'sellerId',o.seller_id,
   'commissionAmount',o.commission_amount,'sellerAmount',o.seller_amount)
$$;

create function private.seller_list(u uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r text:=private.role_for(u); result jsonb;
begin
 if coalesce(r,'') not in ('owner','manager') then raise exception 'Satıcı yönetimi yetkisi gerekiyor.'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'displayName',display_name,'sellerType',seller_type,'phone',phone,'status',status,'createdAt',created_at,'ownerUserId',owner_user_id) order by created_at desc),'[]')
 into result from public.sellers;
 return result;
end $$;
create function public.gooby_seller_list(p_user uuid) returns jsonb language sql security invoker set search_path='' as $$select private.seller_list(p_user)$$;
revoke execute on function public.gooby_seller_list(uuid) from public,anon,authenticated;
grant execute on function public.gooby_seller_list(uuid) to service_role;
