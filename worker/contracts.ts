import {z} from 'zod';
import {wholesaleRuleError} from '../lib/wholesale';
const id=z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/);
const text=(max:number)=>z.string().trim().max(max);
const money=z.number().int().min(0).max(100000000);
const image=z.string().max(500).refine(v=>/^\/assets\/[a-zA-Z0-9_./-]+$/.test(v)||/^\/media\/[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(v),'Geçersiz görsel');
const address=z.object({id:z.string().uuid(),label:text(30),name:text(100).min(2).refine(v=>v.trim().split(/\s+/).length>=2,'Ad ve soyad girin'),phone:text(30).regex(/^\+?[\d ()-]{10,25}$/),district:text(80).min(2),line:text(500).min(8),details:text(500),lat:z.number().min(-90).max(90).optional(),lng:z.number().min(-180).max(180).optional()}).strict();
const preferences=z.object({email:z.boolean(),push:z.boolean(),sms:z.boolean(),theme:z.enum(['light','dark']),language:z.enum(['tr','en','ru']).default('tr')}).strict();
const wholesaleRule=z.object({enabled:z.boolean(),minimum:z.number().int().min(1).max(1000000),step:z.number().int().min(1).max(1000000),tiers:z.array(z.object({minQuantity:z.number().int().min(1).max(1000000),price:money.refine(x=>x>0)}).strict()).max(20)}).strict().refine(v=>!wholesaleRuleError(v),'Toptan fiyat kademelerini kontrol edin');
const variant=z.object({id,label:text(80).min(1),price:money.refine(x=>x>0),oldPrice:money.optional(),stock:z.number().int().min(0).max(1000000),wholesale:wholesaleRule.optional()}).strict().refine(v=>!v.oldPrice||v.oldPrice>v.price,'Eski fiyat daha yüksek olmalı');
export const product=z.object({id,name:text(100).min(2),description:text(5000),origin:text(100),category:z.enum(['gul-buketleri','ithal-guller','mevsim-buketleri','gerbera-buketleri','karisik-buketler','kutuda-cicek','orkideler','saksi-cicekleri','teraryum-bonsai-kaktus','cicek-cikolata','isteme-nisan','dogum-gunu','yeni-bebek','gecmis-olsun','gelin-arabasi','organizasyon','celenkler','ozel-tasarimlar','gida','peynir','zeytin','bal','dogal','sarkuteri','kuruyemis','firin','yoresel','ev-yasam','mutfak','elektronik','beyaz-esya','kozmetik','giyim','bebek-cocuk','spor','evcil-hayvan','kitap-kirtasiye','bahce-tamir','oto']),images:z.array(image).min(1).max(6),variants:z.array(variant).min(1).max(20),published:z.boolean(),retailEnabled:z.boolean().optional(),featured:z.boolean(),badge:text(60).optional(),revision:z.number().int().min(0).optional()}).strict().refine(p=>new Set(p.variants.map(v=>v.id)).size===p.variants.length,'Tekrarlanan seçenek');
const sellerVariant=z.object({id,label:text(80).min(1),sellerBasePrice:money.refine(x=>x>0),oldPrice:money.optional(),stock:z.number().int().min(0).max(1000000)}).strict().refine(v=>!v.oldPrice||v.oldPrice>v.sellerBasePrice,'Eski fiyat satıcı fiyatından yüksek olmalı');
export const sellerProduct=z.object({
 id,name:text(100).min(2),description:text(5000),origin:text(100),category:z.enum(['gul-buketleri','ithal-guller','mevsim-buketleri','gerbera-buketleri','karisik-buketler','kutuda-cicek','orkideler','saksi-cicekleri','teraryum-bonsai-kaktus','cicek-cikolata','isteme-nisan','dogum-gunu','yeni-bebek','gecmis-olsun','gelin-arabasi','organizasyon','celenkler','ozel-tasarimlar','gida','peynir','zeytin','bal','dogal','sarkuteri','kuruyemis','firin','yoresel','ev-yasam','mutfak','elektronik','beyaz-esya','kozmetik','giyim','bebek-cocuk','spor','evcil-hayvan','kitap-kirtasiye','bahce-tamir','oto']),
 images:z.array(image).min(1).max(6),variants:z.array(sellerVariant).min(1).max(20),
 translations:z.object({
  tr:z.object({name:text(100).min(2),description:text(5000)}).strict().optional(),
  en:z.object({name:text(100).min(2),description:text(5000)}).strict().optional(),
  ru:z.object({name:text(100).min(2),description:text(5000)}).strict().optional()
 }).strict().optional(),revision:z.number().int().min(0).optional()
}).strict().refine(p=>new Set(p.variants.map(v=>v.id)).size===p.variants.length,'Tekrarlanan seçenek');
export const sellerOrderUpdate=z.object({
 status:z.enum(['preparing','shipped','delivered']),
 trackingCode:text(120).optional(),shippingCarrier:text(120).optional()
}).strict().refine(v=>v.status!=='shipped'||!!v.trackingCode?.trim(),'Kargo takip numarası zorunludur.');
export const sellerAdminAction=z.object({
 action:z.enum(['create','status','paytr-enable']),
 data:z.object({
  userId:z.string().uuid().optional(),email:z.string().email().max(254).optional(),
  storeName:text(120).optional(),sellerType:z.enum(['individual','company']).optional(),
  contactPhone:text(30).optional(),status:z.enum(['pending','approved','rejected','suspended']).optional(),
  paytrSubmerchantId:text(120).optional()
 }).strict().refine(v=>!!v.userId||!!v.email,'Kullanıcı hesabı veya e-posta gerekli.')
}).strict();
export const sellerProductReview=z.object({published:z.boolean()}).strict();
const campaign=z.object({id,name:text(150).min(2),description:text(1000),code:z.string().min(2).max(40).regex(/^[A-Z0-9_-]+$/),amount:money.refine(x=>x>0),min:money,active:z.boolean(),firstOrderOnly:z.boolean().optional()}).strict().refine(c=>c.min>=c.amount,'Minimum sepet indirimi karşılamalı');
export const businessProfile=z.object({companyName:text(150).min(2),businessType:z.enum(['restaurant','cafe','hotel','catering','other']),taxNumber:z.string().regex(/^\d{10,11}$/),taxOffice:text(100).min(2),contactName:text(100).min(2),phone:text(30).regex(/^\+?[\d ()-]{10,25}$/),invoiceAddress:text(500).min(8)}).strict();
export const commands={
 'wholesale.apply':z.object({profile:businessProfile,revision:z.number().int().min(0)}).strict(),
 'wholesale.review':z.object({userId:z.string().uuid(),status:z.enum(['approved','rejected','suspended']),revision:z.number().int().positive()}).strict(),
 'wholesale.payment.confirm':z.object({id:z.string().uuid(),reference:text(200).min(6)}).strict(),
 'customer.save':z.object({profile:z.object({name:text(100),phone:text(30)}).strict().optional(),addresses:z.array(address).max(20).optional(),favorites:z.array(id).max(200).optional(),preferences:preferences.optional()}).strict(),
 'product.save':product,
 'product.hide':z.object({id}).strict(),
 'campaign.save':campaign,
 'delivery.save':z.object({fee:money,minimum:money,freeOver:money.refine(x=>x>0),districts:z.array(text(80).min(2)).min(1).max(50),revision:z.number().int().positive()}).strict(),
 'ticket.create':z.object({topic:text(60).min(2),subject:text(120).min(2),body:text(5000).min(5)}).strict(),
 'ticket.status':z.object({id:z.string().uuid(),status:z.enum(['Yeni','İnceleniyor','Çözüldü'])}).strict(),
 'order.status':z.object({id:z.string().uuid(),status:z.enum(['Alındı','Hazırlanıyor','Yola çıktı','Teslim edildi','İptal edildi'])}).strict(),
 'marketing.consent':z.object({consent:z.boolean()}).strict(),
 'deletion.request':z.object({}).strict(),
};
export const checkout=z.object({key:z.string().uuid(),cart:z.array(z.object({productId:id,variantId:id,quantity:z.number().int().min(1).max(100)}).strict()).min(1).max(50),addressId:z.string().uuid(),coupon:z.string().max(40).transform(v=>v.trim().toUpperCase()),note:text(1000),leaveAtDoor:z.boolean(),noBell:z.boolean(),expectedTotal:money.refine(x=>x>0),identityNumber:z.string().regex(/^\d{11}$/).optional(),consent:z.literal(true)}).strict();
export const wholesaleCheckout=z.object({key:z.string().uuid(),cart:z.array(z.object({productId:id,variantId:id,quantity:z.number().int().min(1).max(1000000)}).strict()).min(1).max(50),addressId:z.string().uuid(),note:text(1000),expectedTotal:money.refine(x=>x>0),consent:z.literal(true)}).strict();
export type Env={ASSETS:Fetcher;GOOBY_MEDIA?:R2Bucket;SUPABASE_URL?:string;SUPABASE_ANON_KEY?:string;SUPABASE_SERVICE_ROLE_KEY?:string;APP_ORIGIN?:string;PAYMENT_MODE?:'disabled'|'sandbox'|'live';PAYMENT_PROVIDER?:'paytr'|'iyzico';PAYTR_MERCHANT_ID?:string;PAYTR_MERCHANT_KEY?:string;PAYTR_MERCHANT_SALT?:string;SALES_ENABLED?:string;IYZICO_API_KEY?:string;IYZICO_SECRET_KEY?:string;SMTP2GO_API_KEY?:string;MAIL_FROM?:string;EMAIL_NOTIFICATIONS_ENABLED?:string;MARKETING_EMAIL_ENABLED?:string;TERMS_URL?:string;PRIVACY_URL?:string;MERCHANT_NAME?:string};
export type PaymentRecord={order:{id:string;test:boolean;total:number;subtotal:number;discount:number;delivery:number;expiresAt:string;paymentStatus:string;paymentMethod?:string;items:{name:string;price:number;quantity:number;productId:string;variantId:string}[];address:{name:string;phone:string;line:string;district:string}};payment:{token:string|null;checkout_url:string|null;payment_id:string|null;details:Record<string,unknown>}};
