import {test,before,beforeEach,after} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
const U='11111111-1111-4111-8111-111111111111',V='22222222-2222-4222-8222-222222222222',A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const addr={id:'33333333-3333-4333-8333-333333333333',label:'Ev',name:'Test Buyer',phone:'05310000000',district:'Efeler',line:'Test Street 10',details:''};
let db;const sql=(query,params=[])=>db.query(query,params);
const run=async(name,args)=>{const {rows}=await sql(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) result`,args);return rows[0].result;};
const command=(u,a,d)=>run('gooby_command',[u,a,JSON.stringify(d)]);
const product=(stock=10)=>({id:'cheese',name:'Test cheese',description:'',category:'peynir',origin:'Aydın',images:['/assets/cheese.jpg'],published:true,featured:true,variants:[{id:'standard',label:'500g',price:20000,stock}]});
const data=(quantity=2)=>({cart:[{productId:'cheese',variantId:'standard',quantity}],addressId:addr.id,coupon:'',note:'',leaveAtDoor:false,noBell:false,expectedTotal:20000*quantity+4900});
const reserve=(u=U,k=crypto.randomUUID(),d=data())=>run('gooby_reserve',[u,k,JSON.stringify(d),true]);
const payment=(action,data)=>run('gooby_payment',[action,JSON.stringify(data)]);
const stock=async()=>Number((await sql("select stock from public.variants where product_id='cheese'")).rows[0].stock);
const business={companyName:'Test Restaurant',businessType:'restaurant',taxNumber:'1234567890',taxOffice:'Efeler',contactName:'Test Buyer',phone:'05310000000',invoiceAddress:'Test invoice address 10, Efeler'};
const wholesaleRule={enabled:true,minimum:10,step:1,tiers:[{minQuantity:10,price:20000},{minQuantity:50,price:17000}]};
const setupWholesale=async(stockAmount=200,overrides={})=>{
 const current=(await run('gooby_snapshot',[A,true])).products.find(p=>p.id==='cheese');
 await command(A,'product.save',{...product(stockAmount),revision:current.revision,variants:[{id:'standard',label:'1 kg',price:50000,stock:stockAmount,wholesale:wholesaleRule}],...overrides});
};
const approveBusiness=async(u=U)=>{await command(u,'wholesale.apply',{profile:business,revision:0});await command(A,'wholesale.review',{userId:u,status:'approved',revision:1});};
const bulkData=(quantity=50)=>({cart:[{productId:'cheese',variantId:'standard',quantity}],addressId:addr.id,note:'',expectedTotal:quantity*(quantity>=50?17000:20000)});
const reserveBulk=(u=U,k=crypto.randomUUID(),d=bulkData())=>run('gooby_wholesale_reserve',[u,k,JSON.stringify(d)]);
const settled=async()=>{const {order}=await reserve();await payment('attach',{orderId:order.id,token:'test-token',checkoutUrl:'https://sandbox-cpp.iyzipay.com/test'});await payment('settle',{orderId:order.id,token:'test-token',amount:order.total,currency:'TRY',paymentId:'p1',state:'paid'});return order;};
before(async()=>{db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to anon,authenticated,service_role;grant execute on function auth.uid() to authenticated;`);const dir=new URL('../../supabase/migrations/',import.meta.url);for(const f of (await readdir(dir)).filter(x=>x.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));});
beforeEach(async()=>{await db.exec('reset role;truncate public.orders,public.tickets,public.customers,public.products,public.variants,public.campaigns,public.staff_members,public.deletion_requests,private.audit,private.request_limits,private.email_outbox,auth.users cascade;');await sql('insert into auth.users(id) values($1),($2),($3)',[U,V,A]);await sql("insert into public.staff_members values($1,'owner')",[A]);await command(A,'product.save',product());await command(U,'customer.save',{addresses:[addr]});await command(V,'customer.save',{addresses:[addr]});});
after(async()=>{await db?.close();});
test('anonymous reads only published catalogue and cannot read customers',async()=>{await command(A,'product.save',{...product(),id:'hidden',published:false});await db.exec('set role anon');assert.equal((await sql('select * from public.products')).rows.length,1);await assert.rejects(sql('select * from public.customers'),/permission denied/);});
test('authenticated customer cannot invoke privileged RPC or update a price',async()=>{await db.exec('set role authenticated');await assert.rejects(command(U,'product.save',product()),/permission denied/);await assert.rejects(sql('update public.variants set price=1'),/permission denied/);});
test('RLS isolates customer rows and orders',async()=>{await reserve(U);await reserve(V);await sql("select set_config('request.jwt.claim.sub',$1,false)",[U]);await db.exec('set role authenticated');assert.equal((await sql('select * from public.customers')).rows.length,1);assert.deepEqual((await sql('select user_id from public.orders')).rows.map(x=>x.user_id),[U]);});
test('normal customer cannot edit catalogue through service RPC',async()=>{await assert.rejects(command(U,'product.save',product()),/yetkisi/);assert.equal(await stock(),10);});
test('server computes price and rejects a forged expected total atomically',async()=>{await assert.rejects(reserve(U,crypto.randomUUID(),{...data(),expectedTotal:1}),/Fiyat değişti/);assert.equal(await stock(),10);assert.equal((await sql('select * from public.orders')).rows.length,0);});
test('same idempotency key returns same order and reserves stock once',async()=>{const k=crypto.randomUUID(),a=await reserve(U,k),b=await reserve(U,k);assert.equal(a.order.id,b.order.id);assert.equal(b.created,false);assert.equal(await stock(),8);await assert.rejects(reserve(U,k,data(3)),/farklı bir sepet/);});
test('insufficient stock rolls back the complete order',async()=>{await command(A,'product.save',{...product(1),revision:1});await assert.rejects(reserve(),/Stok değişti/);assert.equal(await stock(),1);});
test('two buyers cannot reserve more than available stock',async()=>{await command(A,'product.save',{...product(3),revision:1});const results=await Promise.allSettled([reserve(U),reserve(V)]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(await stock(),1);});
test('duplicate cart line is rejected',async()=>{const d=data();d.cart.push(d.cart[0]);await assert.rejects(reserve(U,crypto.randomUUID(),d),/Tekrarlanan/);});
test('out of area and another users address are rejected',async()=>{await command(U,'customer.save',{addresses:[{...addr,district:'Not served'}]});await assert.rejects(reserve(),/Teslimat adresini/);await command(U,'customer.save',{addresses:[]});await assert.rejects(reserve(),/Teslimat adresini/);});
test('first-order coupon is held by a pending order',async()=>{await command(A,'campaign.save',{id:'welcome',code:'TEST',name:'Test',description:'',active:true,amount:10000,min:20000,firstOrderOnly:true});await reserve(U,crypto.randomUUID(),{...data(),coupon:'TEST',expectedTotal:34900});await assert.rejects(reserve(U,crypto.randomUUID(),{...data(),coupon:'TEST',expectedTotal:34900}),/ilk sipariş/);});
test('payment token and amount mismatches cannot mark paid',async()=>{const {order}=await reserve();await payment('attach',{orderId:order.id,token:'correct'});await assert.rejects(payment('settle',{orderId:order.id,token:'wrong',amount:order.total,currency:'TRY',state:'paid'}),/oturumu/);await assert.rejects(payment('settle',{orderId:order.id,token:'correct',amount:1,currency:'TRY',state:'paid'}),/tutarı/);});
test('pending and fraud-review orders cannot enter fulfilment',async()=>{const {order}=await reserve();await assert.rejects(command(A,'order.status',{id:order.id,status:'Hazırlanıyor'}),/Ödeme onaylanmadan/);await payment('attach',{orderId:order.id,token:'t'});await payment('settle',{orderId:order.id,token:'t',amount:order.total,currency:'TRY',state:'review'});await assert.rejects(command(A,'order.status',{id:order.id,status:'Hazırlanıyor'}),/Ödeme onaylanmadan/);});
test('paid order advances only one step and cannot regress',async()=>{const o=await settled();await assert.rejects(command(A,'order.status',{id:o.id,status:'Teslim edildi'}),/Geçersiz/);await command(A,'order.status',{id:o.id,status:'Hazırlanıyor'});await assert.rejects(command(A,'order.status',{id:o.id,status:'Alındı'}),/Geçersiz/);});
test('cancellation releases stock exactly once and leaves refund pending',async()=>{const o=await settled();await command(A,'order.status',{id:o.id,status:'İptal edildi'});await command(A,'order.status',{id:o.id,status:'İptal edildi'});assert.equal(await stock(),10);const row=(await sql('select * from public.orders')).rows[0];assert.equal(row.payment_status,'refund_pending');});
test('late payment after expiry requires refund instead of fulfilment',async()=>{const {order}=await reserve();await payment('attach',{orderId:order.id,token:'t'});await sql("update public.orders set expires_at=now()-interval '1 minute'");await payment('expire',{orderId:order.id});await payment('settle',{orderId:order.id,token:'t',amount:order.total,currency:'TRY',state:'paid'});assert.equal(await stock(),10);assert.equal((await sql('select payment_status from public.orders')).rows[0].payment_status,'refund_pending');});
test('repeated failure notification does not double-restock',async()=>{const {order}=await reserve();await payment('attach',{orderId:order.id,token:'t'});for(let n=0;n<2;n++)await payment('settle',{orderId:order.id,token:'t',amount:order.total,currency:'TRY',state:'failed'});assert.equal(await stock(),10);});
test('stale product edit cannot overwrite checkout stock changes',async()=>{await reserve();await assert.rejects(command(A,'product.save',{...product(),revision:1}),/Ürün değişti/);assert.equal(await stock(),8);});
test('deletion request records intent without claiming account was deleted',async()=>{await command(U,'deletion.request',{});await command(U,'deletion.request',{});assert.equal((await sql('select * from public.deletion_requests')).rows.length,1);assert.equal((await sql('select * from auth.users where id=$1',[U])).rows.length,1);});
test('staff catalogue role cannot change orders or see other buyers in snapshot',async()=>{await sql("insert into public.staff_members values($1,'catalog')",[V]);await reserve(U);const state=await run('gooby_snapshot',[V,true]);assert.equal(state.orders.length,0);await assert.rejects(command(V,'delivery.save',{fee:0,minimum:0,freeOver:10000,districts:['Efeler'],revision:1}),/Yönetici yetkisi/);});

test('wholesale prices stay private until business approval; retail price remains 500 TL',async()=>{
 await setupWholesale();
 for(const u of [null,U]){const s=await run('gooby_snapshot',[u,false]);assert.equal(s.products[0].variants[0].price,50000);assert.equal(s.products[0].variants[0].wholesale,undefined);assert.deepEqual(s.wholesale.products,[]);assert.deepEqual(s.wholesale.accounts,[]);}
 await command(U,'wholesale.apply',{profile:business,revision:0});
 assert.deepEqual((await run('gooby_snapshot',[U,false])).wholesale.products,[]);
 await command(A,'wholesale.review',{userId:U,status:'approved',revision:1});
 const own=(await run('gooby_snapshot',[U,false])).wholesale;
 assert.equal(own.products[0].variants[0].wholesale.tiers[1].price,17000);assert.equal(own.account.status,'approved');assert.equal(own.accounts.length,0);
 assert.equal((await run('gooby_snapshot',[V,false])).wholesale.account,null);
 await db.exec('set role anon');assert.equal((await sql('select data from public.products')).rows[0].data.variants,undefined);
 await assert.rejects(sql('select * from private.wholesale_prices'),/permission denied/);
 await assert.rejects(sql('select * from private.wholesale_accounts'),/permission denied/);
 await assert.rejects(reserveBulk(),/permission denied/);
});
test('only managers approve business access and edits require fresh review',async()=>{
 await command(U,'wholesale.apply',{profile:business,revision:0});
 await assert.rejects(command(U,'wholesale.review',{userId:U,status:'approved',revision:1}),/Yönetici/);
 await sql("insert into public.staff_members values($1,'catalog')",[V]);
 await assert.rejects(command(V,'wholesale.review',{userId:U,status:'approved',revision:1}),/Yönetici/);
 assert.equal((await run('gooby_snapshot',[V,true])).wholesale.accounts.length,0);
 await command(A,'wholesale.review',{userId:U,status:'approved',revision:1});
 await assert.rejects(command(A,'wholesale.review',{userId:U,status:'suspended',revision:1}),/Başvuru değişti/);
 await assert.rejects(command(U,'wholesale.apply',{profile:business,revision:0}),/Başvuru değişti/);
 await command(U,'wholesale.apply',{profile:{...business,companyName:'Updated Restaurant'},revision:2});
 const state=(await run('gooby_snapshot',[U,false])).wholesale;
 assert.equal(state.account.status,'pending');assert.equal(state.account.revision,3);assert.deepEqual(state.products,[]);
});
test('50 units of 1 kg use the 170 TL tier for the complete line and snapshot invoice details',async()=>{
 await setupWholesale();await approveBusiness();
 const {order}=await reserveBulk();assert.equal(order.total,850000);assert.equal(order.items[0].price,17000);assert.equal(order.items[0].unit,'1 kg');assert.equal(order.items[0].quantity,50);assert.equal(order.channel,'wholesale');assert.equal(order.paymentStatus,'awaiting_transfer');assert.equal(order.paymentMethod,'bank_transfer');assert.equal(order.test,false);assert.deepEqual(order.business,business);assert.equal(await stock(),150);
 const second=await reserveBulk(U,crypto.randomUUID(),bulkData(49));assert.equal(second.order.items[0].price,20000);assert.equal(second.order.total,980000);
 await command(U,'wholesale.apply',{profile:{...business,companyName:'Changed'},revision:2});
 assert.equal((await run('gooby_snapshot',[U,false])).orders.find(o=>o.id===order.id).business.companyName,business.companyName);
});
test('pending, rejected and suspended businesses cannot reserve stock',async()=>{
 await setupWholesale();await assert.rejects(reserveBulk(),/onaylı işletme/);
 await command(U,'wholesale.apply',{profile:business,revision:0});await assert.rejects(reserveBulk(),/onaylı işletme/);
 await command(A,'wholesale.review',{userId:U,status:'rejected',revision:1});await assert.rejects(reserveBulk(),/onaylı işletme/);
 await command(A,'wholesale.review',{userId:U,status:'suspended',revision:2});await assert.rejects(reserveBulk(),/onaylı işletme/);
 assert.equal(await stock(),200);
});
test('minimum, step, stock, address and stale wholesale total are enforced atomically',async()=>{
 await setupWholesale(200,{variants:[{id:'standard',label:'1 kg',price:50000,stock:200,wholesale:{...wholesaleRule,step:5}}]});await approveBusiness();
 for(const q of [1,11,49])await assert.rejects(reserveBulk(U,crypto.randomUUID(),bulkData(q)),/Minimum toptan/);
 await assert.rejects(reserveBulk(U,crypto.randomUUID(),bulkData(250)),/Stok değişti/);
 await assert.rejects(reserveBulk(U,crypto.randomUUID(),{...bulkData(),expectedTotal:1}),/Fiyat değişti/);
 await assert.rejects(reserveBulk(U,crypto.randomUUID(),{...bulkData(),addressId:crypto.randomUUID()}),/Teslimat adresini/);
 const d=bulkData();d.cart.push(d.cart[0]);await assert.rejects(reserveBulk(U,crypto.randomUUID(),d),/Tekrarlanan/);
 assert.equal(await stock(),200);assert.equal((await sql('select count(*)::int n from public.orders')).rows[0].n,0);
});
test('shared stock cannot be oversold between retail and wholesale; retries reserve once',async()=>{
 await setupWholesale(50);await approveBusiness();
 const retail={...data(1),expectedTotal:54900};
 const outcomes=await Promise.allSettled([reserve(U,crypto.randomUUID(),retail),reserveBulk()]);
 assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);assert.ok([0,49].includes(await stock()));
});
test('wholesale checkout is idempotent and cancellation restores stock once',async()=>{
 await setupWholesale();await approveBusiness();const key=crypto.randomUUID();
 const first=await reserveBulk(U,key),retry=await reserveBulk(U,key);assert.equal(first.order.id,retry.order.id);assert.equal(retry.created,false);assert.equal(await stock(),150);
 await assert.rejects(reserveBulk(U,key,bulkData(49)),/farklı bir sepet/);
 await assert.rejects(command(A,'order.status',{id:first.order.id,status:'Hazırlanıyor'}),/Ödeme onaylanmadan/);
 await command(A,'order.status',{id:first.order.id,status:'İptal edildi'});await command(A,'order.status',{id:first.order.id,status:'İptal edildi'});assert.equal(await stock(),200);
 await assert.rejects(command(A,'wholesale.payment.confirm',{id:first.order.id,reference:'bank-ref-123'}),/havale onaylanamaz/);
 assert.equal((await reserveBulk(U,key)).created,false);assert.equal(await stock(),200);
});
test('bank payment confirmation requires a manager and reference; paid wholesale can be fulfilled',async()=>{
 await setupWholesale();await approveBusiness();const {order}=await reserveBulk();
 await assert.rejects(command(U,'wholesale.payment.confirm',{id:order.id,reference:'bank-ref-123'}),/Yönetici/);
 await sql("insert into public.staff_members values($1,'fulfilment')",[V]);
 await assert.rejects(command(V,'wholesale.payment.confirm',{id:order.id,reference:'bank-ref-123'}),/Yönetici/);
 await assert.rejects(command(A,'wholesale.payment.confirm',{id:order.id,reference:'x'}),/referansı/);
 await command(A,'wholesale.payment.confirm',{id:order.id,reference:'bank-ref-123'});await command(A,'wholesale.payment.confirm',{id:order.id,reference:'bank-ref-123'});
 assert.equal((await run('gooby_snapshot',[U,false])).orders[0].paymentStatus,'paid');assert.equal(await stock(),150);
 const details=(await sql('select details from private.payments where order_id=$1',[order.id])).rows[0].details;assert.equal(details.reference,'bank-ref-123');assert.equal(details.confirmedBy,A);
 await command(V,'order.status',{id:order.id,status:'Hazırlanıyor'});await command(V,'order.status',{id:order.id,status:'İptal edildi'});
 assert.equal(await stock(),200);assert.equal((await run('gooby_snapshot',[U,false])).orders[0].paymentStatus,'refund_pending');
});
test('wholesale-only products are hidden and unavailable in retail; historical rules survive old clients',async()=>{
 await setupWholesale(200,{retailEnabled:false});await approveBusiness();
 assert.equal((await run('gooby_snapshot',[null,false])).products.length,0);
 await assert.rejects(reserve(U,crypto.randomUUID(),{...data(1),expectedTotal:54900}),/Stok değişti/);
 await db.exec('set role anon');assert.equal((await sql('select * from public.products')).rows.length,0);assert.equal((await sql('select * from public.variants')).rows.length,0);await db.exec('reset role');
 await command(A,'product.save',{...product(200),revision:2}); // Old admin omits wholesale fields.
 const p=(await run('gooby_snapshot',[A,true])).products[0];assert.equal(p.retailEnabled,false);assert.deepEqual(p.variants[0].wholesale,wholesaleRule);
 await reserveBulk();
});
test('invalid tier updates roll back retail prices and shared stock; stale edits cannot overwrite sales',async()=>{
 await setupWholesale();await approveBusiness();
 const p=(await run('gooby_snapshot',[A,true])).products[0];
 const bad={...p,variants:[{...p.variants[0],stock:999,wholesale:{...wholesaleRule,tiers:[{minQuantity:10,price:17000},{minQuantity:50,price:20000}]}}]};
 await assert.rejects(command(A,'product.save',bad),/Fiyat kademelerini/);assert.equal(await stock(),200);
 await reserveBulk();await assert.rejects(command(A,'product.save',p),/Ürün değişti/);assert.equal(await stock(),150);
});
test('only three unpaid bulk orders may hold stock; administrators can release reservations',async()=>{
 await setupWholesale();await approveBusiness();const list=[];for(let i=0;i<3;i++)list.push(await reserveBulk(U,crypto.randomUUID(),bulkData(10)));
 await assert.rejects(reserveBulk(U,crypto.randomUUID(),bulkData(10)),/Bekleyen siparişlerinizi/);
 await command(A,'order.status',{id:list[0].order.id,status:'İptal edildi'});await reserveBulk(U,crypto.randomUUID(),bulkData(10));assert.equal(await stock(),170);
});

