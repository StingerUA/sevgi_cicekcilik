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
 {id:'all',name:'Tüm ürünler',short:'Tümü',image:'/assets/cheese.jpg',color:'#edf6ed'},
 {id:'gida',name:'Gıda & İçecek',short:'Gıda',image:'/assets/produce.jpg',color:'#edf6e9'},
 {id:'peynir',parentId:'gida',name:'Peynir & Süt',short:'Peynir & Süt',image:'/assets/cheese.jpg',color:'#f8f0df'},
 {id:'zeytin',parentId:'gida',name:'Zeytin & Zeytinyağı',short:'Zeytin',image:'/assets/olives.jpg',color:'#eef0dc'},
 {id:'bal',parentId:'gida',name:'Bal & Reçel',short:'Bal & Reçel',image:'/assets/honey.jpg',color:'#fff1d9'},
 {id:'dogal',parentId:'gida',name:'Doğal Ürünler',short:'Doğal Ürünler',image:'/assets/produce.jpg',color:'#edf6e9'},
 {id:'sarkuteri',parentId:'gida',name:'Şarküteri',short:'Şarküteri',image:'/assets/cheese.jpg',color:'#f6eae4'},
 {id:'kuruyemis',parentId:'gida',name:'Kuruyemiş',short:'Kuruyemiş',image:'/assets/nuts.jpg',color:'#f5eee3'},
 {id:'firin',parentId:'gida',name:'Fırından',short:'Fırından',image:'/assets/bread.jpg',color:'#f9eddb'},
 {id:'yoresel',parentId:'gida',name:'Yöresel Lezzetler',short:'Yöresel',image:'/assets/honey.jpg',color:'#f1ecf2'},
 {id:'ev-yasam',name:'Ev & Yaşam',short:'Ev & Yaşam',image:'/assets/produce.jpg',color:'#edf0f6'},
 {id:'mutfak',name:'Mutfak & Sofra',short:'Mutfak',image:'/assets/bread.jpg',color:'#f9eddb'},
 {id:'elektronik',name:'Elektronik',short:'Elektronik',image:'/assets/nuts.jpg',color:'#eaf0f7'},
 {id:'beyaz-esya',name:'Beyaz Eşya & Ev Aletleri',short:'Ev Aletleri',image:'/assets/yogurt.jpg',color:'#edf1f5'},
 {id:'kozmetik',name:'Kozmetik & Kişisel Bakım',short:'Kozmetik',image:'/assets/honey.jpg',color:'#f8eaf0'},
 {id:'giyim',name:'Giyim & Aksesuar',short:'Giyim',image:'/assets/produce.jpg',color:'#f0edf6'},
 {id:'bebek-cocuk',name:'Anne, Bebek & Çocuk',short:'Bebek & Çocuk',image:'/assets/cheese.jpg',color:'#f7edf1'},
 {id:'spor',name:'Spor & Outdoor',short:'Spor',image:'/assets/nuts.jpg',color:'#edf3e9'},
 {id:'evcil-hayvan',name:'Evcil Hayvan',short:'Evcil Hayvan',image:'/assets/produce.jpg',color:'#f2eee5'},
 {id:'kitap-kirtasiye',name:'Kitap & Kırtasiye',short:'Kitap',image:'/assets/bread.jpg',color:'#f2eee7'},
 {id:'bahce-tamir',name:'Bahçe & Hırdavat',short:'Bahçe',image:'/assets/produce.jpg',color:'#eaf2e7'},
 {id:'oto',name:'Otomobil & Motosiklet',short:'Otomotiv',image:'/assets/nuts.jpg',color:'#edf0f2'},
];
categories.push(
 {id:'ev-mobilya',parentId:'ev-yasam',name:'Mobilya',short:'Mobilya',image:'/assets/produce.jpg',color:'#eef1e8'},
 {id:'ev-tekstili',parentId:'ev-yasam',name:'Ev Tekstili',short:'Tekstil',image:'/assets/produce.jpg',color:'#f1eee8'},
 {id:'ev-aydinlatma',parentId:'ev-yasam',name:'Aydınlatma',short:'Aydınlatma',image:'/assets/produce.jpg',color:'#f5f0df'},
 {id:'ev-dekorasyon',parentId:'ev-yasam',name:'Dekorasyon',short:'Dekorasyon',image:'/assets/produce.jpg',color:'#f1edf2'},
 {id:'mutfak-pisirme',parentId:'mutfak',name:'Pişirme Gereçleri',short:'Pişirme',image:'/assets/bread.jpg',color:'#f5eddf'},
 {id:'mutfak-sofra',parentId:'mutfak',name:'Sofra & Sunum',short:'Sofra',image:'/assets/bread.jpg',color:'#eef1e8'},
 {id:'mutfak-gerec',parentId:'mutfak',name:'Mutfak Gereçleri',short:'Gereçler',image:'/assets/bread.jpg',color:'#f2eee8'},
 {id:'mutfak-kahve',parentId:'mutfak',name:'Kahve & Çay',short:'Kahve & Çay',image:'/assets/bread.jpg',color:'#f4eee1'},
 {id:'elektronik-telefon',parentId:'elektronik',name:'Telefon & Tablet',short:'Telefon',image:'/assets/nuts.jpg',color:'#eaf0f7'},
 {id:'elektronik-bilgisayar',parentId:'elektronik',name:'Bilgisayar',short:'Bilgisayar',image:'/assets/nuts.jpg',color:'#edf0f5'},
 {id:'elektronik-ses',parentId:'elektronik',name:'Ses & Görüntü',short:'Ses & Görüntü',image:'/assets/nuts.jpg',color:'#e9eff4'},
 {id:'elektronik-oyun',parentId:'elektronik',name:'Oyun & Aksesuar',short:'Oyun',image:'/assets/nuts.jpg',color:'#f0edf5'},
 {id:'beyaz-buzdolabi',parentId:'beyaz-esya',name:'Buzdolabı & Derin Dondurucu',short:'Soğutma',image:'/assets/yogurt.jpg',color:'#edf1f5'},
 {id:'beyaz-camasir',parentId:'beyaz-esya',name:'Çamaşır & Bulaşık',short:'Çamaşır',image:'/assets/yogurt.jpg',color:'#eaf0f4'},
 {id:'beyaz-kucuk',parentId:'beyaz-esya',name:'Küçük Ev Aletleri',short:'Küçük Aletler',image:'/assets/yogurt.jpg',color:'#eef2e9'},
 {id:'beyaz-iklim',parentId:'beyaz-esya',name:'Isıtma & Soğutma',short:'İklimlendirme',image:'/assets/yogurt.jpg',color:'#edf0f4'},
 {id:'kozmetik-cilt',parentId:'kozmetik',name:'Cilt Bakımı',short:'Cilt',image:'/assets/honey.jpg',color:'#f8edf0'},
 {id:'kozmetik-makyaj',parentId:'kozmetik',name:'Makyaj',short:'Makyaj',image:'/assets/honey.jpg',color:'#f7edf2'},
 {id:'kozmetik-sac',parentId:'kozmetik',name:'Saç Bakımı',short:'Saç',image:'/assets/honey.jpg',color:'#f3edf1'},
 {id:'kozmetik-vucut',parentId:'kozmetik',name:'Vücut & Kişisel Bakım',short:'Vücut',image:'/assets/honey.jpg',color:'#f8efe9'},
 {id:'giyim-kadin',parentId:'giyim',name:'Kadın Giyim',short:'Kadın',image:'/assets/produce.jpg',color:'#f2edf5'},
 {id:'giyim-erkek',parentId:'giyim',name:'Erkek Giyim',short:'Erkek',image:'/assets/produce.jpg',color:'#edf0f3'},
 {id:'giyim-ayakkabi',parentId:'giyim',name:'Ayakkabı',short:'Ayakkabı',image:'/assets/produce.jpg',color:'#f1eee8'},
 {id:'giyim-aksesuar',parentId:'giyim',name:'Çanta & Aksesuar',short:'Aksesuar',image:'/assets/produce.jpg',color:'#f5edf1'},
 {id:'bebek-bakim',parentId:'bebek-cocuk',name:'Bebek Bakımı',short:'Bakım',image:'/assets/cheese.jpg',color:'#f7edf0'},
 {id:'bebek-giyim',parentId:'bebek-cocuk',name:'Bebek & Çocuk Giyimi',short:'Giyim',image:'/assets/cheese.jpg',color:'#f3edf0'},
 {id:'bebek-oyuncak',parentId:'bebek-cocuk',name:'Oyuncak',short:'Oyuncak',image:'/assets/cheese.jpg',color:'#f6f0e4'},
 {id:'bebek-beslenme',parentId:'bebek-cocuk',name:'Beslenme & Mama',short:'Beslenme',image:'/assets/cheese.jpg',color:'#edf2e9'},
 {id:'spor-fitness',parentId:'spor',name:'Fitness & Egzersiz',short:'Fitness',image:'/assets/nuts.jpg',color:'#edf2e9'},
 {id:'spor-outdoor',parentId:'spor',name:'Kamp & Outdoor',short:'Outdoor',image:'/assets/nuts.jpg',color:'#edf0e6'},
 {id:'spor-bisiklet',parentId:'spor',name:'Bisiklet',short:'Bisiklet',image:'/assets/nuts.jpg',color:'#eaf0f3'},
 {id:'spor-giyim',parentId:'spor',name:'Spor Giyim',short:'Spor Giyim',image:'/assets/nuts.jpg',color:'#f0edf4'},
 {id:'pet-kedi',parentId:'evcil-hayvan',name:'Kedi Ürünleri',short:'Kedi',image:'/assets/produce.jpg',color:'#f2eee7'},
 {id:'pet-kopek',parentId:'evcil-hayvan',name:'Köpek Ürünleri',short:'Köpek',image:'/assets/produce.jpg',color:'#efece5'},
 {id:'pet-mama',parentId:'evcil-hayvan',name:'Mama & Ödül',short:'Mama',image:'/assets/produce.jpg',color:'#f4eee1'},
 {id:'pet-aksesuar',parentId:'evcil-hayvan',name:'Oyuncak & Aksesuar',short:'Aksesuar',image:'/assets/produce.jpg',color:'#edf2e9'},
 {id:'kitap',parentId:'kitap-kirtasiye',name:'Kitaplar',short:'Kitap',image:'/assets/bread.jpg',color:'#f1eee7'},
 {id:'kirtasiye',parentId:'kitap-kirtasiye',name:'Defter & Kırtasiye',short:'Kırtasiye',image:'/assets/bread.jpg',color:'#edf0f5'},
 {id:'hobi',parentId:'kitap-kirtasiye',name:'Sanat & Hobi',short:'Hobi',image:'/assets/bread.jpg',color:'#f2edf4'},
 {id:'ofis',parentId:'kitap-kirtasiye',name:'Ofis Ürünleri',short:'Ofis',image:'/assets/bread.jpg',color:'#edf1ec'},
 {id:'bahce-bitki',parentId:'bahce-tamir',name:'Bitki & Bahçe',short:'Bitki',image:'/assets/produce.jpg',color:'#eaf2e7'},
 {id:'bahce-alet',parentId:'bahce-tamir',name:'El Aletleri',short:'El Aletleri',image:'/assets/produce.jpg',color:'#eef0e7'},
 {id:'bahce-boyama',parentId:'bahce-tamir',name:'Boya & Yapı',short:'Boya',image:'/assets/produce.jpg',color:'#f2eee8'},
 {id:'bahce-dis',parentId:'bahce-tamir',name:'Bahçe Ekipmanları',short:'Bahçe',image:'/assets/produce.jpg',color:'#eaf2e7'},
 {id:'oto-aksesuar',parentId:'oto',name:'Otomobil Aksesuarları',short:'Oto Aksesuar',image:'/assets/nuts.jpg',color:'#edf0f2'},
 {id:'oto-motosiklet',parentId:'oto',name:'Motosiklet Ekipmanları',short:'Motosiklet',image:'/assets/nuts.jpg',color:'#eef0f4'},
 {id:'oto-parca',parentId:'oto',name:'Yedek Parça',short:'Yedek Parça',image:'/assets/nuts.jpg',color:'#f0efea'},
 {id:'oto-elektronik',parentId:'oto',name:'Oto Elektroniği',short:'Oto Elektronik',image:'/assets/nuts.jpg',color:'#eaf0f5'}
);
const productTranslations:Record<string,{en:{name:string;description:string};ru:{name:string;description:string}}> = {
 'koy-peyniri':{en:{name:'Aydın Village Cheese',description:'Traditional village cheese from Aydın. Carefully selected for your table.'},ru:{name:'Деревенский сыр из Айдына',description:'Традиционный деревенский сыр из Айдына. Тщательно отобран для вашего стола.'}},
 'yesil-zeytin':{en:{name:'Cracked Green Olives',description:'Ege-style cracked green olives, selected for their fresh and savoury flavour.'},ru:{name:'Зелёные оливки с трещинками',description:'Зелёные оливки в эгейском стиле с ярким, насыщенным вкусом.'}},
 'cicek-bali':{en:{name:'Strained Flower Honey',description:'Smooth flower honey with a delicate natural aroma.'},ru:{name:'Цветочный мёд',description:'Нежный цветочный мёд с мягким натуральным ароматом.'}},
 'suzme-yogurt':{en:{name:'Village Strained Yogurt',description:'Thick, creamy strained yogurt in the traditional village style.'},ru:{name:'Деревенский густой йогурт',description:'Густой и нежный процеженный йогурт по-деревенски.'}},
 'badem':{en:{name:'Raw Almonds',description:'Plain raw almonds, a simple and naturally delicious snack.'},ru:{name:'Сырой миндаль',description:'Натуральный сырой миндаль — простой и вкусный перекус.'}},
 'ekmek':{en:{name:'Sesame Sandwich Bread',description:'Freshly baked sandwich rolls topped with sesame seeds.'},ru:{name:'Булочки для сэндвичей с кунжутом',description:'Свежая выпечка для сэндвичей, посыпанная кунжутом.'}},
 'domates':{en:{name:'Pink Village Tomatoes',description:'Juicy pink village tomatoes with a rich, fresh flavour.'},ru:{name:'Розовые деревенские помидоры',description:'Сочные розовые помидоры с насыщенным свежим вкусом.'}},
 'zeytinyagi':{en:{name:'Extra Virgin Olive Oil',description:'Extra virgin olive oil with the characteristic flavour of the Aegean.'},ru:{name:'Оливковое масло первого холодного отжима',description:'Оливковое масло extra virgin с характерным вкусом Эгейского побережья.'}},
 'koy-bali':{en:{name:'Regional Village Honey',description:'Regional village honey selected for its distinctive natural character.'},ru:{name:'Местный деревенский мёд',description:'Местный деревенский мёд с выразительным натуральным вкусом.'}},
 'kahvaltilik-peynir':{en:{name:'Breakfast White Cheese',description:'A versatile white cheese for breakfast and everyday meals.'},ru:{name:'Белый сыр для завтрака',description:'Универсальный белый сыр для завтрака и повседневных блюд.'}}
};
const p = (id:string,name:string,category:string,image:string,price:number,unit:string,origin:string,oldPrice?:number,badge?:string):Product => ({id,name,category,origin,images:[`/assets/${image}.jpg`],description:`Sofranıza yakışan ${name.toLocaleLowerCase('tr-TR')}. Özenle seçilmiş lezzetleri Gooby ile keşfedin. Bu ön izlemedeki ürün, fiyat ve stok bilgileri örnektir; görseller temsilidir.`,translations:productTranslations[id],variants:[{id:'standard',label:unit,price,oldPrice,stock:24}],published:true,featured:true,badge});
export const initialProducts: Product[] = [
 p('koy-peyniri','Aydın Köy Peyniri','peynir','cheese',20000,'500 g','Aydın',30000,'Çok sevilen'),
 p('yesil-zeytin','Kırma Yeşil Zeytin','zeytin','olives',14500,'500 g','Ege'),
 p('cicek-bali','Süzme Çiçek Balı','bal','honey',28500,'450 g','Ege',34000,'Doğal lezzet'),
 p('suzme-yogurt','Köy Süzme Yoğurdu','peynir','yogurt',16000,'1 kg','Aydın',20000),
 p('badem','Çiğ Badem','kuruyemis','nuts',17500,'250 g','Yerli üretim'),
 p('ekmek','Susamlı Sandviç Ekmeği','firin','bread',8500,'4 adet','Günlük',undefined,'Fırından'),
 p('domates','Pembe Köy Domatesi','dogal','produce',9500,'1 kg','Ege'),
 p('zeytinyagi','Sızma Zeytinyağı','zeytin','olive-oil',39500,'500 ml','Ege'),
 p('koy-bali','Yöresel Köy Balı','yoresel','honey',45000,'850 g','Aydın'),
 p('kahvaltilik-peynir','Kahvaltılık Beyaz Peynir','sarkuteri','cheese',32000,'500 g','Ege',37500),
];
initialProducts[0].variants.push({id:'large',label:'1 kg',price:38000,oldPrice:60000,stock:12});
initialProducts[1].variants.push({id:'large',label:'1 kg',price:27500,stock:18});
export const initialStore:Store={version:1,products:initialProducts,cart:[],favorites:[],addresses:[],selectedAddress:'',orders:[],campaigns:[{id:'welcome',name:'İlk sepetinize güzel bir başlangıç',description:'600 TL ve üzeri örnek sepetlerde 200 TL indirim.',code:'MERHABA200',amount:20000,min:60000,active:true,firstOrderOnly:true}],profile:{name:'',email:'',phone:'',preview:false},preferences:{email:false,push:false,sms:false,theme:'light',language:'tr'},delivery:{fee:4900,freeOver:75000,minimum:20000,districts:['Efeler','İncirliova']},tickets:[]};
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
