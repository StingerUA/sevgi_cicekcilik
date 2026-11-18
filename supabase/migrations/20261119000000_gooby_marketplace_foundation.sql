-- Multi-vendor foundation. Seller payouts remain disabled until PayTR Pazaryeri
-- is enabled for the merchant and the dedicated marketplace adapter is deployed.
create table public.marketplace_sellers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  store_name text not null check (length(btrim(store_name)) between 2 and 120),
  seller_type text not null check (seller_type in ('individual','company')),
  contact_phone text not null check (length(btrim(contact_phone)) between 10 and 30),
  status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  payout_enabled boolean not null default false,
  paytr_submerchant_id text,
  shipping_fee integer not null default 0 check (shipping_fee >= 0 and shipping_fee <= 10000000),
  free_shipping_over integer check (free_shipping_over is null or free_shipping_over > 0),
  shipping_regions jsonb not null default '[]'::jsonb check (jsonb_typeof(shipping_regions) = 'array'),
  shipping_notes text not null default '' check (length(shipping_notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not payout_enabled or (status = 'approved' and nullif(btrim(paytr_submerchant_id),'') is not null))
);

alter table public.products
  add column seller_id uuid references public.marketplace_sellers(id) on delete restrict;

alter table public.variants
  add column seller_base_price integer check (seller_base_price is null or seller_base_price > 0),
  add column platform_commission_bps integer check (platform_commission_bps is null or platform_commission_bps = 1000);

create index marketplace_sellers_status on public.marketplace_sellers(status,created_at desc);
create index products_seller on public.products(seller_id,updated_at desc) where seller_id is not null;

-- Seller-owned orders are immutable financial snapshots derived from the reserved
-- order, not from current catalogue prices. PayTR transfer state is deliberately
-- separate from fulfilment state.
create table public.marketplace_seller_orders (
  order_id uuid not null references public.orders(id) on delete restrict,
  seller_id uuid not null references public.marketplace_sellers(id) on delete restrict,
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  gross_total integer not null check (gross_total >= 0),
  commission_total integer not null check (commission_total >= 0),
  seller_earnings integer not null check (seller_earnings >= 0),
  fulfilment_status text not null default 'pending' check (fulfilment_status in ('pending','preparing','shipped','delivered','cancelled')),
  tracking_code text not null default '' check (length(tracking_code) <= 120),
  shipping_carrier text not null default '' check (length(shipping_carrier) <= 120),
  transfer_status text not null default 'not_ready' check (transfer_status in ('not_ready','ready','requested','paid','failed','refunded')),
  transfer_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(order_id,seller_id),
  check (gross_total = commission_total + seller_earnings)
);

create index marketplace_seller_orders_seller_created on public.marketplace_seller_orders(seller_id,created_at desc);
create index marketplace_seller_orders_transfer on public.marketplace_seller_orders(transfer_status,updated_at) where transfer_status <> 'paid';

-- This remains false until the dedicated PayTR Marketplace checkout and transfer
-- callbacks are deployed and accepted by PayTR. Ordinary iFrame payments must not
-- accidentally collect funds for third-party seller listings.
create table public.marketplace_settings (
  id boolean primary key default true check (id),
  payments_enabled boolean not null default false,
  demo_payments_enabled boolean not null default true,
  commission_bps integer not null default 1000 check (commission_bps = 1000),
  updated_at timestamptz not null default now()
);
insert into public.marketplace_settings(id,payments_enabled,demo_payments_enabled,commission_bps)
values(true,false,true,1000);
alter table public.marketplace_settings enable row level security;
revoke all on public.marketplace_settings from public,anon,authenticated;
grant all on public.marketplace_settings to service_role;