test('transactional emails queue only for verified buyers and deduplicate paid notifications',async()=>{
 await sql("update auth.users set email='buyer@example.com',email_confirmed_at=now() where id=$1",[U]);
 const {order}=await reserve();
 let rows=(await sql('select kind,state from private.email_outbox order by created_at')).rows;
 assert.deepEqual(rows.map(r=>r.kind),['order_received']);
 assert.equal(rows[0].state,'queued');
 await payment('attach',{orderId:order.id,token:'mail-token'});
 await payment('settle',{orderId:order.id,token:'mail-token',amount:order.total,currency:'TRY',state:'paid'});
 await payment('settle',{orderId:order.id,token:'mail-token',amount:order.total,currency:'TRY',state:'paid'});
 rows=(await sql('select kind from private.email_outbox order by kind')).rows;
 assert.deepEqual(rows.map(r=>r.kind),['order_received','payment_confirmed']);
 await command(A,'order.status',{id:order.id,status:'Hazırlanıyor'});
 await command(A,'order.status',{id:order.id,status:'Yola çıktı'});
 assert.equal((await sql("select count(*)::integer as n from private.email_outbox where kind='order_shipped'")).rows[0].n,1);
});
test('unverified customer does not enter email outbox and browser cannot inspect it',async()=>{
 await sql("update auth.users set email='unverified@example.com' where id=$1",[U]);
 await reserve();
 assert.equal((await sql('select count(*)::integer as n from private.email_outbox')).rows[0].n,0);
 await db.exec('set role authenticated');
 await assert.rejects(sql('select * from private.email_outbox'),/permission denied/);
});
test('email queue claims and acknowledges messages with bounded attempts',async()=>{
 await sql("update auth.users set email='buyer@example.com',email_confirmed_at=now() where id=$1",[U]);
 await reserve();
 const claim=await run('gooby_email_claim',[10]);
 assert.equal(claim.length,1);
 assert.equal(claim[0].kind,'order_received');
 assert.equal((await run('gooby_email_claim',[10])).length,0);
 await run('gooby_email_finish',[claim[0].id,true,'mail-123']);
 assert.equal((await sql("select state from private.email_outbox")).rows[0].state,'sent');
 assert.equal((await run('gooby_email_claim',[10])).length,0);
});

