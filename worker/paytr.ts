import {z} from 'zod';
import type {Env,PaymentRecord} from './contracts';
import {HttpError,readBytes,rpc} from './db';

const encoder=new TextEncoder();
const merchantOrderId=z.string().regex(/^[a-f0-9]{32}$/);
const tokenPattern=/^[A-Za-z0-9_-]{16,500}$/;
export const isPaytr=(record:PaymentRecord)=>record.payment.token?.startsWith('paytr:')===true;
const correlation=(oid:string)=>'paytr:'+oid;
export function orderIdFromMerchant(oid:string){merchantOrderId.parse(oid);return `${oid.slice(0,8)}-${oid.slice(8,12)}-${oid.slice(12,16)}-${oid.slice(16,20)}-${oid.slice(20)}`;}
function credentials(env:Env){
 if(!env.PAYTR_MERCHANT_ID||!/^\d+$/.test(env.PAYTR_MERCHANT_ID)||!env.PAYTR_MERCHANT_KEY||!env.PAYTR_MERCHANT_SALT)throw new HttpError(503,'PayTR bağlantısı henüz tamamlanmadı.');
 return {id:env.PAYTR_MERCHANT_ID,key:env.PAYTR_MERCHANT_KEY,salt:env.PAYTR_MERCHANT_SALT};
}
export function requirePaytr(env:Env){
 credentials(env);
 if(!['sandbox','live'].includes(env.PAYMENT_MODE||''))throw new HttpError(503,'Online ödeme henüz açılmadı.');
 if(env.PAYMENT_MODE==='live'&&(env.SALES_ENABLED!=='true'||!env.TERMS_URL||!env.PRIVACY_URL||!env.MERCHANT_NAME))throw new HttpError(503,'Canlı satış ayarları tamamlanmadı.');
}
function base64(bytes:Uint8Array){return btoa(String.fromCharCode(...bytes));}
export async function signature(secret:string,value:string){
 const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return base64(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(value))));
}
async function verify(secret:string,value:string,hash:string){
 if(!/^[A-Za-z0-9+/]{43}=$/.test(hash))return false;
 const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 return crypto.subtle.verify('HMAC',key,Uint8Array.from(atob(hash),c=>c.charCodeAt(0)),encoder.encode(value));
}

// Discount allocation stays in integer kuruş. A discounted line is sent as a
// single bundle so unit-price rounding cannot change the payable total.
export function basket(order:PaymentRecord['order']){
 let remaining=order.discount;
 const rows:[string,string,number][]=order.items.map((item,index):[string,string,number]=>{
  const gross=item.price*item.quantity;
  const reduction=index===order.items.length-1?remaining:Math.min(remaining,Math.floor(order.discount*gross/order.subtotal));
  remaining-=reduction;
  return [`${item.name} (${item.quantity} adet)`,((gross-reduction)/100).toFixed(2),1];
 }).filter(row=>Number(row[1])>0);
 if(order.delivery)rows.push(['Teslimat',(order.delivery/100).toFixed(2),1]);
 if(rows.reduce((sum,row)=>sum+Math.round(Number(row[1])*100)*row[2],0)!==order.total)throw new HttpError(409,'Sipariş tutarı eşleşmiyor.');
 return base64(encoder.encode(JSON.stringify(rows)));
}

