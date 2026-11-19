'use client';
import {useCallback,useEffect,useMemo,useState,FormEvent} from 'react';
import type {ReactNode} from 'react';
import LegalLinks from './LegalLinks';
import {ArrowLeft,ArrowRight,Camera,Check,Clock,Package,Plus,RefreshCw,ShoppingBag,Truck} from 'lucide-react';
import Link from 'next/link';
import {categories,money,Product} from '../../lib/catalog';
import {categoryCopy,translate} from '../../lib/i18n';
import {useStore} from '../../lib/store';

type SellerOrder={
 orderId:string;createdAt:string;orderStatus:string;paymentStatus:string;address:{name:string;phone:string;district:string;line:string;details?:string};deliveryNote?:string;leaveAtDoor:boolean;noBell:boolean;
 items:{name:string;quantity:number;unit:string;price:number;image:string;productId:string;variantId:string; sellerBasePrice:number;platformCommission:number}[];
 grossTotal:number;commissionTotal:number;sellerEarnings:number;
 fulfilmentStatus:'pending'|'preparing'|'shipped'|'delivered'|'cancelled';
 trackingCode:string;shippingCarrier:string;transferStatus:string;
};
type Dashboard={
 seller:{store_name:string;seller_type:'individual'|'company';status:string;payout_enabled:boolean;shipping_fee:number;free_shipping_over:number|null};
 products:Product[];orders:SellerOrder[];
 stats:{paidOrders:number;grossSales:number;commission:number;sellerEarnings:number;unitsSold:number};
};
type Locale='tr'|'en'|'ru';
const copy:Record<Locale,Record<string,string>>={
 tr:{
  title:'Satıcı paneli',back:'Mağazaya dön',loading:'Satıcı bilgileriniz yükleniyor…',retry:'Yeniden yükle',
  pending:'Satıcı hesabınız inceleniyor. Gooby ekibi onay verdiğinde ürünlerinizi ekleyebilirsiniz.',
  disabled:'Şu anda demo satışları açıktır: müşteriler sipariş oluşturabilir, ancak gerçek para tahsil edilmez ve satıcıya gerçek ödeme yapılmaz. PayTR Pazaryeri bağlantısı tamamlanana kadar hakedişler yalnızca test istatistiği olarak gösterilir.',
  orders:'Siparişler',sales:'Ürün satış tutarı',commission:'Gooby komisyonu',earnings:'Satıcı hakedişi',units:'Satılan adet',
  products:'Ürünlerim',add:'Yeni ürün ekle',name:'Ürün adı',description:'Ürün açıklaması',category:'Kategori',origin:'Menşei / etiket',
  price:'Satıcının belirlediği fiyat (TL)',buyerPrice:'Alıcının göreceği fiyat',unit:'Birim / gramaj',stock:'Stok',images:'Ürün fotoğrafları',
  save:'Ürünü gönder',saving:'Gönderiliyor…',success:'Ürün Gooby incelemesine gönderildi.',ordersEmpty:'Henüz ücretli bir siparişiniz yok.',
  productsEmpty:'Henüz ürün eklemediniz.',shipping:'Kargo bilgileri',recipient:'Alıcı ve teslimat adresi',deliveryNote:'Sipariş notu',prepare:'Hazırlanıyor',ship:'Kargoya ver',delivered:'Teslim edildi',
  tracking:'Takip numarası',carrier:'Kargo firması',update:'Durumu güncelle',sent:'Sipariş bilgisi güncellendi.',
  whatsapp:'WhatsApp ile Gooby’ye ulaşın',login:'Gooby hesabıma giriş yap / kayıt ol',error:'İşlem tamamlanamadı.',review:'Gooby incelemesi bekleniyor',
  basePrice:'Satıcı fiyatı',customerPrice:'Müşteri fiyatı'
 },
 en:{
  title:'Seller dashboard',back:'Back to shop',loading:'Loading your seller account…',retry:'Reload',
  pending:'Your seller account is under review. You can add products after the Gooby team approves your account.',
  disabled:'Demo sales are active: customers can place test orders, but no real money is collected or paid to sellers. Earnings are shown as test statistics until Gooby activates PayTR Marketplace.',
  orders:'Orders',sales:'Customer product total',commission:'Gooby commission',earnings:'Seller earnings',units:'Units sold',
  products:'My products',add:'Add a product',name:'Product name',description:'Product description',category:'Category',origin:'Origin / label',
  price:'Your price (TL)',buyerPrice:'Customer price',unit:'Unit / size',stock:'Stock',images:'Product photos',
  save:'Submit product',saving:'Submitting…',success:'Product submitted for Gooby review.',ordersEmpty:'No paid orders yet.',
  productsEmpty:'You have not added any products yet.',shipping:'Shipping details',recipient:'Recipient and delivery address',deliveryNote:'Order note',prepare:'Preparing',ship:'Mark as shipped',delivered:'Delivered',
  tracking:'Tracking number',carrier:'Carrier',update:'Update status',sent:'Order details updated.',
  whatsapp:'Contact Gooby on WhatsApp',login:'Sign in or create a Gooby account',error:'The operation could not be completed.',review:'Awaiting Gooby review',
  basePrice:'Seller price',customerPrice:'Customer price'
 },
 ru:{
  title:'Кабинет продавца',back:'Вернуться в магазин',loading:'Загружаем кабинет продавца…',retry:'Обновить',
  pending:'Заявка продавца находится на проверке. Добавлять товары можно будет после одобрения командой Gooby.',
  disabled:'Демо-продажи включены: покупатели могут оформлять тестовые заказы, но реальные деньги не списываются и продавцам не выплачиваются. Начисления показываются только как тестовая статистика до подключения PayTR Marketplace.',
  orders:'Заказы',sales:'Сумма товаров для покупателей',commission:'Комиссия Gooby',earnings:'Начисления продавцу',units:'Продано единиц',
  products:'Мои товары',add:'Добавить товар',name:'Название товара',description:'Описание товара',category:'Категория',origin:'Происхождение / метка',
  price:'Ваша цена (TL)',buyerPrice:'Цена для покупателя',unit:'Единица / размер',stock:'Остаток',images:'Фотографии товара',
  save:'Отправить товар',saving:'Отправка…',success:'Товар отправлен на проверку Gooby.',ordersEmpty:'Пока нет оплаченных заказов.',
  productsEmpty:'Вы ещё не добавили товары.',shipping:'Информация о доставке',recipient:'Получатель и адрес доставки',deliveryNote:'Комментарий к заказу',prepare:'Готовится',ship:'Передать в доставку',delivered:'Доставлено',
  tracking:'Трек-номер',carrier:'Служба доставки',update:'Обновить статус',sent:'Информация о заказе обновлена.',
  whatsapp:'Связаться с Gooby через WhatsApp',login:'Войти или создать аккаунт Gooby',error:'Не удалось выполнить операцию.',review:'Ожидает проверки Gooby',
  basePrice:'Цена продавца',customerPrice:'Цена покупателю'
 }
};
function SellerSiteFrame({children}:{children:ReactNode}){
 return <div className="seller-site-frame">
  <header className="seller-site-header"><div className="seller-site-header-inner">
   <a className="seller-site-brand" href="/" aria-label="Gooby ana sayfa"><img src="/assets/gooby-logo.png" alt="Gooby"/><span><b>GOOBY</b><small>SANAL MARKETİM</small></span></a>
   <nav aria-label="Ana navigasyon"><a href="/">Alışveriş</a><a href="/#campaigns">Kampanyalar</a><a href="/toptan">Toptan</a></nav>
   <a className="seller-site-header-cta" href="/">Mağazaya dön <ArrowLeft size={15}/></a>
  </div></header>
  {children}
  <footer className="seller-site-footer"><div className="seller-site-footer-inner">
   <div className="seller-site-footer-brand"><img src="/assets/gooby-logo.png" alt="Gooby"/><p>İyi lezzetler.<br/>Güzel sofralar.</p><small>Sanal marketim, her zaman yanımda.</small></div>
   <div><h4>Gooby’yi keşfet</h4><a href="/">Tüm ürünler</a><a href="/#campaigns">Kampanyalar</a><a href="https://goobytr.com" target="_blank" rel="noreferrer">Gooby hakkında ↗</a></div>
   <div><h4>Size yardımcı olalım</h4><a href="https://wa.me/905327464373">Bize yazın</a><a href="/seller">Satıcı hesabı</a><a href="/toptan">Toptan alışveriş</a></div>
  </div><div className="seller-site-footer-bottom"><span>© {new Date().getFullYear()} Gooby</span><LegalLinks/><span>Gooby Perakende</span></div></footer>
 </div>;
}