test('email test permission enforces owner role and a server-side rate limit',async()=>{
 await assert.rejects(run('gooby_email_test_authorize',[U]),/mağaza sahibi/);
 await run('gooby_email_test_authorize',[A]);
 await run('gooby_email_test_authorize',[A]);
 await run('gooby_email_test_authorize',[A]);
 await assert.rejects(run('gooby_email_test_authorize',[A]),/Çok fazla istek/);
 await db.exec('set role authenticated');
 await assert.rejects(run('gooby_email_test_authorize',[A]),/permission denied/);
});

test('marketing opt-in is explicit, and no existing Gooby account is enrolled automatically',async()=>{
 assert.equal((await sql('select count(*)::int n from private.marketing_subscriptions')).rows[0].n,0);
 await sql("update auth.users set email='buyer@example.com', email_confirmed_at=now() where id=$1",[U]);
 await run('gooby_marketing_consent',[U,true]);
 const row=(await sql('select subscribed_at,revoked_at,iys_verified_at,source from private.marketing_subscriptions where user_id=$1',[U])).rows[0];
 assert.ok(row.subscribed_at);assert.equal(row.revoked_at,null);assert.equal(row.iys_verified_at,null);
 assert.equal(row.source,'gooby_account_explicit_checkbox');
 assert.equal(await run('gooby_marketing_status',[U]),true);
 assert.deepEqual((await run('gooby_marketing_audience',[A])).approved,0);
 const first=await run('gooby_marketing_launch',[A,'Ege fırsatları','Peynir kampanyaları için özel fırsatlar']);
 assert.equal(first.recipients,0);
 assert.deepEqual(await run('gooby_marketing_claim',[10]),[]);
});
test('marketing campaign queues only after verified İYS opt-in and unsubscribes before further sends',async()=>{
 await sql("update auth.users set email='buyer@example.com',email_confirmed_at=now() where id=$1",[U]);
 await run('gooby_marketing_consent',[U,true]);
 await assert.rejects(run('gooby_marketing_iys_approve',[U,U,'ref-test-123456']),/Yetki/);
 await run('gooby_marketing_iys_approve',[A,U,'iys-record-test-123']);
 assert.equal((await run('gooby_marketing_audience',[A])).approved,1);
 const launched=await run('gooby_marketing_launch',[A,'İndirim duyurusu','Ege ürünleri bu haftaya özel fırsatlarla']);
 assert.equal(launched.recipients,1);
 const claimed=await run('gooby_marketing_claim',[10]);assert.equal(claimed.length,1);
 assert.equal(claimed[0].recipient,'buyer@example.com');
 assert.equal(await run('gooby_marketing_can_send',[claimed[0].id]),true);
 const token=(await sql('select unsubscribe_token from private.marketing_subscriptions where user_id=$1',[U])).rows[0].unsubscribe_token;
 assert.equal(await run('gooby_marketing_unsubscribe',[token]),true);
 assert.equal(await run('gooby_marketing_can_send',[claimed[0].id]),false);
 assert.equal(await run('gooby_marketing_status',[U]),false);
 assert.equal((await run('gooby_marketing_audience',[A])).approved,0);
 assert.equal((await sql("select state from private.marketing_outbox")).rows[0].state,'suppressed');
 assert.deepEqual(await run('gooby_marketing_claim',[10]),[]);
});
test('marketing data is private from browser roles',async()=>{
 await db.exec('set role authenticated');
 await assert.rejects(sql('select * from private.marketing_subscriptions'),/permission denied/);
 await assert.rejects(run('gooby_marketing_launch',[A,'test','twelve chars']),/permission denied/);
});

