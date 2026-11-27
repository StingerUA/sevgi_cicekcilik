export type Category = { id: string; parentId?: string; name: string; short: string; image: string; color: string };
import type {WholesaleRule,WholesaleState,BusinessProfile} from './wholesale';
export type Variant = { id: string; label: string; price: number; oldPrice?: number; stock: number; wholesale?:WholesaleRule; sellerBasePrice?:number };
export type ProductTranslation = { name: string; description: string };
export type Product = { revision?: number; id: string; name: string; description: string; translations?:Partial<Record<'tr'|'en'|'ru',ProductTranslation>>; sellerId?:string; sellerName?:string; category: string; origin: string; images: string[]; variants: Variant[]; published: boolean; featured: boolean; badge?: string; retailEnabled?:boolean };
export type CartItem = { productId: string; variantId: string; quantity: number };
export type Address = { id: string; label: string; name: string; phone: string; district: string; line: string; details: string; lat?: number; lng?: number };
export type OrderStatus = 'Alındı' | 'Hazırlanıyor' | 'Yola çıktı' | 'Teslim edildi' | 'İptal edildi';
export type Order = { id: string; createdAt: string; status: OrderStatus; items: { name: string; unit: string; quantity: number; price: number; image: string; productId: string; variantId: string; sellerId?:string; sellerName?:string }[]; subtotal: number; discount: number; delivery: number; total: number; address: Address; note: string; leaveAtDoor: boolean; noBell: boolean; test: boolean; paymentStatus?: string; expiresAt?: string; channel?:'retail'|'wholesale';business?:BusinessProfile;paymentMethod?:string };
export type Campaign = { id: string; name: string; description: string; code: string; amount: number; min: number; active: boolean; firstOrderOnly?: boolean };
export type Ticket = { id: string; topic: string; subject: string; body: string; createdAt: string; status: 'Yeni'|'İnceleniyor'|'Çözüldü' };
export type Store = { version: 1; products: Product[]; cart: CartItem[]; wholesale?:WholesaleState; favorites: string[]; addresses: Address[]; selectedAddress: string; orders: Order[]; campaigns: Campaign[]; profile: { name: string; email: string; phone: string; preview: boolean }; preferences: { email: boolean; push: boolean; sms: boolean; theme: 'light'|'dark'; language:'tr'|'en'|'ru' }; delivery: { revision?: number; fee: number; freeOver: number; minimum: number; districts: string[] }; tickets: Ticket[] };
export const categories: Category[] = [
 {id:'all',name:'Tüm çiçekler',short:'Tümü',image:'',color:'#f8f2f0'},
 {id:'buketler',name:'Çiçek buketleri',short:'Buketler',image:'',color:'#f8eeee'},
 {id:'gul-buketleri',parentId:'buketler',name:'Gül buketleri',short:'Güller',image:'',color:'#f7e9eb'},
 {id:'ithal-guller',parentId:'buketler',name:'İthal güller',short:'İthal güller',image:'',color:'#f6e8ec'},
 {id:'mevsim-buketleri',parentId:'buketler',name:'Mevsim buketleri',short:'Mevsim',image:'',color:'#f4f0e8'},
 {id:'gerbera-buketleri',parentId:'buketler',name:'Gerbera buketleri',short:'Gerbera',image:'',color:'#f8efe5'},
 {id:'karisik-buketler',parentId:'buketler',name:'Karışık buketler',short:'Karışık',image:'',color:'#f1eee8'},
 {id:'kutuda-cicek',name:'Kutuda çiçek',short:'Kutuda çiçek',image:'',color:'#f7edf0'},
 {id:'orkideler',name:'Orkideler',short:'Orkideler',image:'',color:'#f2edf4'},
 {id:'saksi-cicekleri',name:'Saksı çiçekleri',short:'Saksı çiçekleri',image:'',color:'#edf2e9'},
 {id:'teraryum-bonsai-kaktus',name:'Teraryum & bonsai',short:'Teraryum',image:'',color:'#eef1e9'},
 {id:'celenkler',name:'Çelenkler',short:'Çelenkler',image:'',color:'#edf1e9'},
];
export const initialProducts: Product[] = [
 {
  id:'demo-red-rose-11',name:'11 Kırmızı Gül Buketi',description:'Kırmızı güller, doğal yeşillikler ve sade ambalajla hazırlanan örnek buket.',category:'gul-buketleri',origin:'Aydın',images:['https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=1000&q=85'],variants:[{id:'standard',label:'11 dal',price:129000,stock:12}],published:true,featured:true,badge:'DEMO',
  translations:{en:{name:'11 Red Rose Bouquet',description:'A sample bouquet of red roses with fresh greenery and simple wrapping.'},ru:{name:'Букет из 11 красных роз',description:'Демонстрационный букет красных роз с зеленью и лаконичной упаковкой.'}}
 },
 {
  id:'demo-pink-seasonal',name:'Pembe Mevsim Buketi',description:'Pembe ve beyaz mevsim çiçeklerinden oluşan, günün renklerine göre hazırlanan örnek buket.',category:'mevsim-buketleri',origin:'Aydın',images:['https://images.unsplash.com/photo-1520763185298-1b434c919102?w=1000&q=85'],variants:[{id:'standard',label:'Standart',price:99000,stock:10}],published:true,featured:true,badge:'DEMO',
  translations:{en:{name:'Pink Seasonal Bouquet',description:'A sample bouquet of pink and white seasonal flowers.'},ru:{name:'Розовый сезонный букет',description:'Демонстрационный букет из розовых и белых сезонных цветов.'}}
 },
 {
  id:'demo-mixed-bouquet',name:'Renkli Karışık Buket',description:'Canlı renklerde çiçekler ve yeşilliklerle hazırlanan neşeli örnek aranjman.',category:'karisik-buketler',origin:'Aydın',images:['https://images.unsplash.com/photo-1563241527-3004b7be0ffd?w=1000&q=85'],variants:[{id:'standard',label:'Standart',price:115000,stock:8}],published:true,featured:true,badge:'DEMO',
  translations:{en:{name:'Colourful Mixed Bouquet',description:'A cheerful sample arrangement with colourful flowers and greenery.'},ru:{name:'Яркий сборный букет',description:'Яркая демонстрационная композиция из разных цветов и зелени.'}}
 },
 {
  id:'demo-gerbera',name:'Gerbera Bahçesi',description:'Renkli gerberalardan oluşan, sade ve ferah görünümlü örnek buket.',category:'gerbera-buketleri',origin:'Aydın',images:['https://images.unsplash.com/photo-1487070183336-b863922373d4?w=1000&q=85'],variants:[{id:'standard',label:'9 dal',price:89000,stock:9}],published:true,featured:false,badge:'DEMO',
  translations:{en:{name:'Gerbera Garden',description:'A fresh-looking sample bouquet of colourful gerberas.'},ru:{name:'Букет «Сад гербер»',description:'Лёгкий демонстрационный букет из разноцветных гербер.'}}
 },
 {
  id:'demo-white-box',name:'Kutuda Beyaz Çiçekler',description:'Beyaz çiçeklerle hazırlanan, hediye etmeye hazır örnek kutu aranjmanı.',category:'kutuda-cicek',origin:'Aydın',images:['https://images.unsplash.com/photo-1525310072745-f49212b5ac6d?w=1000&q=85'],variants:[{id:'standard',label:'Orta boy',price:159000,stock:6}],published:true,featured:false,badge:'DEMO',
  translations:{en:{name:'White Flowers in a Box',description:'A sample gift-ready flower box in elegant white tones.'},ru:{name:'Белые цветы в коробке',description:'Демонстрационная подарочная композиция в белых тонах.'}}
 },
 {
  id:'demo-orchid',name:'Çift Dal Mor Orkide',description:'Dekoratif saksıda iki dallı mor orkide için örnek ürün sunumu.',category:'orkideler',origin:'Aydın',images:['https://images.unsplash.com/photo-1501004318641-b39e6451bec6?w=1000&q=85'],variants:[{id:'standard',label:'2 dal',price:139000,stock:5}],published:true,featured:false,badge:'DEMO',
  translations:{en:{name:'Two-Stem Purple Orchid',description:'A sample presentation of a two-stem purple orchid in a decorative pot.'},ru:{name:'Фиолетовая орхидея, 2 ветви',description:'Демонстрационный товар: двухветочная орхидея в декоративном горшке.'}}
 }
];