create function public.gooby_marketplace_seller_enabled(p_seller uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce((
    select s.status='approved' and (
      m.demo_payments_enabled or (s.payout_enabled and m.payments_enabled)
    )
    from public.marketplace_sellers s cross join public.marketplace_settings m
    where s.id=p_seller and m.id
  ),false)
$$;
revoke execute on function public.gooby_marketplace_seller_enabled(uuid) from public;
grant execute on function public.gooby_marketplace_seller_enabled(uuid) to anon,authenticated,service_role;

alter table public.marketplace_sellers enable row level security;
alter table public.marketplace_seller_orders enable row level security;
revoke all on public.marketplace_sellers, public.marketplace_seller_orders from public, anon, authenticated;
grant all on public.marketplace_sellers, public.marketplace_seller_orders to service_role;

-- Public catalog exposes approved seller listings in demo mode. In real mode,
-- PayTR Marketplace onboarding and the seller payout account must be enabled.
alter policy public_products on public.products
  using (published
    and coalesce((data->>'retailEnabled')::boolean,true)
    and (seller_id is null or public.gooby_marketplace_seller_enabled(seller_id))
  );

create function private.marketplace_product_publish_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.seller_id is not null and new.published and not public.gooby_marketplace_seller_enabled(new.seller_id) then
    raise exception 'Üçüncü taraf satıcı ürünleri yalnızca onaylı satıcılar için ve demo/PayTR Pazaryeri ödeme modu açıkken yayınlanabilir.';
  end if;
  return new;
end $$;
create trigger marketplace_product_publish_guard
before insert or update of seller_id,published on public.products
for each row execute function private.marketplace_product_publish_guard();

create function private.marketplace_order_payment_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists (
    select 1
    from jsonb_array_elements(coalesce(new.snapshot->'items','[]'::jsonb)) item
    join public.products p on p.id=item->>'productId'
    where p.seller_id is not null
  ) and current_setting('gooby.marketplace_demo',true) is distinct from 'true'
    and current_setting('gooby.paytr_marketplace',true) is distinct from 'true' then
    raise exception 'Üçüncü taraf satıcı ödemeleri henüz etkin değil.';
  end if;
  return new;
end $$;
create trigger marketplace_order_payment_guard
before insert on public.orders for each row
execute function private.marketplace_order_payment_guard();

create function private.marketplace_variant_price() returns trigger
language plpgsql set search_path='' as $$
declare owner_id uuid;
begin
  select seller_id into owner_id from public.products where id = new.product_id;
  if owner_id is not null then
    if new.seller_base_price is null or new.seller_base_price <= 0 then
      raise exception 'Satıcı ürünleri için satıcı fiyatı zorunludur.';
    end if;
    new.platform_commission_bps := 1000;
    -- 10% is added to the seller's entered price; round up to a whole kuruş.
    new.price := new.seller_base_price + ((new.seller_base_price::bigint * 1000 + 9999) / 10000)::integer;
  else
    new.seller_base_price := null;
    new.platform_commission_bps := null;
  end if;
  return new;
end $$;

create trigger marketplace_variant_price
before insert or update of product_id, price, seller_base_price, platform_commission_bps
on public.variants for each row execute function private.marketplace_variant_price();

create function private.capture_marketplace_order() returns trigger
language plpgsql set search_path='' as $$
declare row record;
begin
  for row in
    select
      p.seller_id,
      jsonb_agg(
        item.value || jsonb_build_object(
          'sellerId', p.seller_id,
          'sellerBasePrice', v.seller_base_price,
          'platformCommission', v.price - v.seller_base_price,
          'sellerEarning', v.seller_base_price
        ) order by item.ordinality
      ) as items,
      sum(v.price * (item.value->>'quantity')::integer)::integer as gross_total,
      sum(v.seller_base_price * (item.value->>'quantity')::integer)::integer as seller_earnings
    from jsonb_array_elements(coalesce(new.snapshot->'items','[]'::jsonb)) with ordinality item(value,ordinality)
    join public.products p on p.id = item.value->>'productId'
    join public.variants v on v.product_id = p.id and v.id = item.value->>'variantId'
    where p.seller_id is not null
    group by p.seller_id
  loop
    insert into public.marketplace_seller_orders(
      order_id,seller_id,items,gross_total,commission_total,seller_earnings
    ) values (
      new.id,row.seller_id,row.items,row.gross_total,row.gross_total-row.seller_earnings,row.seller_earnings
    );
  end loop;
  return new;
end $$;

create trigger marketplace_order_snapshot
after insert on public.orders for each row
execute function private.capture_marketplace_order();

create function private.marketplace_seller_dashboard(u uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare seller public.marketplace_sellers; result jsonb; product_rows jsonb; order_rows jsonb;
begin
  select * into seller from public.marketplace_sellers where user_id = u;
  if not found then raise exception 'Gooby satıcı hesabı bulunamadı.'; end if;

  select coalesce(jsonb_agg(
    p.data || jsonb_build_object(
      'id',p.id,'published',p.published,'revision',p.revision,
      'variants',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id',v.id,'label',v.label,'price',v.price,'sellerBasePrice',v.seller_base_price,
        'oldPrice',v.old_price,'stock',v.stock
      )) order by v.id),'[]'::jsonb) from public.variants v where v.product_id=p.id and v.active)
    ) order by p.updated_at desc
  ),'[]'::jsonb) into product_rows
  from public.products p where p.seller_id=seller.id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'orderId',so.order_id,'createdAt',o.created_at,'orderStatus',o.status,
      'paymentStatus',o.payment_status,'items',so.items,'grossTotal',so.gross_total,
      'commissionTotal',so.commission_total,'sellerEarnings',so.seller_earnings,
      'fulfilmentStatus',so.fulfilment_status,'trackingCode',so.tracking_code,
      'shippingCarrier',so.shipping_carrier,'transferStatus',so.transfer_status,
      'transferReference',so.transfer_reference,
      'address',o.snapshot->'address',
      'deliveryNote',o.snapshot->>'note',
      'leaveAtDoor',coalesce((o.snapshot->>'leaveAtDoor')::boolean,false),
      'noBell',coalesce((o.snapshot->>'noBell')::boolean,false),
      'demoPayment',o.test
    ) order by o.created_at desc
  ),'[]'::jsonb) into order_rows
  from public.marketplace_seller_orders so
  join public.orders o on o.id=so.order_id
  where so.seller_id=seller.id and o.payment_status in ('paid','refund_pending','refunded');

  select jsonb_build_object(
    'seller',to_jsonb(seller)-'paytr_submerchant_id',
    'products',product_rows,
    'orders',order_rows,
    'stats',jsonb_build_object(
      'paidOrders',count(*) filter (where o.payment_status='paid'),
      'grossSales',coalesce(sum(so.gross_total) filter (where o.payment_status='paid'),0),
      'commission',coalesce(sum(so.commission_total) filter (where o.payment_status='paid'),0),
      'sellerEarnings',coalesce(sum(so.seller_earnings) filter (where o.payment_status='paid'),0),
      'unitsSold',coalesce(sum((select sum((x->>'quantity')::integer) from jsonb_array_elements(so.items) x)) filter (where o.payment_status='paid'),0)
    )
  ) into result
  from public.marketplace_seller_orders so
  join public.orders o on o.id=so.order_id
  where so.seller_id=seller.id;
  if result is null then
    result:=jsonb_build_object('seller',to_jsonb(seller)-'paytr_submerchant_id','products',product_rows,'orders',order_rows,'stats',jsonb_build_object('paidOrders',0,'grossSales',0,'commission',0,'sellerEarnings',0,'unitsSold',0));
  end if;
  return result;