for(const net of [74999,75000,75001])test(`server delivery threshold at ${net} kuruş after coupon`,async()=>{
 const settings=(await run('gooby_snapshot',[null,false])).delivery;
 assert.equal(settings.freeOver,75000);
 await sql("update public.variants set price=$1 where product_id='cheese'",[net+10000]);
 await command(A,'campaign.save',{id:'boundary',name:'Boundary',description:'',code:'NET',amount:10000,min:20000,active:true,firstOrderOnly:false});
 const {order}=await reserve(U,crypto.randomUUID(),{...data(1),coupon:'NET',expectedTotal:net+(net<75000?4900:0)});
 assert.equal(order.delivery,net<75000?4900:0);assert.equal(order.total,net+order.delivery);
});
test('wholesale delivery uses the same 750 TL server threshold',async()=>{
 await setupWholesale(200,{variants:[{id:'standard',label:'1 kg',price:50000,stock:200,wholesale:{enabled:true,minimum:1,step:1,tiers:[{minQuantity:1,price:37500}]}}]});await approveBusiness();
 const one=await reserveBulk(U,crypto.randomUUID(),{...bulkData(1),expectedTotal:42400});assert.equal(one.order.delivery,4900);
 const two=await reserveBulk(U,crypto.randomUUID(),{...bulkData(2),expectedTotal:75000});assert.equal(two.order.delivery,0);
});

