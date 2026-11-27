import {z} from 'zod';
import {commands,checkout,wholesaleCheckout,sellerProduct,sellerOrderUpdate,sellerAdminAction,sellerProductReview,type Env,type PaymentRecord} from './contracts';
import {rpc,authenticate,json,readJSON,readBytes,configured,requireConfig,HttpError,sameOrigin} from './db';
import {reconcile,verifyWebhook} from './iyzico';
import {initializePayment,reconcilePayment,requirePayments,paymentProvider,paymentsReady,validateIdentity,resumePaymentUrl} from './payment-provider';
import {isPaytr,paytrCallback,paytrReturn} from './paytr';
import {drainTransactionalMail,drainMarketingMail,mailTestReady,marketingMailEnabled,sendTestEmail,sendDemoEmail} from './mailer';
const cache=()=> (caches as CacheStorage&{default:Cache}).default;
async function handle(request:Request,env:Env,ctx:ExecutionContext){
 const url=new URL(request.url),path=url.pathname;
 if(path==='/api/config'&&request.method==='GET')return json({configured:configured(env),supabaseUrl:env.SUPABASE_URL||'',supabaseKey:env.SUPABASE_ANON_KEY||'',paymentMode:env.PAYMENT_MODE||'disabled',paymentProvider:paymentProvider(env),paymentsReady:paymentsReady(env),salesEnabled:env.SALES_ENABLED==='true',termsUrl:env.TERMS_URL||'',privacyUrl:env.PRIVACY_URL||'',merchantName:env.MERCHANT_NAME&&!/gooby/i.test(env.MERCHANT_NAME)?env.MERCHANT_NAME:'Sevgi Çiçekçilik',emailNotificationsEnabled:env.EMAIL_NOTIFICATIONS_ENABLED==='true'&&mailTestReady(env),emailTestReady:mailTestReady(env),marketingEmailEnabled:marketingMailEnabled(env)});
 if(path==='/api/health'&&request.method==='GET'){
  if(!configured(env))return json({status:'setup_required',database:'not_configured'},503);
  try{await rpc(env,'gooby_snapshot',{p_user:null,p_admin:false});return json({status:'ok',database:'connected'});}catch(e){return json({status:'degraded',database:'unavailable',reason:e instanceof HttpError?e.message:'Veri hizmeti yanıt vermedi.'},503);}
 }
 if(path==='/api/banners'&&request.method==='GET'){
  requireConfig(env);const admin=url.searchParams.get('admin')==='1';let user:{id:string;email:string}|null=null;if(admin)user=await authenticate(request,env);
  return json(await rpc(env,'gooby_banners',{p_user:user?.id||null,p_admin:admin,p_action:'list',p_data:{}}));
 }
 if(path==='/api/banners'&&request.method==='POST'){
  sameOrigin(request,env);const user=await authenticate(request,env);const body=z.object({action:z.enum(['save','delete']),data:z.record(z.string(),z.unknown())}).strict().parse(await readJSON(request,16384));
  return json(await rpc(env,'gooby_banners',{p_user:user.id,p_admin:true,p_action:body.action,p_data:body.data}));
 }
 if(path==='/api/banner-media'&&request.method==='POST'){
  sameOrigin(request,env);const user=await authenticate(request,env);const state=await rpc<{role:string}>(env,'gooby_snapshot',{p_user:user.id,p_admin:true});if(!['owner','manager'].includes(state.role))throw new HttpError(403,'Yönetim yetkisi gerekiyor.');if(!env.GOOBY_MEDIA)throw new HttpError(503,'Medya deposu henüz bağlanmadı.');
  const mime=request.headers.get('Content-Type')||'',allowed=['image/jpeg','image/png','image/webp','video/mp4','video/webm'],isVideo=mime.startsWith('video/'),limit=isVideo?50*1024*1024:10*1024*1024,length=Number(request.headers.get('Content-Length')||0);
  if(!allowed.includes(mime)||length>limit)throw new HttpError(400,'Görsel en fazla 10 MB, video MP4/WebM en fazla 50 MB.');
  const buffer=await readBytes(request,limit);if(buffer.byteLength<12||buffer.byteLength>limit)throw new HttpError(413,'Geçersiz dosya boyutu.');const bytes=new Uint8Array(buffer);
  const valid=mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:mime==='image/png'?bytes.slice(0,8).join(',')==='137,80,78,71,13,10,26,10':mime==='image/webp'?new TextDecoder().decode(bytes.slice(0,4))==='RIFF'&&new TextDecoder().decode(bytes.slice(8,12))==='WEBP':mime==='video/mp4'?new TextDecoder().decode(bytes.slice(4,8))==='ftyp':bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3;
  if(!valid)throw new HttpError(400,'Dosya içeriği seçilen türle eşleşmiyor.');
  const ext:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4','video/webm':'webm'},key=crypto.randomUUID()+'.'+ext[mime];await env.GOOBY_MEDIA.put(key,buffer,{httpMetadata:{contentType:mime,cacheControl:'public,max-age=31536000,immutable'}});return json({url:'/media/'+key});
 }
 if(path==='/api/catalog'&&request.method==='GET'){
  requireConfig(env);const key=new Request(url.origin+'/api/catalog');const cached=await cache().match(key);if(cached)return cached;
  const state=await rpc(env,'gooby_snapshot',{p_user:null,p_admin:false});const response=Response.json(state,{headers:{'Cache-Control':'public,max-age=30','X-Content-Type-Options':'nosniff'}});ctx.waitUntil(cache().put(key,response.clone()));return response;
 }
 if(path==='/api/seller/dashboard'&&request.method==='GET'){
  const user=await authenticate(request,env);
  return json(await rpc(env,'gooby_seller_dashboard',{p_user:user.id}));
 }
 if(path==='/api/seller/products'&&request.method==='POST'){
  sameOrigin(request,env);const user=await authenticate(request,env);
  const body=sellerProduct.parse(await readJSON(request,32768));
  const product=await rpc(env,'gooby_seller_product_save',{p_user:user.id,p_data:body});
  ctx.waitUntil(cache().delete(new Request(url.origin+'/api/catalog')));
  return json({product});
 }
 if(/^\/api\/seller\/orders\/[a-f0-9-]+$/.test(path)&&request.method==='PATCH'){
  sameOrigin(request,env);const user=await authenticate(request,env);
  const orderId=z.string().uuid().parse(path.split('/')[4]);
  const body=sellerOrderUpdate.parse(await readJSON(request,4096));
  return json(await rpc(env,'gooby_seller_order_update',{p_user:user.id,p_order:orderId,p_data:body}));
 }
 if(path==='/api/admin/sellers'&&request.method==='GET'){
  const user=await authenticate(request,env);
  return json(await rpc(env,'gooby_seller_admin_list',{p_user:user.id}));
 }
 if(/^\/api\/admin\/seller-products\/[a-zA-Z0-9_-]+$/.test(path)&&request.method==='PATCH'){
  sameOrigin(request,env);const user=await authenticate(request,env);
  const productId=z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/).parse(decodeURIComponent(path.split('/')[4]));
  const body=sellerProductReview.parse(await readJSON(request,4096));
  const product=await rpc(env,'gooby_seller_product_review',{p_user:user.id,p_product:productId,p_published:body.published});
  ctx.waitUntil(cache().delete(new Request(url.origin+'/api/catalog')));
  return json({product});
 }
 if(path==='/api/admin/sellers'&&request.method==='POST'){
  sameOrigin(request,env);const user=await authenticate(request,env);
  const body=sellerAdminAction.parse(await readJSON(request,8192));
  const result=await rpc(env,'gooby_seller_admin',{p_user:user.id,p_action:body.action,p_data:body.data});
  ctx.waitUntil(cache().delete(new Request(url.origin+'/api/catalog')));
  return json(result);
 }
 if(path==='/api/me'&&request.method==='GET'){const user=await authenticate(request,env);const state=await rpc<Record<string,unknown>>(env,'gooby_snapshot',{p_user:user.id,p_admin:url.searchParams.get('scope')==='admin'});const marketingSubscribed=await rpc<boolean>(env,'gooby_marketing_status',{p_user:user.id});return json({...state,user,marketingSubscribed});}
 if(path==='/api/orders'&&request.method==='GET'){
  const user=await authenticate(request,env);const before=z.string().datetime({offset:true}).parse(url.searchParams.get('before')),id=z.string().uuid().parse(url.searchParams.get('id'));
  return json(await rpc(env,'gooby_orders',{p_user:user.id,p_admin:url.searchParams.get('scope')==='admin',p_before:before,p_id:id}));
 }
 if(/^\/api\/orders\/[a-f0-9-]+\/payment$/.test(path)&&request.method==='GET'){
  const user=await authenticate(request,env),orderId=z.string().uuid().parse(path.split('/')[3]);
  const snapshot=await rpc<{orders:PaymentRecord['order'][]}>(env,'gooby_snapshot',{p_user:user.id,p_admin:false});
  const order=snapshot.orders.find(o=>o.id===orderId);if(!order)throw new HttpError(404,'Sipariş bulunamadı.');
  const record=await rpc<PaymentRecord|null>(env,'gooby_order_payment',{p_order:orderId});if(!record)throw new HttpError(404,'Ödeme bulunamadı.');
  if(record.order.paymentMethod==='marketplace_demo'||record.payment.details?.provider==='marketplace_demo')return json({paymentStatus:record.order.paymentStatus,provider:'marketplace_demo',url:null,demo:true,realFunds:false});
  try{await reconcilePayment(env,record);}catch{/* Preserve stored state and allow a safe retry. */}
  const refreshed=await rpc<PaymentRecord>(env,'gooby_order_payment',{p_order:orderId});return json({paymentStatus:refreshed.order.paymentStatus,provider:isPaytr(refreshed)?'paytr':'iyzico',url:refreshed.order.paymentStatus==='pending'&&Date.parse(refreshed.order.expiresAt)>Date.now()?refreshed.payment.checkout_url:null});
 }
 if(path==='/api/email/test'&&request.method==='POST'){
  sameOrigin(request,env);
  const user=await authenticate(request,env);
  if(!mailTestReady(env))throw new HttpError(503,'SMTP2GO ayarları eksik.');
  await rpc(env,'gooby_email_test_authorize',{p_user:user.id});
  try{await sendTestEmail(env,user.email);}catch{
   throw new HttpError(502,'Test e-postası SMTP2GO tarafından kabul edilmedi. SMTP2GO raporlarını kontrol edin.');
  }
  return json({ok:true,accepted:true,recipient:user.email});
 }
 if(path==='/api/email/demo'&&request.method==='POST'){
  sameOrigin(request,env);
  const user=await authenticate(request,env);
  if(!mailTestReady(env))throw new HttpError(503,'SMTP2GO ayarları eksik.');
  const body=z.object({kind:z.enum(['order_received','payment_confirmed','campaign'])}).strict().parse(await readJSON(request));
  await rpc(env,'gooby_email_test_authorize',{p_user:user.id});
  try{await sendDemoEmail(env,user.email,body.kind);}catch{throw new HttpError(502,'Demo e-postası kabul edilmedi. SMTP2GO raporlarını kontrol edin.');}
  return json({ok:true,accepted:true,recipient:user.email,demo:true});
 }
 if(path==='/api/marketing/audience'&&request.method==='GET'){
  const user=await authenticate(request,env);
  const audience=await rpc<Record<string,unknown>>(env,'gooby_marketing_audience',{p_owner:user.id});
  return json({...audience,deliveryEnabled:marketingMailEnabled(env)});
 }
 if(path==='/api/marketing/iys-approve'&&request.method==='POST'){
  sameOrigin(request,env);
  const user=await authenticate(request,env);
  const body=z.object({userId:z.string().uuid(),reference:z.string().trim().min(6).max(120)}).strict().parse(await readJSON(request));
  await rpc(env,'gooby_marketing_iys_approve',{p_owner:user.id,p_user:body.userId,p_reference:body.reference});
  return json({ok:true});
 }
 if(path==='/api/marketing/launch'&&request.method==='POST'){
  sameOrigin(request,env);
  const user=await authenticate(request,env);
  if(!marketingMailEnabled(env))throw new HttpError(409,'İYS ve gönderim hazırlıkları tamamlanmadan toplu e-posta gönderimi etkinleştirilemez.');
  const body=z.object({subject:z.string().trim().min(4).max(140),message:z.string().trim().min(10).max(2000)}).strict().parse(await readJSON(request));
  return json(await rpc(env,'gooby_marketing_launch',{p_owner:user.id,p_subject:body.subject,p_message:body.message}));
 }
 if(path==='/api/marketing/unsubscribe'&&(request.method==='GET'||request.method==='POST')){
  const token=request.method==='GET'?url.searchParams.get('token'):new URLSearchParams(new TextDecoder().decode(await readBytes(request,2048))).get('token');
  if(!token||!z.string().uuid().safeParse(token).success)throw new HttpError(400,'Geçersiz bağlantı.');
  const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
  if(request.method==='GET')return new Response('<!doctype html><html lang="tr"><meta charset="utf-8"><title>Sevgi Çiçekçilik abonelik</title><body style="font:16px Arial;margin:3rem"><h1>Sevgi Çiçekçilik</h1><p>Kampanya e-postası aboneliğinden çıkmak istiyor musunuz?</p><form method="POST" action="/api/marketing/unsubscribe"><input type="hidden" name="token" value="'+token+'"><button type="submit">E-posta aboneliğinden çık</button></form></body></html>',{headers});
  await rpc(env,'gooby_marketing_unsubscribe',{p_token:token});
  return new Response('<!doctype html><html lang="tr"><meta charset="utf-8"><title>Sevgi Çiçekçilik</title><body style="font:16px Arial;margin:3rem"><h1>Sevgi Çiçekçilik</h1><p>Kampanya e-postası aboneliğiniz sonlandırıldı. Sipariş bilgilendirme mesajları bu işlemden etkilenmez.</p></body></html>',{headers});
 }
 if(path==='/api/command'&&request.method==='POST'){
  sameOrigin(request,env);const user=await authenticate(request,env);const body=z.object({action:z.enum(Object.keys(commands) as [keyof typeof commands,...(keyof typeof commands)[]]),data:z.unknown()}).strict().parse(await readJSON(request));const data=commands[body.action].parse(body.data);
  if(body.action==='marketing.consent'){await rpc(env,'gooby_marketing_consent',{p_user:user.id,p_consent:(data as {consent:boolean}).consent});return json({ok:true});}
  await rpc(env,'gooby_command',{p_user:user.id,p_action:body.action,p_data:data});if(/^(product|campaign|delivery)\./.test(body.action))ctx.waitUntil(cache().delete(new Request(url.origin+'/api/catalog')));return json({ok:true});
 }
 if(path==='/api/wholesale/checkout'&&request.method==='POST'){
  sameOrigin(request,env);const user=await authenticate(request,env);const {key,consent,...data}=wholesaleCheckout.parse(await readJSON(request));
  const result=await rpc<{created:boolean;order:PaymentRecord['order']}>(env,'gooby_wholesale_reserve',{p_user:user.id,p_key:key,p_data:data});
  ctx.waitUntil(cache().delete(new Request(url.origin+'/api/catalog')));
  return json({orderId:result.order.id,paymentStatus:result.order.paymentStatus});
 }
 if(path==='/api/marketplace/demo-checkout'&&request.method==='POST'){
  sameOrigin(request,env);const user=await authenticate(request,env);
  const {key,consent,...data}=checkout.parse(await readJSON(request));
  const result=await rpc<{order:{id:string;paymentStatus:string};demo:boolean;realFunds:boolean}>(
   env,'gooby_marketplace_demo_checkout',{p_user:user.id,p_key:key,p_data:data}
  );
  ctx.waitUntil(cache().delete(new Request(url.origin+'/api/catalog')));
  return json({orderId:result.order.id,paymentStatus:result.order.paymentStatus,demo:result.demo,realFunds:result.realFunds});
 }
 if(path==='/api/checkout'&&request.method==='POST'){
  sameOrigin(request,env);const user=await authenticate(request,env);requirePayments(env);const input=checkout.parse(await readJSON(request));
  // Only the legacy iyzico adapter requires identity. Never store or log it.
  const {key,identityNumber,consent,...data}=input;validateIdentity(env,identityNumber);
  const reserved=await rpc<{created:boolean;order:PaymentRecord['order'];checkoutUrl?:string}>(env,'gooby_reserve',{p_user:user.id,p_key:key,p_data:data,p_test:env.PAYMENT_MODE==='sandbox'});
  if(!reserved.created){if(reserved.order.paymentStatus!=='pending')return json({orderId:reserved.order.id,paymentStatus:reserved.order.paymentStatus});if(reserved.checkoutUrl)return json({orderId:reserved.order.id,url:resumePaymentUrl(reserved.checkoutUrl,reserved.order.id)});throw new HttpError(409,'Ödeme başlatılıyor. Yeni sipariş açmadan siparişlerinizi kontrol edin.');}
  const paymentUrl=await initializePayment(env,reserved.order,user,identityNumber,request.headers.get('CF-Connecting-IP')||'');return json({orderId:reserved.order.id,url:paymentUrl});
 }
 if(path==='/api/payments/paytr/callback'&&request.method==='POST'){requireConfig(env);return paytrCallback(request,env);}
 if(path==='/api/payments/paytr/return'&&request.method==='GET')return paytrReturn(z.string().uuid().parse(url.searchParams.get('order')));
 if(path==='/api/payments/callback'&&request.method==='POST'){
  requireConfig(env);const raw=new TextDecoder().decode(await readBytes(request,8192));const token=z.string().min(8).max(500).parse(new URLSearchParams(raw).get('token'));const orderId=z.string().uuid().parse(url.searchParams.get('order'));
  const record=await rpc<PaymentRecord|null>(env,'gooby_payment_lookup',{p_token:token,p_order:orderId});if(!record||record.order.id!==orderId)throw new HttpError(404,'Ödeme bulunamadı.');await reconcile(env,record,token);
  return Response.redirect(`${env.APP_ORIGIN}/?payment=${orderId}#orders`,303);
 }
 if(path==='/api/payments/webhook'&&request.method==='POST'){
  requireConfig(env);const body=await readJSON(request,16384);if(!env.IYZICO_SECRET_KEY||!await verifyWebhook(env.IYZICO_SECRET_KEY,body,request.headers.get('X-IYZ-SIGNATURE-V3')||''))throw new HttpError(401,'Geçersiz imza.');
  const record=await rpc<PaymentRecord|null>(env,'gooby_payment_lookup',{p_token:body.token,p_order:body.paymentConversationId});if(!record)throw new HttpError(404,'Ödeme bulunamadı.');await reconcile(env,record,body.token);return json({ok:true});
 }
 if(path==='/api/media'&&request.method==='POST'){
  sameOrigin(request,env);const user=await authenticate(request,env);const state=await rpc<{role:string|null}>(env,'gooby_snapshot',{p_user:user.id,p_admin:false});let canUpload=['owner','manager','catalog'].includes(state.role||'');if(!canUpload){try{const seller=await rpc<{seller:{status:string}}>(env,'gooby_seller_dashboard',{p_user:user.id});canUpload=seller.seller.status==='approved';}catch{canUpload=false;}}if(!canUpload)throw new HttpError(403,'Onaylı satıcı veya ürün yönetimi yetkisi gerekiyor.');if(!env.GOOBY_MEDIA)throw new HttpError(503,'Görsel deposu henüz bağlanmadı.');
  const mime=request.headers.get('Content-Type')||'',length=Number(request.headers.get('Content-Length')||0);if(!['image/jpeg','image/png','image/webp'].includes(mime)||length>3*1024*1024)throw new HttpError(400,'JPG, PNG veya WebP · en fazla 3 MB.');const buffer=await readBytes(request,3*1024*1024);if(buffer.byteLength>3*1024*1024||buffer.byteLength<12)throw new HttpError(413,'Geçersiz görsel boyutu.');const bytes=new Uint8Array(buffer);const valid=mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:mime==='image/png'?bytes.slice(0,8).join(',')==='137,80,78,71,13,10,26,10':new TextDecoder().decode(bytes.slice(0,4))==='RIFF'&&new TextDecoder().decode(bytes.slice(8,12))==='WEBP';if(!valid)throw new HttpError(400,'Dosya içeriği görsel türüyle eşleşmiyor.');const key=crypto.randomUUID()+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[mime]);await env.GOOBY_MEDIA.put(key,buffer,{httpMetadata:{contentType:mime,cacheControl:'public,max-age=31536000,immutable'}});return json({url:'/media/'+key});
 }
 if(path.startsWith('/media/')&&request.method==='GET'){
  const key=path.slice(7);if(!/^[a-zA-Z0-9_-]+\.(jpg|png|webp|mp4|webm)$/.test(key)||!env.GOOBY_MEDIA)return new Response('Not found',{status:404});const cached=await cache().match(request);if(cached)return cached;const obj=await env.GOOBY_MEDIA.get(key);if(!obj)return new Response('Not found',{status:404});const headers=new Headers();obj.writeHttpMetadata(headers);headers.set('ETag',obj.httpEtag);headers.set('X-Content-Type-Options','nosniff');const response=new Response(obj.body,{headers});ctx.waitUntil(cache().put(request,response.clone()));return response;
 }
 if(path.startsWith('/api/'))return json({error:'Bulunamadı.'},404);
 const response=await env.ASSETS.fetch(request);const headers=new Headers(response.headers);headers.set('X-Content-Type-Options','nosniff');headers.set('Referrer-Policy','strict-origin-when-cross-origin');headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=(self)');headers.set('Content-Security-Policy',`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org; connect-src 'self' ${env.SUPABASE_URL||''}; font-src 'self'; frame-src 'self' https://www.paytr.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`);return new Response(response.body,{status:response.status,headers});
}
export default {
 async fetch(request:Request,env:Env,ctx:ExecutionContext){try{return await handle(request,env,ctx);}catch(e){if(e instanceof z.ZodError)return json({error:'Bilgilerinizi kontrol edin.',details:e.issues.map(x=>({field:x.path.join('.'),message:x.message}))},400);if(e instanceof HttpError)return json({error:e.message},e.status);console.error('gooby_request_failed',{path:new URL(request.url).pathname,error:e instanceof Error?e.name:'UnknownError'});return json({error:'İşlem tamamlanamadı. Sipariş durumunuzu kontrol edin ve tekrar deneyin.'},503);}},
 async scheduled(_event:ScheduledController,env:Env,ctx:ExecutionContext){if(!configured(env))return;ctx.waitUntil(drainTransactionalMail(env).catch(()=>console.error('gooby_mail_batch_failed')));ctx.waitUntil(drainMarketingMail(env).catch(()=>console.error('gooby_marketing_batch_failed')));ctx.waitUntil((async()=>{const records=await rpc<PaymentRecord[]>(env,'gooby_pending_payments');for(const record of records){try{await reconcilePayment(env,record);await rpc(env,'gooby_payment',{p_action:'expire',p_data:{orderId:record.order.id}});}catch{console.error('gooby_reconciliation_pending',{orderId:record.order.id});}finally{await rpc(env,'gooby_payment',{p_action:'touch',p_data:{orderId:record.order.id}});}}})());}
};