export async function initializePaytr(env:Env,order:PaymentRecord['order'],buyer:{email:string},ip:string){
 requirePaytr(env);
 const {id,key,salt}=credentials(env);
 if(order.test!==(env.PAYMENT_MODE==='sandbox'))throw new HttpError(409,'Ödeme ortamı siparişle eşleşmiyor.');
 if(!ip)throw new HttpError(400,'Ödeme bağlantısı için IP adresi alınamadı.');
 const oid=merchantOrderId.parse(order.id.replaceAll('-',''));
 const fields={merchant_id:id,user_ip:ip,merchant_oid:oid,email:buyer.email,payment_amount:String(order.total),user_basket:basket(order),no_installment:'1',max_installment:'0',currency:'TL',test_mode:order.test?'1':'0'};
 const paytr_token=await signature(key,Object.values(fields).join('')+salt);
 // Attach before contacting PayTR. A callback may arrive before the token
 // response is persisted, and retries must never initialize a second session.
 await rpc(env,'gooby_payment',{p_action:'attach',p_data:{orderId:order.id,token:correlation(oid)}});
 const returnUrl=`${env.APP_ORIGIN}/api/payments/paytr/return?order=${order.id}`;
 const response=await fetch('https://www.paytr.com/odeme/api/get-token',{
  method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
  body:new URLSearchParams({...fields,paytr_token,user_name:order.address.name,user_address:order.address.line+', '+order.address.district,user_phone:order.address.phone,merchant_ok_url:returnUrl,merchant_fail_url:returnUrl,timeout_limit:'30',debug_on:'0',lang:'tr'}),
  signal:AbortSignal.timeout(20000)
 });
 if(!response.ok)throw new HttpError(502,'PayTR yanıt vermedi. Yeni sipariş açmadan sipariş durumunu kontrol edin.');
 const raw=new TextDecoder().decode(await readBytes(response,8192));
 const result=z.object({status:z.string(),token:z.string().optional()}).parse(JSON.parse(raw));
 if(result.status!=='success'){
  await rpc(env,'gooby_payment',{p_action:'settle',p_data:{orderId:order.id,token:correlation(oid),amount:order.total,currency:'TRY',state:'failed',details:{provider:'paytr',initializationFailed:true}}});
  throw new HttpError(502,'PayTR ödeme oturumu açılamadı. Lütfen bilgilerinizi kontrol edin.');
 }
 if(!result.token||!tokenPattern.test(result.token))throw new HttpError(502,'PayTR ödeme bağlantısı doğrulanamadı.');
 const url='https://www.paytr.com/odeme/guvenli/'+result.token;
 await rpc(env,'gooby_payment',{p_action:'attach',p_data:{orderId:order.id,token:correlation(oid),checkoutUrl:url}});
 return url;
}

export async function paytrCallback(request:Request,env:Env){
 // Reconciliation remains available when new sales have been switched off.
 const {key,salt}=credentials(env);
 if(!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/x-www-form-urlencoded'))throw new HttpError(415,'Geçersiz bildirim biçimi.');
 const form=new URLSearchParams(new TextDecoder().decode(await readBytes(request,16384)));
 for(const name of form.keys())if(form.getAll(name).length!==1)throw new HttpError(400,'Tekrarlanan bildirim alanı.');
 const data=z.object({merchant_oid:merchantOrderId,status:z.enum(['success','failed']),total_amount:z.string().regex(/^\d{1,12}$/),hash:z.string(),test_mode:z.enum(['0','1']).optional(),currency:z.enum(['TL','TRY']).optional(),failed_reason_code:z.string().max(20).optional()}).parse(Object.fromEntries(form));
 if(!await verify(key,data.merchant_oid+salt+data.status+data.total_amount,data.hash))throw new HttpError(401,'Geçersiz PayTR imzası.');
 const orderId=orderIdFromMerchant(data.merchant_oid);
 const record=await rpc<PaymentRecord|null>(env,'gooby_order_payment',{p_order:orderId});
 if(!record||record.order.id!==orderId||record.payment.token!==correlation(data.merchant_oid))throw new HttpError(404,'PayTR siparişi bulunamadı.');
 if(record.order.test!==(data.test_mode==='1'))throw new HttpError(409,'Ödeme ortamı siparişle eşleşmiyor.');
 const amount=Number(data.total_amount);
 if(data.status==='success'&&amount!==record.order.total)throw new HttpError(409,'PayTR ödeme tutarı eşleşmiyor.');
 const state=data.status==='success'?'paid':'failed';
 if(!['paid','refund_pending','refunded'].includes(record.order.paymentStatus)&&record.order.paymentStatus!==state){
  await rpc(env,'gooby_payment',{p_action:'settle',p_data:{orderId,token:correlation(data.merchant_oid),amount:record.order.total,currency:'TRY',paymentId:'paytr:'+data.merchant_oid,state,details:{provider:'paytr',providerAmount:amount,test:record.order.test,...(data.failed_reason_code?{failureCode:data.failed_reason_code}:{})}}});
 }
 return new Response('OK',{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
}

export function paytrReturn(orderId:string){
 z.string().uuid().parse(orderId);
 // A browser redirect is not evidence of payment. Only the signed callback
 // changes order state. No user data or provider token is exposed here.
 return new Response(`<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gooby | Ödeme durumu</title><body style="font:16px system-ui;padding:32px;color:#123e2a"><h1>Ödeme durumunuzu kontrol edin</h1><p>Ödeme sonucu PayTR bildirimiyle doğrulanır. Güncel sonucu siparişlerinizde görebilirsiniz.</p><a href="/?payment=${orderId}#orders" target="_top">Siparişlerime dön</a></body></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'self' https://www.paytr.com"}});
}