export default function SellerDashboard(){
 const {live,toast,store,setStore}=useStore();
 const [language,setLanguage]=useState<Locale>(store.preferences.language||'tr');
 const [dashboard,setDashboard]=useState<Dashboard|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [saving,setSaving]=useState(false);
 const [uploading,setUploading]=useState(false);
 const [images,setImages]=useState<string[]>([]);
 const [name,setName]=useState('');
 const [description,setDescription]=useState('');
 const [nameEn,setNameEn]=useState('');
 const [descriptionEn,setDescriptionEn]=useState('');
 const [nameRu,setNameRu]=useState('');
 const [descriptionRu,setDescriptionRu]=useState('');
 const [category,setCategory]=useState('peynir');
 const [origin,setOrigin]=useState('');
 const [unit,setUnit]=useState('1 adet');
 const [basePrice,setBasePrice]=useState('100');
 const [stock,setStock]=useState('10');
 const [tracking,setTracking]=useState<Record<string,string>>({});
 const [carrier,setCarrier]=useState<Record<string,string>>({});
 const [busyOrder,setBusyOrder]=useState('');
 const text=copy[language];
 const customerPrice=useMemo(()=>{const p=Number(basePrice);return Number.isFinite(p)&&p>0?Math.ceil(p*1.1*100)/100:0;},[basePrice]);
 const api=useCallback(async<T,>(path:string,body?:unknown,method?:string):Promise<T>=>{
  if(!live)throw new Error('Giriş yapın.');
  const {data,error}=await live.client.auth.getSession();
  if(error||!data.session?.access_token)throw new Error('Oturum süresi doldu. Tekrar giriş yapın.');
  const response=await fetch(path,{method:method||(body?'POST':'GET'),headers:{Authorization:'Bearer '+data.session.access_token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const result=await response.json() as T&{error?:string};
  if(!response.ok)throw new Error(result.error||text.error);
  return result;
 },[live,text.error]);
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  try{const d=await api<Dashboard>('/api/seller/dashboard');setDashboard(d);}
  catch(e){setDashboard(null);setError(e instanceof Error?e.message:text.error);}
  finally{setLoading(false);}
 },[api,text.error]);
 useEffect(()=>{if(live?.user){setLanguage(store.preferences.language||'tr');void load();}else{setLoading(false);}},[live?.user?.id,load,store.preferences.language]);
 async function uploadFiles(files:FileList|null){
  if(!files||!live)return;
  setUploading(true);
  try{for(const file of Array.from(files).slice(0,6-images.length)){const url=await live.upload(file);setImages(v=>[...v,url]);}}
  catch(e){toast(e instanceof Error?e.message:text.error);}
  finally{setUploading(false);}
 }
 async function submitProduct(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(saving||!images.length)return;
  setSaving(true);
  try{
   await api('/api/seller/products',{
    id:crypto.randomUUID(),name,description,category,origin,images,
    translations:{
     tr:{name,description},
     ...(nameEn.trim()?{en:{name:nameEn,description:descriptionEn}}:{}),
     ...(nameRu.trim()?{ru:{name:nameRu,description:descriptionRu}}:{})
    },
    variants:[{id:'standard',label:unit,sellerBasePrice:Math.round(Number(basePrice)*100),stock:Number(stock)}],
    revision:0
   });
   setName('');setDescription('');setNameEn('');setDescriptionEn('');setNameRu('');setDescriptionRu('');
   setOrigin('');setImages([]);setBasePrice('100');setStock('10');setUnit('1 adet');
   toast(text.success);await load();
  }catch(e){toast(e instanceof Error?e.message:text.error);}
  finally{setSaving(false);}
 }
 async function updateOrder(order:SellerOrder,status:'preparing'|'shipped'|'delivered'){
  if(busyOrder)return;
  if(status==='shipped'&&!tracking[order.orderId]?.trim()){toast(text.tracking+' gerekli.');return;}
  setBusyOrder(order.orderId);
  try{
   await api('/api/seller/orders/'+order.orderId,{
    status,trackingCode:tracking[order.orderId]||'',shippingCarrier:carrier[order.orderId]||''
   },'PATCH');
   toast(text.sent);await load();
  }catch(e){toast(e instanceof Error?e.message:text.error);}
  finally{setBusyOrder('');}
 }
 if(loading)return <SellerSiteFrame><main className="page-section seller-dashboard seller-state"><p>{text.loading}</p></main></SellerSiteFrame>;
 if(error&&!dashboard)return <SellerSiteFrame><main className="page-section seller-dashboard seller-state"><Link className="text-button" href="/"><ArrowLeft size={16}/>{text.back}</Link><h1>{text.title}</h1><p>{error}</p><button className="primary" onClick={()=>void load()}><RefreshCw size={16}/>{text.retry}</button><p><a href="https://wa.me/905327464373">{text.whatsapp}</a></p></main></SellerSiteFrame>;
 if(!dashboard)return <SellerSiteFrame><main className="page-section seller-dashboard seller-state"><Link className="text-button" href="/"><ArrowLeft size={16}/>{text.back}</Link><h1>{text.title}</h1><p>{text.pending}</p><div className="button-group"><Link className="primary" href="/#account">{text.login}</Link><a className="outline" href="https://wa.me/905327464373">{text.whatsapp}</a></div></main></SellerSiteFrame>;
 const approved=dashboard.seller.status==='approved';
 return <SellerSiteFrame><main className="page-section seller-dashboard">
  <div className="admin-title"><div><span className="eyebrow">GOOBY SANAL MARKET</span><h1>{text.title}</h1><p>{dashboard.seller.store_name}</p></div><div className="button-group"><label className="muted">Language <select value={language} onChange={e=>{const next=e.target.value as Locale;setLanguage(next);void setStore(s=>({...s,preferences:{...s.preferences,language:next}}));}}><option value="tr">Türkçe</option><option value="en">English</option><option value="ru">Русский</option></select></label><Link className="outline" href="/"><ArrowLeft size={16}/>{text.back}</Link></div></div>
  {!approved&&<section className="admin-panel"><h2>{text.pending}</h2><a href="https://wa.me/905327464373">{text.whatsapp}</a></section>}
  {approved&&!dashboard.seller.payout_enabled&&<section className="admin-panel"><p>{text.disabled}</p></section>}
  <div className="account-grid seller-stats">
   {[{label:text.sales,value:money(dashboard.stats.grossSales)},{label:text.commission,value:money(dashboard.stats.commission)},{label:text.earnings,value:money(dashboard.stats.sellerEarnings)},{label:text.orders,value:String(dashboard.stats.paidOrders)},{label:text.units,value:String(dashboard.stats.unitsSold)}].map(s=><article className="admin-panel" key={s.label}><small>{s.label}</small><h2>{s.value}</h2></article>)}
  </div>
  {approved&&<section className="admin-panel">
   <div className="panel-heading"><div><h2>{text.products}</h2><p>{text.review}</p></div><Package/></div>
   {dashboard.products.length?<div className="table-scroll"><table><thead><tr><th>{text.name}</th><th>{text.basePrice}</th><th>{text.customerPrice}</th><th>{text.stock}</th><th>Durum</th></tr></thead><tbody>{dashboard.products.map(p=><tr key={p.id}><td>{p.name}</td><td>{money(p.variants[0]?.sellerBasePrice??0)}</td><td>{money(p.variants[0]?.price??0)}</td><td>{p.variants.reduce((n,v)=>n+v.stock,0)}</td><td>{p.published?'Yayında':text.review}</td></tr>)}</tbody></table></div>:<p>{text.productsEmpty}</p>}
  </section>}
  {approved&&<section className="admin-panel">
   <div className="panel-heading"><h2>{text.add}</h2><Plus/></div>
   <form className="form-stack" onSubmit={submitProduct}>
    <div className="form-grid"><label>{text.name}<input value={name} onChange={e=>setName(e.target.value)} required maxLength={100}/></label><label>{text.category}<select value={category} onChange={e=>setCategory(e.target.value)}>{categories.filter(c=>c.id!=='all'&&!c.parentId).map(parent=><optgroup key={parent.id} label={categoryCopy(language,parent.id,parent).name}><option value={parent.id}>{categoryCopy(language,parent.id,parent).name} · Genel</option>{categories.filter(c=>c.parentId===parent.id).map(c=><option key={c.id} value={c.id}>{categoryCopy(language,c.id,c).name}</option>)}</optgroup>)}</select></label></div>
    <label>{text.description}<textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} maxLength={5000}/></label>
    <details><summary>{translate(language,'product.addOtherLanguage')}</summary><div className="form-stack"><p>{translate(language,'product.translationOptional')}</p><h4>English</h4><label>{translate(language,'product.nameEnglish')}<input value={nameEn} onChange={e=>setNameEn(e.target.value)}/></label><label>{translate(language,'product.descriptionEnglish')}<textarea value={descriptionEn} onChange={e=>setDescriptionEn(e.target.value)}/></label><h4>Русский</h4><label>{translate(language,'product.nameRussian')}<input value={nameRu} onChange={e=>setNameRu(e.target.value)}/></label><label>{translate(language,'product.descriptionRussian')}<textarea value={descriptionRu} onChange={e=>setDescriptionRu(e.target.value)}/></label></div></details>
    <div className="form-grid"><label>{text.origin}<input value={origin} onChange={e=>setOrigin(e.target.value)} maxLength={100}/></label><label>{text.unit}<input value={unit} onChange={e=>setUnit(e.target.value)} required maxLength={80}/></label></div>
    <div className="form-grid"><label>{text.price}<input type="number" value={basePrice} onChange={e=>setBasePrice(e.target.value)} min="0.01" step="0.01" required/></label><label>{text.stock}<input type="number" value={stock} onChange={e=>setStock(e.target.value)} min="0" step="1" required/></label></div>
    <p>{text.buyerPrice}: <b>{money(Math.round(customerPrice*100))}</b> <small>(+10%)</small></p>
    <label>{text.images}<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>void uploadFiles(e.target.files)} disabled={uploading}/></label>
    <div className="upload-grid">{images.map((src,i)=><div key={src}><img src={src} alt={text.images+' '+(i+1)}/><button type="button" onClick={()=>setImages(v=>v.filter(x=>x!==src))}>×</button></div>)}</div>
    <button className="primary" disabled={saving||uploading||!images.length}><Check size={16}/>{saving?text.saving:text.save}</button>
   </form>
  </section>}
  <section className="admin-panel">
   <div className="panel-heading"><h2>{text.orders}</h2><ShoppingBag/></div>
   {dashboard.orders.length?dashboard.orders.map(order=><article className="order-card" key={order.orderId}>
    <div className="order-top"><div><b>#{order.orderId}</b><small>{new Date(order.createdAt).toLocaleString()}</small></div><strong>{money(order.grossTotal)}</strong><span className="status-badge">{order.fulfilmentStatus}</span></div>
    <div className="order-items">{order.items.map((item,i)=><div key={i}><img src={item.image} alt=""/><span><b>{item.name}</b><small>{item.quantity} × {item.unit}</small></span><strong>{money(item.price*item.quantity)}</strong></div>)}</div>
    <section className="seller-order-address"><b>{text.recipient}</b><p>{order.address.name}<br/>{order.address.phone}<br/>{order.address.line}, {order.address.district}{order.address.details?(' · '+order.address.details):''}</p>{order.deliveryNote&&<p><b>{text.deliveryNote}:</b> {order.deliveryNote}</p>}{order.leaveAtDoor&&<small>Kapıya bırak / Leave at door</small>}{order.noBell&&<small> · Zili çalma / Do not ring</small>}</section>
    <p>{text.commission}: {money(order.commissionTotal)} · {text.earnings}: {money(order.sellerEarnings)}</p>
    {order.fulfilmentStatus==='pending'&&<button className="primary" onClick={()=>void updateOrder(order,'preparing')} disabled={busyOrder===order.orderId}>{text.prepare}</button>}
    {order.fulfilmentStatus==='preparing'&&<div className="form-grid"><label>{text.carrier}<input value={carrier[order.orderId]||''} onChange={e=>setCarrier(v=>({...v,[order.orderId]:e.target.value}))}/></label><label>{text.tracking}<input value={tracking[order.orderId]||''} onChange={e=>setTracking(v=>({...v,[order.orderId]:e.target.value}))}/></label><button className="primary" onClick={()=>void updateOrder(order,'shipped')} disabled={busyOrder===order.orderId}>{text.ship} <Truck size={16}/></button></div>}
    {order.fulfilmentStatus==='shipped'&&<><p>{order.shippingCarrier} · {order.trackingCode}</p><button className="outline" onClick={()=>void updateOrder(order,'delivered')} disabled={busyOrder===order.orderId}>{text.delivered}</button></>}
   </article>):<p>{text.ordersEmpty}</p>}
  </section>
 </main></SellerSiteFrame>;
}
