import type {Env,PaymentRecord} from './contracts';
import {HttpError,rpc} from './db';
const enc=new TextEncoder();
export async function hmac(secret:string,message:string){const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(message)))].map(x=>x.toString(16).padStart(2,'0')).join('');}
export function safeEqual(a:string,b:string){if(a.length!==b.length)return false;let difference=0;for(let i=0;i<a.length;i++)difference|=a.charCodeAt(i)^b.charCodeAt(i);return difference===0;}
export function decimal(value:number){return (value/100).toFixed(2);}
export function minor(value:unknown){const s=String(value);if(!/^\d+(\.\d{1,8})?$/.test(s))throw new HttpError(502,'Geçersiz ödeme tutarı.');const [whole,fraction='']=s.split('.');if(/[1-9]/.test(fraction.slice(2)))throw new HttpError(502,'Ödeme kuruş tutarı eşleşmiyor.');const n=Number(whole)*100+Number((fraction+'00').slice(0,2));if(!Number.isSafeInteger(n))throw new HttpError(502,'Geçersiz tutar.');return n;}
const trim=(v:unknown)=>String(v).includes('.')?String(v).replace(/0+$/,'').replace(/\.$/,''):String(v);
export async function responseSignature(secret:string,data:Record<string,unknown>,keys:string[]){if(typeof data.signature!=='string')return false;const value=keys.map(k=>k==='price'||k==='paidPrice'?trim(data[k]):String(data[k]??'')).join(':');return safeEqual(await hmac(secret,value),data.signature);}
function requireProvider(env:Env){if(!['sandbox','live'].includes(env.PAYMENT_MODE||'')||!env.IYZICO_API_KEY||!env.IYZICO_SECRET_KEY)throw new HttpError(503,'Online ödeme henüz açılmadı.');}
export function requirePayments(env:Env){requireProvider(env);if(env.PAYMENT_MODE==='live'&&(env.SALES_ENABLED!=='true'||!env.TERMS_URL||!env.PRIVACY_URL||!env.MERCHANT_NAME))throw new HttpError(503,'Canlı satış ayarları tamamlanmadı.');}
export async function iyzico(env:Env,path:string,payload:Record<string,unknown>){requireProvider(env);const body=JSON.stringify(payload),rnd=crypto.randomUUID();const signature=await hmac(env.IYZICO_SECRET_KEY!,rnd+path+body);const authorization=btoa(`apiKey:${env.IYZICO_API_KEY}&randomKey:${rnd}&signature:${signature}`);
 const base=env.PAYMENT_MODE==='live'?'https://api.iyzipay.com':'https://sandbox-api.iyzipay.com';
 const response=await fetch(base+path,{method:'POST',headers:{Authorization:'IYZWSv2 '+authorization,'x-iyzi-rnd':rnd,'Content-Type':'application/json'},body,signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new HttpError(502,'Ödeme sağlayıcısı yanıt vermedi. Sipariş durumunu kontrol edin.');return await response.json() as Record<string,any>;
}
export function hostedUrl(raw:unknown,mode:string){if(typeof raw!=='string')throw new HttpError(502,'Ödeme bağlantısı alınamadı.');const url=new URL(raw);const allowed=mode==='live'?['cpp.iyzipay.com','payment.iyzipay.com']:['sandbox-cpp.iyzipay.com','sandbox-payment.iyzipay.com'];if(url.protocol!=='https:'||!allowed.includes(url.hostname))throw new HttpError(502,'Ödeme bağlantısı doğrulanamadı.');return url.href;}
export async function initialize(env:Env,order:PaymentRecord['order'],buyer:{id:string;email:string},identityNumber:string,ip:string){
 requirePayments(env);
 const names=order.address.name.trim().split(/\s+/);if(names.length<2)throw new HttpError(400,'Adreste ad ve soyadınızı yazın.');
 // Allocate the discount in kuruş, preserving exact total and item-level refunds.
 let remainingDiscount=order.discount;const basketItems=order.items.map((item,index)=>{const gross=item.price*item.quantity;const reduction=index===order.items.length-1?remainingDiscount:Math.min(remainingDiscount,Math.floor(order.discount*gross/order.subtotal));remainingDiscount-=reduction;return{id:`${item.productId}:${item.variantId}`,name:item.name,category1:'Market',itemType:'PHYSICAL',price:decimal(gross-reduction)};}).filter(item=>minor(item.price)>0);
 if(order.delivery)basketItems.push({id:'delivery',name:'Teslimat',category1:'Hizmet',itemType:'VIRTUAL',price:decimal(order.delivery)});
 const address={contactName:order.address.name,city:'Aydın',country:'Turkey',address:order.address.line+', '+order.address.district};
 const data=await iyzico(env,'/payment/iyzipos/checkoutform/initialize/auth/ecom',{locale:'tr',conversationId:order.id,basketId:order.id,price:decimal(order.total),paidPrice:decimal(order.total),currency:'TRY',paymentGroup:'PRODUCT',enabledInstallments:[1],callbackUrl:`${env.APP_ORIGIN}/api/payments/callback?order=${order.id}`,buyer:{id:buyer.id,name:names.slice(0,-1).join(' '),surname:names.at(-1),identityNumber,email:buyer.email,gsmNumber:order.address.phone,registrationAddress:address.address,city:address.city,country:address.country,ip},shippingAddress:address,billingAddress:address,basketItems});
 if(data.status!=='success'){await rpc(env,'gooby_payment',{p_action:'init_failed',p_data:{orderId:order.id}});throw new HttpError(502,'Ödeme oturumu açılamadı. Lütfen bilgilerinizi kontrol edin.');}
 if(data.conversationId!==order.id||typeof data.token!=='string'||!await responseSignature(env.IYZICO_SECRET_KEY!,data,['conversationId','token']))throw new HttpError(502,'Ödeme yanıtı doğrulanamadı.');
 const url=hostedUrl(data.paymentPageUrl,env.PAYMENT_MODE!);await rpc(env,'gooby_payment',{p_action:'attach',p_data:{orderId:order.id,token:data.token,checkoutUrl:url}});return url;
}
export async function verifyWebhook(secret:string,payload:Record<string,unknown>,signature:string){const fields=['iyziEventType','iyziPaymentId','token','paymentConversationId','status'];if(fields.some(k=>!['string','number'].includes(typeof payload[k])))return false;return safeEqual(await hmac(secret,secret+fields.map(k=>payload[k]).join('')),signature);}
export async function reconcile(env:Env,record:PaymentRecord,overrideToken?:string){const token=overrideToken||record.payment.token;if(!token)return false;
 const mode=record.order.test?'sandbox':'live';if(env.PAYMENT_MODE!==mode)throw new HttpError(409,'Ödeme ortamı siparişle eşleşmiyor.');
 const data=await iyzico(env,'/payment/iyzipos/checkoutform/auth/ecom/detail',{locale:'tr',conversationId:record.order.id,token});
 if(data.status!=='success')return false;
 if(!await responseSignature(env.IYZICO_SECRET_KEY!,data,['paymentStatus','paymentId','currency','basketId','conversationId','paidPrice','price','token'])||data.token!==token||data.basketId!==record.order.id||data.conversationId!==record.order.id||data.currency!=='TRY'||minor(data.paidPrice)!==record.order.total||minor(data.price)!==record.order.total)throw new HttpError(502,'Ödeme sonucu doğrulanamadı.');
 const state=data.paymentStatus==='SUCCESS'?(Number(data.fraudStatus)===1?'paid':Number(data.fraudStatus)===0?'review':'failed'):data.paymentStatus==='FAILURE'?'failed':null;
 if(!state)return false;
 if(!record.payment.token)await rpc(env,'gooby_payment',{p_action:'attach',p_data:{orderId:record.order.id,token}});
 const transactions=Array.isArray(data.itemTransactions)?data.itemTransactions.map((x:Record<string,unknown>)=>({itemId:x.itemId,paymentTransactionId:x.paymentTransactionId,paidPrice:x.paidPrice})):[];
 await rpc(env,'gooby_payment',{p_action:'settle',p_data:{orderId:record.order.id,token,amount:minor(data.paidPrice),currency:data.currency,paymentId:String(data.paymentId),state,details:{transactions}}});return true;
}