end $$;

create function private.marketplace_seller_product_save(u uuid,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare seller public.marketplace_sellers; existing public.products; v jsonb; base integer; result jsonb;
begin
  select * into seller from public.marketplace_sellers where user_id=u for update;
  if not found or seller.status <> 'approved' then raise exception 'Ürün eklemek için onaylı satıcı hesabı gerekiyor.'; end if;
  if jsonb_typeof(d->'variants') <> 'array' or jsonb_array_length(d->'variants') not between 1 and 20 then raise exception 'Ürün seçeneklerini kontrol edin.'; end if;

  select * into existing from public.products where id=d->>'id' for update;
  if found then
    if existing.seller_id <> seller.id then raise exception 'Bu ürün başka bir mağazaya ait.'; end if;
    if existing.revision <> coalesce((d->>'revision')::integer,-1) then raise exception 'Ürün değişti. Yenileyip tekrar kaydedin.'; end if;
    update public.products set
      data=d-'variants'-'revision'-'published'-'featured',
      published=false,revision=revision+1,updated_at=now()
    where id=existing.id;
  else
    if coalesce((d->>'revision')::integer,0) <> 0 then raise exception 'Ürün bulunamadı.'; end if;
    insert into public.products(id,data,published,seller_id)
    values(d->>'id',d-'variants'-'revision'-'published'-'featured',false,seller.id);
  end if;

  update public.variants set active=false where product_id=d->>'id';
  for v in select value from jsonb_array_elements(d->'variants') loop
    base := (v->>'sellerBasePrice')::integer;
    insert into public.variants(product_id,id,label,price,old_price,stock,active,seller_base_price,platform_commission_bps)
    values(d->>'id',v->>'id',v->>'label',base,nullif(v->>'oldPrice','')::integer,(v->>'stock')::integer,true,base,1000)
    on conflict(product_id,id) do update set
      label=excluded.label,price=excluded.price,old_price=excluded.old_price,
      stock=excluded.stock,active=true,seller_base_price=excluded.seller_base_price,
      platform_commission_bps=1000;
  end loop;

  select data || jsonb_build_object(
    'id',id,'published',published,'revision',revision,
    'variants',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id',v.id,'label',v.label,'price',v.price,'sellerBasePrice',v.seller_base_price,
      'oldPrice',v.old_price,'stock',v.stock
    )) order by v.id),'[]'::jsonb) from public.variants v where v.product_id=products.id and v.active)
  ) into result from public.products where id=d->>'id';
  return result;