test('marketplace demo checkout adds exactly 10 percent and records seller earnings without a real transfer',async()=>{
 await run('gooby_seller_admin',[A,'create',JSON.stringify({userId:U,storeName:'Seller Store',sellerType:'individual',contactPhone:'05310000000'})]);
 await run('gooby_seller_admin',[A,'status',JSON.stringify({userId:U,status:'approved'})]);
 await command(U,'customer.save',{addresses:[{...addr,district:'Remote district'}]});
 const saved=await run('gooby_seller_product_save',[U,JSON.stringify({
  id:'seller-honey',name:'Seller honey',description:'Local honey',origin:'Aydın',category:'gida',
  images:['/assets/cheese.jpg'],translations:{tr:{name:'Satıcı balı',description:'Yerel bal'},en:{name:'Seller honey',description:'Local honey'},ru:{name:'Мёд продавца',description:'Местный мёд'}},
  variants:[{id:'standard',label:'500 g',sellerBasePrice:10000,stock:10}],revision:0
 })]);
 assert.equal(saved.variants[0].sellerBasePrice,10000);
 assert.equal(saved.variants[0].price,11000);
 assert.equal(saved.published,false);
 await sql("update public.products set published=true where id='seller-honey'");
 const catalog=await run('gooby_snapshot',[null,false]);
 const visible=catalog.products.find(p=>p.id==='seller-honey');
 assert.equal(visible.sellerId!==null,true);
 assert.equal(visible.variants[0].price,11000);
 const payload={cart:[{productId:'seller-honey',variantId:'standard',quantity:1}],addressId:addr.id,coupon:'',note:'',leaveAtDoor:false,noBell:false,expectedTotal:11000};
 const result=await run('gooby_marketplace_demo_checkout',[U,crypto.randomUUID(),JSON.stringify(payload)]);
 assert.equal(result.demo,true);
 assert.equal(result.realFunds,false);
 assert.equal(result.order.test,true);
 assert.equal(result.order.paymentStatus,'paid');
 assert.equal(result.order.paymentMethod,'marketplace_demo');
 assert.equal(result.order.delivery,0);
 assert.equal(result.order.total,11000);
 assert.equal(Number((await sql("select stock from public.variants where product_id='seller-honey' and id='standard'")).rows[0].stock),10);
 assert.equal((await sql("select stock_released from public.orders where id=$1",[result.order.id])).rows[0].stock_released,true);
 const dashboard=await run('gooby_seller_dashboard',[U]);
 assert.equal(dashboard.stats.grossSales,11000);
 assert.equal(dashboard.stats.commission,1000);
 assert.equal(dashboard.stats.sellerEarnings,10000);
 const sellerOrder=dashboard.orders[0];
 assert.equal(sellerOrder.demoPayment,true);
 assert.equal(sellerOrder.transferStatus,'not_ready');
 assert.equal(sellerOrder.address.phone,addr.phone);
 await run('gooby_seller_order_update',[U,result.order.id,JSON.stringify({status:'preparing'})]);
 assert.equal((await run('gooby_snapshot',[U,false])).orders[0].status,'Hazırlanıyor');
 await run('gooby_seller_order_update',[U,result.order.id,JSON.stringify({status:'shipped',trackingCode:'DEMO-TRACK-1',shippingCarrier:'Demo courier'})]);
 assert.equal((await run('gooby_snapshot',[U,false])).orders[0].status,'Yola çıktı');
 await run('gooby_seller_order_update',[U,result.order.id,JSON.stringify({status:'delivered'})]);
 assert.equal((await run('gooby_snapshot',[U,false])).orders[0].status,'Teslim edildi');
 const financial=(await sql("select gross_total,commission_total,seller_earnings,transfer_status from public.marketplace_seller_orders")).rows[0];
 assert.deepEqual(financial,{gross_total:11000,commission_total:1000,seller_earnings:10000,transfer_status:'not_ready'});
});

