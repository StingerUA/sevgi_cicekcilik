import type {Product, CartItem, Store} from './catalog';

export type WholesaleTier = {minQuantity:number;price:number};
export type WholesaleRule = {enabled:boolean;minimum:number;step:number;tiers:WholesaleTier[]};
export type BusinessProfile = {companyName:string;businessType:'restaurant'|'cafe'|'hotel'|'catering'|'other';taxNumber:string;taxOffice:string;contactName:string;phone:string;invoiceAddress:string};
export type BusinessAccount = {userId:string;profile:BusinessProfile;status:'pending'|'approved'|'rejected'|'suspended';revision:number;createdAt:string;updatedAt:string;email?:string};
export type WholesaleState = {account:BusinessAccount|null;accounts:BusinessAccount[];products:Product[]};
export const businessTypes = [{id:'restaurant',name:'Restoran'},{id:'cafe',name:'Kafe'},{id:'hotel',name:'Otel'},{id:'catering',name:'Catering'},{id:'other',name:'Diğer işletme'}] as const;
export const businessStatus = {pending:'Onay bekliyor',approved:'Onaylı',rejected:'Reddedildi',suspended:'Askıya alındı'};
export function wholesalePrice(rule:WholesaleRule|undefined, quantity:number):number|null {
 if(!rule?.enabled||!Number.isSafeInteger(quantity)||quantity<rule.minimum||quantity>1000000||(quantity-rule.minimum)%rule.step!==0)return null;
 return [...rule.tiers].sort((a,b)=>b.minQuantity-a.minQuantity).find(t=>quantity>=t.minQuantity)?.price??null;
}
export function wholesaleRuleError(rule:WholesaleRule):string|null {
 if(!rule.enabled)return null;
 if(!Number.isSafeInteger(rule.minimum)||rule.minimum<1||rule.minimum>1000000||!Number.isSafeInteger(rule.step)||rule.step<1||rule.step>1000000)return 'Minimum miktar ve artış adımı pozitif tam sayı olmalı.';
 const tiers=[...rule.tiers].sort((a,b)=>a.minQuantity-b.minQuantity);
 if(!tiers.length||tiers.length>20||tiers[0].minQuantity!==rule.minimum)return 'İlk fiyat kademesi minimum sipariş miktarından başlamalı.';
 if(tiers.some((t,i)=>!Number.isSafeInteger(t.minQuantity)||t.minQuantity>1000000||t.minQuantity<rule.minimum||(t.minQuantity-rule.minimum)%rule.step!==0||!Number.isSafeInteger(t.price)||t.price<1||t.price>100000000||(i>0&&(t.minQuantity===tiers[i-1].minQuantity||t.price>tiers[i-1].price))))return 'Kademeler benzersiz ve artan miktarda, fiyatlar azalan veya aynı olmalı. Miktarlar sipariş adımına uymalı.';
 return null;
}
export function wholesaleLines(products:Product[],cart:CartItem[]){
 return cart.flatMap(item=>{const product=products.find(p=>p.id===item.productId),variant=product?.variants.find(v=>v.id===item.variantId);return product&&variant?[{...item,product,variant,price:wholesalePrice(variant.wholesale,item.quantity)}]:[];});
}
export function wholesaleTotals(products:Product[],cart:CartItem[],delivery:Store['delivery']){
 const lines=wholesaleLines(products,cart),subtotal=lines.reduce((s,l)=>s+(l.price??0)*l.quantity,0);
 const fee=subtotal===0||subtotal>=delivery.freeOver?0:delivery.fee;
 return {subtotal,discount:0,delivery:fee,total:subtotal+fee};
}