end $$;

create function private.marketplace_seller_admin(u uuid,a text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_role text:=private.role_for(u); target uuid; seller public.marketplace_sellers; 
begin
  if actor_role is null or actor_role not in ('owner','manager') then raise exception 'Satıcı yönetimi için yönetici yetkisi gerekiyor.'; end if;
  if nullif(btrim(d->>'userId'),'') is not null then
    target := (d->>'userId')::uuid;
  else
    select id into target from auth.users where lower(email)=lower(btrim(d->>'email')) limit 1;
  end if;
  if target is null or not exists(select 1 from auth.users where id=target) then
    raise exception 'Kullanıcı bulunamadı. Önce Gooby hesabı oluşturulmalıdır.';
  end if;
  if a='create' then
    insert into public.marketplace_sellers(user_id,store_name,seller_type,contact_phone)
    values(target,btrim(d->>'storeName'),d->>'sellerType',btrim(d->>'contactPhone'))
    on conflict(user_id) do update set
      store_name=excluded.store_name,seller_type=excluded.seller_type,
      contact_phone=excluded.contact_phone,updated_at=now()
    returning * into seller;
  elsif a='status' then
    update public.marketplace_sellers set status=d->>'status',updated_at=now(),
      payout_enabled=case when d->>'status' in ('rejected','suspended') then false else payout_enabled end
    where user_id=target returning * into seller;
    if not found then raise exception 'Satıcı hesabı bulunamadı.'; end if;
  elsif a='paytr-enable' then
    if actor_role <> 'owner' then raise exception 'PayTR satıcı bağlantısını yalnızca mağaza sahibi açabilir.'; end if;
    update public.marketplace_sellers set
      paytr_submerchant_id=btrim(d->>'paytrSubmerchantId'),payout_enabled=true,updated_at=now()
    where user_id=target and status='approved'
      and nullif(btrim(d->>'paytrSubmerchantId'),'') is not null
    returning * into seller;
    if not found then raise exception 'Onaylı satıcı veya geçerli PayTR alt mağaza kimliği bulunamadı.'; end if;
  else
    raise exception 'Geçersiz satıcı işlemi.';
  end if;
  return to_jsonb(seller)-'paytr_submerchant_id';
end $$;

create function private.marketplace_seller_admin_list(u uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_role text:=private.role_for(u); result jsonb;
begin
  if actor_role is null or actor_role not in ('owner','manager') then
    raise exception 'Satıcı listesini görüntülemek için yönetici yetkisi gerekiyor.';
  end if;
  select coalesce(jsonb_agg(
    to_jsonb(s)-'paytr_submerchant_id'
    || jsonb_build_object(
      'email',au.email,
      'productCount',(select count(*) from public.products p where p.seller_id=s.id),
      'publishedProductCount',(select count(*) from public.products p where p.seller_id=s.id and p.published),
      'paidOrders',(select count(*) from public.marketplace_seller_orders so join public.orders o on o.id=so.order_id where so.seller_id=s.id and o.payment_status='paid'),
      'grossSales',(select coalesce(sum(so.gross_total),0) from public.marketplace_seller_orders so join public.orders o on o.id=so.order_id where so.seller_id=s.id and o.payment_status='paid')
    ) order by s.created_at desc
  ),'[]'::jsonb) into result
  from public.marketplace_sellers s
  join auth.users au on au.id=s.user_id;
  return result;
end $$;

create function public.gooby_seller_admin_list(p_user uuid) returns jsonb
language sql security invoker set search_path='' as $$
  select private.marketplace_seller_admin_list(p_user)
$$;
revoke execute on function private.marketplace_seller_admin_list(uuid),
  public.gooby_seller_admin_list(uuid) from public,anon,authenticated;
grant execute on function public.gooby_seller_admin_list(uuid) to service_role;

create function private.marketplace_seller_order_update(u uuid,oid uuid,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare seller public.marketplace_sellers; line public.marketplace_seller_orders; o public.orders; next_status text:=d->>'status'; overall_status text;
begin
  select * into seller from public.marketplace_sellers where user_id=u;
  if not found or seller.status <> 'approved' then raise exception 'Onaylı satıcı hesabı gerekiyor.'; end if;
  select * into line from public.marketplace_seller_orders where order_id=oid and seller_id=seller.id for update;
  if not found then raise exception 'Satıcı siparişi bulunamadı.'; end if;
  select * into o from public.orders where id=oid for update;
  if o.payment_status <> 'paid' then raise exception 'Ödeme onaylanmadan sipariş hazırlanamaz.'; end if;
  if (line.fulfilment_status,next_status) not in (
    ('pending','preparing'),('preparing','shipped'),('shipped','delivered')
  ) then raise exception 'Sipariş durumu sırayla güncellenmelidir.'; end if;
  update public.marketplace_seller_orders set
    fulfilment_status=next_status,
    tracking_code=coalesce(d->>'trackingCode',tracking_code),
    shipping_carrier=coalesce(d->>'shippingCarrier',shipping_carrier),
    updated_at=now()
  where order_id=oid and seller_id=seller.id returning * into line;

  -- Reflect seller fulfilment progress in the buyer-facing parent order.
  -- For multi-seller carts, the parent moves only as far as the slowest seller.
  select case
    when bool_and(fulfilment_status='delivered') then 'Teslim edildi'
    when bool_and(fulfilment_status in ('shipped','delivered')) then 'Yola çıktı'
    when bool_and(fulfilment_status in ('preparing','shipped','delivered')) then 'Hazırlanıyor'
    else 'Alındı'
  end into overall_status
  from public.marketplace_seller_orders where order_id=oid;
  update public.orders set status=overall_status where id=oid;

  return to_jsonb(line);
end $$;

create or replace function private.snapshot(u uuid,admin_scope boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; products jsonb;
begin
  -- Preserve the original customer, order, campaign and ticket snapshot while
  -- extending catalog rows for sellers and admin-only wholesale pricing.
  result:=private.snapshot_before_wholesale(u,admin_scope);
  select coalesce(jsonb_agg(
    p.data||jsonb_build_object(
      'id',p.id,
      'published',p.published,
      'revision',p.revision,
      'sellerId',p.seller_id,
      'sellerName',(select s.store_name from public.marketplace_sellers s where s.id=p.seller_id),
      'variants',(
        select coalesce(jsonb_agg(
          jsonb_strip_nulls(
            jsonb_build_object(
              'id',v.id,'label',v.label,'price',v.price,
              'sellerBasePrice',v.seller_base_price,
              'oldPrice',v.old_price,'stock',v.stock
            ) || case
              when admin_scope and w.product_id is not null then
                jsonb_build_object('wholesale',jsonb_build_object(
                  'enabled',w.enabled,'minimum',w.minimum,'step',w.step,'tiers',w.tiers
                ))
              else '{}'::jsonb
            end
          ) order by v.id
        ),'[]'::jsonb)
        from public.variants v
        left join private.wholesale_prices w
          on w.product_id=v.product_id and w.variant_id=v.id
        where v.product_id=p.id and v.active
      )
    ) order by p.updated_at desc
  ),'[]'::jsonb) into products
  from (
    select * from public.products p
    where (p.published or admin_scope)
      and (admin_scope or coalesce((p.data->>'retailEnabled')::boolean,true))
      and (admin_scope or p.seller_id is null or public.gooby_marketplace_seller_enabled(p.seller_id))
    order by p.updated_at desc
    limit 1000
  ) p;

  return jsonb_set(result,'{products}',products)
    || jsonb_build_object('wholesale',private.wholesale_snapshot(u,admin_scope));
end $$;

create or replace function private.reserve(u uuid,k uuid,d jsonb,is_test boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  o public.orders; item jsonb; v record; s jsonb; address jsonb; coupon jsonb;
  items jsonb:='[]'; subtotal integer:=0; discount integer:=0; delivery integer;
  total integer; customer jsonb; old_payment private.payments;
  demo_marketplace boolean:=coalesce(current_setting('gooby.marketplace_demo',true),'false')='true';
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
  if (select count(*) from public.orders where user_id=u and payment_status in ('pending','review') and not stock_released)>=3 then
    raise exception 'Bekleyen ödemelerinizi tamamlayın veya sona ermesini bekleyin.';
  end if;
  if jsonb_typeof(d->'cart')<>'array' or jsonb_array_length(d->'cart') not between 1 and 50 then raise exception 'Geçersiz sepet.'; end if;
  if (select count(distinct (value->>'productId',value->>'variantId')) from jsonb_array_elements(d->'cart'))<>jsonb_array_length(d->'cart') then
    raise exception 'Tekrarlanan sepet satırı.';
  end if;
  select data into s from public.shop_settings where id for share;
  select value into address from jsonb_array_elements(customer->'addresses') where value->>'id'=d->>'addressId';
  if address is null or (not demo_marketplace and not ((s->'districts') ? (address->>'district'))) then
    raise exception 'Teslimat adresini kontrol edin.';
  end if;
  perform 1 from public.products where id in(select value->>'productId' from jsonb_array_elements(d->'cart')) order by id for update;
  for item in select value from jsonb_array_elements(d->'cart') order by value->>'productId',value->>'variantId' loop
    if (item->>'quantity')::integer not between 1 and 100 or (item->>'quantity')::numeric<>(item->>'quantity')::integer then
      raise exception 'Geçersiz adet.';
    end if;
    select vv.*,p.data,p.published,p.seller_id,s.store_name as seller_name into v
    from public.variants vv
    join public.products p on p.id=vv.product_id
    left join public.marketplace_sellers s on s.id=p.seller_id
    where vv.product_id=item->>'productId' and vv.id=item->>'variantId' and vv.active
    for update of vv;
    if not found or not v.published or not coalesce((v.data->>'retailEnabled')::boolean,true) or v.stock<(item->>'quantity')::integer then
      raise exception 'Stok değişti. Sepetinizi yenileyin.';
    end if;
    subtotal:=subtotal+v.price*(item->>'quantity')::integer;
    items:=items||jsonb_build_array(jsonb_build_object(
      'productId',v.product_id,'variantId',v.id,'name',v.data->>'name',
      'sellerId',v.seller_id,'sellerName',v.seller_name,
      'unit',v.label,'price',v.price,'quantity',(item->>'quantity')::integer,
      'image',v.data->'images'->>0
    ));
    update public.variants set stock=stock-(item->>'quantity')::integer where product_id=v.product_id and id=v.id;
    update public.products set revision=revision+1 where id=v.product_id;
  end loop;
  if not demo_marketplace and subtotal<(s->>'minimum')::integer then
    raise exception 'Minimum sepet tutarına ulaşılmadı.';
  end if;
  if coalesce(d->>'coupon','')<>'' then
    if demo_marketplace then raise exception 'Demo satıcı siparişlerinde Gooby kuponları kullanılamaz.'; end if;
    select data into coupon from public.campaigns where code=upper(d->>'coupon') and (data->>'active')::boolean;
    if coupon is null or subtotal<(coupon->>'min')::integer then raise exception 'İndirim kodu bu sepette geçerli değil.'; end if;
    if coalesce((coupon->>'firstOrderOnly')::boolean,false) and exists(
      select 1 from public.orders where user_id=u and payment_status in ('pending','review','paid','refund_pending','refunded')
    ) then raise exception 'Kod yalnızca ilk sipariş için geçerlidir.'; end if;
    discount:=least(subtotal,(coupon->>'amount')::integer);
  end if;
  delivery:=case
    when demo_marketplace then 0
    when subtotal-discount>=(s->>'freeOver')::integer then 0
    else (s->>'fee')::integer
  end;
  total:=subtotal-discount+delivery;
  if not demo_marketplace and total<>(d->>'expectedTotal')::integer then
    raise exception 'Fiyat değişti. Sepetinizi yenileyip tekrar onaylayın.';
  end if;
  insert into public.orders(user_id,idempotency_key,request,total,test,snapshot)
  values(u,k,d,total,is_test,jsonb_build_object(
    'items',items,'subtotal',subtotal,'discount',discount,'delivery',delivery,'total',total,
    'address',address,'note',d->>'note','leaveAtDoor',d->'leaveAtDoor','noBell',d->'noBell'
  )) returning * into o;
  insert into private.payments(order_id) values(o.id);
  return jsonb_build_object('created',true,'order',private.order_view(o));
end $$;

create function private.marketplace_demo_checkout(u uuid,k uuid,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  item_count integer;
  seller_count integer;
  reserved jsonb;
  oid uuid;
  token text;
  settled jsonb;
begin
  if u is null or not exists(select 1 from auth.users where id=u) then
    raise exception 'Giriş yapın.';
  end if;
  if not (select demo_payments_enabled from public.marketplace_settings where id) then
    raise exception 'Satıcılar için demo ödeme modu kapalı.';
  end if;
  if jsonb_typeof(d->'cart') <> 'array' or jsonb_array_length(d->'cart') not between 1 and 50 then
    raise exception 'Geçersiz sepet.';
  end if;
  select count(*),count(*) filter (
    where p.seller_id is not null and public.gooby_marketplace_seller_enabled(p.seller_id)
  ) into item_count,seller_count
  from jsonb_array_elements(d->'cart') item
  join public.products p on p.id=item->>'productId';
  if item_count <> jsonb_array_length(d->'cart') or seller_count <> item_count then
    raise exception 'Demo ödeme yalnızca onaylı üçüncü taraf satıcı ürünleri içindir. Gooby ürünlerini ayrı sipariş edin.';
  end if;

  -- The normal reserve function is reused, but its Gooby-only delivery fee is
  -- removed below. Seller delivery is handled by the seller, not by Gooby.
  perform set_config('gooby.marketplace_demo','true',true);
  reserved := private.reserve(u,k,d-'expectedTotal',true);
  oid := (reserved->'order'->>'id')::uuid;
  if (reserved->'order'->>'total')::integer <> (d->>'expectedTotal')::integer then
    raise exception 'Fiyat değişti. Sepetinizi yenileyip tekrar onaylayın.';
  end if;
  -- Seller-only delivery was excluded by private.reserve above; preserve its server-calculated total.
  update public.orders set snapshot=snapshot||jsonb_build_object('paymentMethod','marketplace_demo','demoPayment',true) where id=oid;
  token := 'marketplace-demo:'||replace(oid::text,'-','');
  perform private.payment_action('attach',jsonb_build_object(
    'orderId',oid,'token',token,'checkoutUrl',null
  ));
  settled := private.payment_action('settle',jsonb_build_object(
    'orderId',oid,'token',token,'amount',(reserved->'order'->>'total')::integer,
    'currency','TRY','paymentId',token,'state','paid',
    'details',jsonb_build_object('provider','marketplace_demo','demo',true,'realFunds',false)
  ));
  -- Demo orders exercise the seller workflow but never consume real stock.
  -- release_stock is idempotent and records stock_released to prevent double returns.
  perform private.release_stock(oid);
  select private.order_view(o) into settled from public.orders o where o.id=oid;
  return jsonb_build_object('order',settled,'demo',true,'realFunds',false);
end $$;

create function public.gooby_marketplace_demo_checkout(p_user uuid,p_key uuid,p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select private.marketplace_demo_checkout(p_user,p_key,p_data)
$$;
revoke execute on function private.marketplace_demo_checkout(uuid,uuid,jsonb),
  public.gooby_marketplace_demo_checkout(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.gooby_marketplace_demo_checkout(uuid,uuid,jsonb) to service_role;

create function private.marketplace_seller_product_review(u uuid,pid text,make_public boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_role text:=private.role_for(u); product_row public.products; seller public.marketplace_sellers;
begin
  if actor_role is null or actor_role not in ('owner','manager','catalog') then
    raise exception 'Satıcı ürünlerini incelemek için katalog yetkisi gerekiyor.';
  end if;
  select * into product_row from public.products where id=pid for update;
  if not found or product_row.seller_id is null then
    raise exception 'Üçüncü taraf satıcı ürünü bulunamadı.';
  end if;
  select * into seller from public.marketplace_sellers where id=product_row.seller_id;
  if not found or seller.status <> 'approved' then
    raise exception 'Ürün yayınlanmadan önce satıcı hesabı onaylanmalıdır.';
  end if;
  if make_public and not public.gooby_marketplace_seller_enabled(seller.id) then
    raise exception 'Satıcı demo ödeme modu etkin değil.';
  end if;
  update public.products set published=make_public,revision=revision+1,updated_at=now()
  where id=pid returning * into product_row;
  return product_row.data||jsonb_build_object('id',product_row.id,'published',product_row.published,'revision',product_row.revision,'sellerId',product_row.seller_id);
end $$;

create function public.gooby_seller_product_review(p_user uuid,p_product text,p_published boolean) returns jsonb
language sql security invoker set search_path='' as $$
  select private.marketplace_seller_product_review(p_user,p_product,p_published)
$$;
revoke execute on function private.marketplace_seller_product_review(uuid,text,boolean),
  public.gooby_seller_product_review(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.gooby_seller_product_review(uuid,text,boolean) to service_role;

create function public.gooby_seller_dashboard(p_user uuid) returns jsonb
language sql security invoker set search_path='' as $$
  select private.marketplace_seller_dashboard(p_user)
$$;
create function public.gooby_seller_product_save(p_user uuid,p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select private.marketplace_seller_product_save(p_user,p_data)
$$;
create function public.gooby_seller_admin(p_user uuid,p_action text,p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select private.marketplace_seller_admin(p_user,p_action,p_data)
$$;
create function public.gooby_seller_order_update(p_user uuid,p_order uuid,p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select private.marketplace_seller_order_update(p_user,p_order,p_data)
$$;

revoke execute on function private.marketplace_seller_dashboard(uuid),
  private.marketplace_seller_product_save(uuid,jsonb),
  private.marketplace_seller_admin(uuid,text,jsonb),
  private.marketplace_seller_order_update(uuid,uuid,jsonb)
from public,anon,authenticated;
revoke execute on function public.gooby_seller_dashboard(uuid),
  public.gooby_seller_product_save(uuid,jsonb),
  public.gooby_seller_admin(uuid,text,jsonb),
  public.gooby_seller_order_update(uuid,uuid,jsonb)
from public,anon,authenticated;
grant execute on function public.gooby_seller_dashboard(uuid),
  public.gooby_seller_product_save(uuid,jsonb),
  public.gooby_seller_admin(uuid,text,jsonb),
  public.gooby_seller_order_update(uuid,uuid,jsonb)
to service_role;