test('demo seller checkout rejects mixed Gooby baskets and regular PayTR checkout cannot accept seller items',async()=>{
 await run('gooby_seller_admin',[A,'create',JSON.stringify({userId:U,storeName:'Seller Store',sellerType:'individual',contactPhone:'05310000000'})]);
 await run('gooby_seller_admin',[A,'status',JSON.stringify({userId:U,status:'approved'})]);
 await command(U,'customer.save',{addresses:[addr]});
 await run('gooby_seller_product_save',[U,JSON.stringify({
  id:'seller-item',name:'Seller item',description:'',origin:'Türkiye',category:'gida',
  images:['/assets/cheese.jpg'],variants:[{id:'standard',label:'1 unit',sellerBasePrice:30000,stock:10}],revision:0
 })]);
 await sql("update public.products set published=true where id='seller-item'");
 const mixed={cart:[{productId:'seller-item',variantId:'standard',quantity:1},{productId:'cheese',variantId:'standard',quantity:1}],addressId:addr.id,coupon:'',note:'',leaveAtDoor:false,noBell:false,expectedTotal:0};
 await assert.rejects(run('gooby_marketplace_demo_checkout',[U,crypto.randomUUID(),JSON.stringify(mixed)]),/yalnızca onaylı üçüncü taraf satıcı ürünleri/);
 const regular={cart:[{productId:'seller-item',variantId:'standard',quantity:1}],addressId:addr.id,coupon:'',note:'',leaveAtDoor:false,noBell:false,expectedTotal:37900};
 await assert.rejects(reserve(U,crypto.randomUUID(),regular),/Üçüncü taraf satıcı ödemeleri henüz etkin değil\./);
 assert.equal((await sql('select count(*)::int n from public.orders')).rows[0].n,0);
 assert.equal(await stock(),10);
});