export const initialStore:Store={
 version:1,
 products:initialProducts,
 cart:[],
 favorites:[],
 addresses:[],
 selectedAddress:'',
 orders:[],
 campaigns:[],
 profile:{name:'',email:'',phone:'',preview:false},
 preferences:{email:false,push:false,sms:false,theme:'light',language:'tr'},
 delivery:{fee:4900,freeOver:150000,minimum:0,districts:['Efeler','Umurlu','İncirliova','Germencik','Köşk','Nazilli','Söke','Kuşadası']},
 tickets:[]
};
export const money=(value:number)=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY',maximumFractionDigits:2}).format(value/100);
export const statuses:OrderStatus[]=['Alındı','Hazırlanıyor','Yola çıktı','Teslim edildi','İptal edildi'];
export function cartLines(store:Store) {return store.cart.flatMap(item=>{const product=store.products.find(p=>p.id===item.productId);const variant=product?.variants.find(v=>v.id===item.variantId);return product&&variant?[{...item,product,variant}]:[];});}
export function couponError(store:Store,code:string):string|null {
 const campaign=store.campaigns.find(c=>c.active&&c.code===code.toUpperCase().trim());
 if(!campaign)return 'Bu indirim kodu bulunamadı.';
 if(campaign.firstOrderOnly&&store.orders.some(o=>o.status!=='İptal edildi'&&(!o.paymentStatus||['pending','review','paid','refund_pending','refunded'].includes(o.paymentStatus))))return 'Bu kod yalnızca ilk siparişinizde geçerlidir.';
 const subtotal=cartLines(store).reduce((n,l)=>n+l.variant.price*l.quantity,0);
 if(subtotal<campaign.min)return `Bu kod için minimum sepet ${money(campaign.min)}.`;
 return null;
}
export function totals(store:Store,code='') {
 const subtotal=cartLines(store).reduce((s,l)=>s+l.variant.price*l.quantity,0);
 const campaign=code&&!couponError(store,code)?store.campaigns.find(c=>c.code===code.toUpperCase().trim()):undefined;
 const discount=Math.min(subtotal,campaign?.amount??0);
 const delivery=subtotal===0||subtotal-discount>=store.delivery.freeOver?0:store.delivery.fee;
 return {subtotal,discount,delivery,total:subtotal-discount+delivery};
}
export function addCartItem(store:Store,productId:string,variantId:string):Store {
 const product=store.products.find(p=>p.id===productId),variant=product?.variants.find(v=>v.id===variantId);
 if(!product?.published||!variant)throw new Error('Bu ürün artık mevcut değil.');
 const item=store.cart.find(l=>l.productId===productId&&l.variantId===variantId);
 if((item?.quantity??0)>=variant.stock)throw new Error('Bu ürün için mevcut stok sınırına ulaştınız.');
 return {...store,cart:item?store.cart.map(l=>l===item?{...l,quantity:l.quantity+1}:l):[...store.cart,{productId,variantId,quantity:1}]};
}
export function adjustCartQuantity(store:Store,productId:string,variantId:string,delta:number):Store {
 const stock=store.products.find(p=>p.id===productId)?.variants.find(v=>v.id===variantId)?.stock??0;
 return {...store,cart:store.cart.map(l=>l.productId===productId&&l.variantId===variantId?{...l,quantity:Math.max(0,Math.min(stock,l.quantity+delta))}:l).filter(l=>l.quantity>0)};
}
export function checkoutError(store:Store,address:Address|undefined,sellerOnly=false) {
 const lines=cartLines(store);
 if(!lines.length)return 'Sepetiniz boş.';
 if(lines.length!==store.cart.length)return 'Sepetteki bir ürün artık mevcut değil.';
 const keys=lines.map(l=>`${l.productId}:${l.variantId}`);
 if(new Set(keys).size!==keys.length)return 'Sepetiniz güncellenmeli. Ürünleri yeniden ekleyin.';
 if(lines.some(l=>!l.product.published||l.quantity>l.variant.stock||!Number.isSafeInteger(l.quantity)||l.quantity<1||!Number.isSafeInteger(l.variant.price)||l.variant.price<=0))return 'Ürünlerin stok durumu değişti. Sepetinizi güncelleyin.';
 if(!sellerOnly&&totals(store).subtotal<store.delivery.minimum)return `Minimum sepet tutarı ${money(store.delivery.minimum)}.`;
 if(!address)return 'Lütfen bir teslimat adresi seçin.';
 if(!address.name.trim()||address.line.trim().length<8||address.phone.replace(/\D/g,'').length<10)return 'Adres ve iletişim bilgilerinizi kontrol edin.';
 if(!sellerOnly&&!store.delivery.districts.includes(address.district))return 'Bu bölgeye şu anda teslimat yapılamıyor.';
 return null;
}
export function placeTestOrder(store:Store,address:Address,code:string,note:string,leaveAtDoor:boolean,noBell:boolean):Store {const error=checkoutError(store,address);if(error)throw new Error(error);const lines=cartLines(store);const order:Order={id:`GB-${crypto.randomUUID().slice(0,8).toUpperCase()}`,createdAt:new Date().toISOString(),status:'Alındı',items:lines.map(l=>({name:l.product.name,unit:l.variant.label,quantity:l.quantity,price:l.variant.price,image:l.product.images[0],productId:l.productId,variantId:l.variantId})),...totals(store,code),address:{...address},note,leaveAtDoor,noBell,test:true};return {...store,cart:[],orders:[order,...store.orders],products:store.products.map(p=>({...p,variants:p.variants.map(v=>({...v,stock:v.stock-lines.filter(l=>l.productId===p.id&&l.variantId===v.id).reduce((s,l)=>s+l.quantity,0)}))}))};}
export function changeOrderStatus(store:Store,id:string,status:OrderStatus):Store {const order=store.orders.find(o=>o.id===id);if(!order||order.status===status)return store;if(order.status==='İptal edildi'||order.status==='Teslim edildi')throw new Error('Tamamlanmış siparişin durumu değiştirilemez.');const current=statuses.indexOf(order.status),next=statuses.indexOf(status);if(status!=='İptal edildi'&&next!==current+1)throw new Error('Lütfen sıradaki sipariş durumunu seçin.');const products=status==='İptal edildi'?store.products.map(p=>({...p,variants:p.variants.map(v=>({...v,stock:v.stock+order.items.filter(l=>l.productId===p.id&&l.variantId===v.id).reduce((s,l)=>s+l.quantity,0)}))})):store.products;return {...store,products,orders:store.orders.map(o=>o.id===id?{...o,status}:o)};}