test('seller demo checkout rejects a stale buyer-visible total atomically',async()=>{
 await run('gooby_seller_admin',[A,'create',JSON.stringify({userId:U,storeName:'Seller Store',sellerType:'individual',contactPhone:'05310000000'})]);
 await run('gooby_seller_admin',[A,'status',JSON.stringify({userId:U,status:'approved'})]);
 await command(U,'customer.save',{addresses:[addr]});
 await run('gooby_seller_product_save',[U,JSON.stringify({id:'seller-price-check',name:'Price check item',description:'',origin:'Türkiye',category:'gida',images:['/assets/cheese.jpg'],variants:[{id:'standard',label:'1 item',sellerBasePrice:10000,stock:3}],revision:0})]);
 await sql("update public.products set published=true where id='seller-price-check'");
 const payload={cart:[{productId:'seller-price-check',variantId:'standard',quantity:1}],addressId:addr.id,coupon:'',note:'',leaveAtDoor:false,noBell:false,expectedTotal:10000};
 await assert.rejects(run('gooby_marketplace_demo_checkout',[U,crypto.randomUUID(),JSON.stringify(payload)]),/Fiyat değişti/);
 assert.equal((await sql("select stock from public.variants where product_id='seller-price-check'")).rows[0].stock,3);
 assert.equal((await sql("select count(*)::int n from public.orders")).rows[0].n,0);
 assert.equal((await sql("select count(*)::int n from private.payments")).rows[0].n,0);
});
