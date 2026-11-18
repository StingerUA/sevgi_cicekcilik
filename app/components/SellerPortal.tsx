'use client';
import {useCallback,useEffect,useState,FormEvent} from 'react';
import Link from 'next/link';
import {useStore} from '../../lib/store';
import {categories,money,Product} from '../../lib/catalog';
import {ArrowLeft,ArrowRight,CheckCircle2,Clock,Package,Plus,ShoppingBag,Store,Upload,Wallet} from 'lucide-react';

type Seller={id:string;displayName:string;sellerType:'individual'|'company';phone:string;status:'pending'|'approved'|'rejected'|'suspended'};
type Dashboard={seller:Seller|null;products:Product[];orders:{id:string;createdAt:string;status:string;paymentStatus:string;items:{name:string;quantity:number;price:number;unit:string}[];total:number;sellerAmount:number;commissionAmount:number;address:{name:string;phone:string;line:string;district:string};note:string}[];stats:{demoOrders:number;grossSales:number;commission:number;sellerRevenue:number};demoMode:boolean;commissionRate:number};
const blank:Dashboard={seller:null,products:[],orders:[],stats:{demoOrders:0,grossSales:0,commission:0,sellerRevenue:0},demoMode:true,commissionRate:.1};
export default function SellerPortal(){
 const {live,toast}=useStore();const client=live?.client;
 const [dashboard,setDashboard]=useState<Dashboard>(blank);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [displayName,setDisplayName]=useState('');
 const [sellerType,setSellerType]=useState<'individual'|'company'>('individual');
 const [phone,setPhone]=useState('+90 ');
 const [name,setName]=useState('');
 const [description,setDescription]=useState('');
 const [category,setCategory]=useState('gida-icecek');
 const [origin,setOrigin]=useState('');
 const [price,setPrice]=useState('100');
 const [stock,setStock]=useState('10');
 const [unit,setUnit]=useState('1 adet');
 const [image,setImage]=useState<File|null>(null);
 const [imageUrl,setImageUrl]=useState('');
 const [editing,setEditing]=useState<string|null>(null);
 const api=useCallback(async<T,>(path:string,body?:unknown):Promise<T>=>{
  if(!client)throw Error('Canlı mağaza oturumu bulunamadı.');
  const {data,error}=await client.auth.getSession();
  if(error||!data.session?.access_token)throw Error('İşlem için giriş yapın.');
  const response=await fetch(path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+data.session.access_token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const result=await response.json() as T&{error?:string};
  if(!response.ok)throw Error(result.error||'İşlem tamamlanamadı.');
  return result;
 },[client]);
 const refresh=useCallback(async()=>{setLoading(true);try{setDashboard(await api<Dashboard>('/api/seller/dashboard'));}catch(e){setError(e instanceof Error?e.message:'Satıcı bilgileri yüklenemedi.');}finally{setLoading(false);}},[api]);
 useEffect(()=>{if(live?.user)void refresh();else setLoading(false);},[live?.user?.id,refresh]);
 async function apply(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{await api('/api/seller/apply',{displayName,sellerType,phone});await refresh();toast('Satıcı başvurunuz alındı. İnceleme sonrası durumunuz burada görünecek.');}catch(e){setError(e instanceof Error?e.message:'Başvuru gönderilemedi.');}finally{setBusy(false);}}
 function resetForm(){setEditing(null);setName('');setDescription('');setCategory('gida-icecek');setOrigin('');setPrice('100');setStock('10');setUnit('1 adet');setImage(null);setImageUrl('');}
 async function saveProduct(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{
  let photo=imageUrl;if(image){if(!live)throw Error('Mağaza oturumu bulunamadı.');photo=await live.upload(image);}
  if(!photo)throw Error('Ürün fotoğrafı ekleyin.');
  const product:Product={id:editing||crypto.randomUUID().replaceAll('-',''),revision:editing?dashboard.products.find(p=>p.id===editing)?.revision:0,name:name.trim(),description:description.trim(),category,origin:origin.trim()||'Türkiye',images:[photo],variants:[{id:'standard',label:unit.trim(),price:Math.round(Number(price)*100),stock:Math.max(0,Math.floor(Number(stock)))}],published:true,featured:false};
  await api('/api/seller/products',{action:'save',data:product});await refresh();resetForm();toast('Ürün kaydedildi.'); 
 }catch(e){setError(e instanceof Error?e.message:'Ürün kaydedilemedi.');}finally{setBusy(false);}}
 async function updateStatus(id:string,status:string){setBusy(true);try{await api('/api/seller/orders/status',{id,status});await refresh();toast('Sipariş durumu güncellendi.');}catch(e){setError(e instanceof Error?e.message:'Sipariş güncellenemedi.');}finally{setBusy(false);}}
 if(!live?.user)return <main className="seller-shell"><Link href="/" className="seller-back"><ArrowLeft size={17}/> Gooby mağazasına dön</Link><section className="seller-panel"><Store size={34}/><h1>Gooby’de satıcı olun</h1><p>Satıcı paneline erişmek ve ürün eklemek için önce Gooby hesabınıza giriş yapın.</p><Link className="primary" href="/#account">Giriş yapın <ArrowRight size={17}/></Link></section></main>;
 if(loading)return <main className="seller-shell"><p>Satıcı paneli yükleniyor…</p></main>;
 const seller=dashboard.seller;
 return <main className="seller-shell">
  <header className="seller-header"><Link href="/" className="seller-back"><ArrowLeft size={17}/> Gooby mağazası</Link><div><span>GOOBY MARKETPLACE</span><h1>Satıcı paneli</h1></div><button className="outline" onClick={()=>void refresh()}>Yenile</button></header>
  {error&&<p className="form-error" role="alert">{error}</p>}
  {!seller?<section className="seller-panel"><Store size={32}/><h2>Gooby’de satış yapmaya başlayın</h2><p>Başvurunuz onaylandıktan sonra ürünlerinizi yayınlayabilir ve siparişlerinizi yönetebilirsiniz.</p><form className="seller-form" onSubmit={apply}><label>Mağaza / satıcı adı<input required minLength={2} maxLength={150} value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label><label>Satıcı türü<select value={sellerType} onChange={e=>setSellerType(e.target.value as 'individual'|'company')}><option value="individual">Bireysel</option><option value="company">Şirket</option></select></label><label>Telefon<input required value={phone} onChange={e=>setPhone(e.target.value)}/></label><button className="primary" disabled={busy}>Satıcı başvurusu gönder <ArrowRight size={17}/></button></form><p className="seller-note">Başvuru ve destek: WhatsApp / telefon <a href="https://wa.me/905327467373">+90 532 746 43 73</a></p></section>
  :seller.status!=='approved'?<section className="seller-panel"><Clock size={34}/><h2>{seller.status==='pending'?'Başvurunuz inceleniyor':seller.status==='rejected'?'Başvurunuz onaylanmadı':'Satıcı hesabınız geçici olarak durduruldu'}</h2><p>{seller.status==='pending'?'Gooby ekibi başvurunuzu kontrol ediyor. Onaylandığında ürün ekleme alanı açılacak.':'Durum hakkında bilgi almak için satıcı destek hattıyla iletişime geçin.'}</p><a className="primary" href="https://wa.me/905327467373">WhatsApp ile iletişim</a></section>
  :<>
   <section className="seller-demo-notice"><CheckCircle2 size={22}/><div><b>Demo ödeme dönemi</b><p>Bu paneldeki siparişler gerçek tahsilat değildir. PayTR kullanılmaz. Her demo siparişinde satıcı tutarı ve Gooby komisyonu ayrı gösterilir.</p></div></section>
   <section className="seller-stats"><article><span>Demo satış hacmi</span><strong>{money(dashboard.stats.grossSales)}</strong></article><article><span>Satıcı geliri (demo)</span><strong>{money(dashboard.stats.sellerRevenue)}</strong></article><article><span>Gooby komisyonu</span><strong>{money(dashboard.stats.commission)}</strong></article><article><span>Demo sipariş</span><strong>{dashboard.stats.demoOrders}</strong></article></section>
   <section className="seller-panel"><div className="seller-section-title"><div><h2>Ürünlerim</h2><p>Ürün fiyatını siz belirlersiniz. Alıcıya %10 Gooby komisyonu ayrıca eklenir.</p></div><Package/></div>
    <form className="seller-form seller-product-form" onSubmit={saveProduct}><h3>{editing?'Ürünü düzenle':'Yeni ürün ekle'}</h3><div className="seller-fields"><label>Ürün adı<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label><label>Kategori<select value={category} onChange={e=>setCategory(e.target.value)}>{categories.filter(c=>c.id!=='all').map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Menşei<input value={origin} onChange={e=>setOrigin(e.target.value)}/></label><label>Birim / gramaj<input required value={unit} onChange={e=>setUnit(e.target.value)}/></label><label>Satıcı fiyatı (TL)<input required type="number" min="0.01" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></label><label>Stok<input required type="number" min="0" step="1" value={stock} onChange={e=>setStock(e.target.value)}/></label></div><label>Açıklama<textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)}/></label><label>Ürün fotoğrafı<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setImage(e.target.files?.[0]||null)}/></label><p className="seller-price-preview">Alıcı fiyatı: <b>{money(Math.round(Number(price)*110))}</b> · Gooby komisyonu: {money(Math.round(Number(price)*10))} · Size kalan: {money(Math.round(Number(price)*100))}</p><button className="primary" disabled={busy}><Plus size={17}/> {editing?'Kaydet':'Ürünü yayınla'}</button>{editing&&<button type="button" className="outline" onClick={resetForm}>Vazgeç</button>}</form>
    <div className="seller-product-list">{dashboard.products.map(p=><article key={p.id}><img src={p.images[0]} alt=""/><div><b>{p.name}</b><small>{p.variants[0]?.label} · Satıcı fiyatı {money(p.variants[0]?.price||0)}</small><small>{p.published?'Yayında':'Gizli'}</small></div><button className="outline" onClick={()=>{setEditing(p.id);setName(p.name);setDescription(p.description);setCategory(p.category);setOrigin(p.origin);setPrice(String((p.variants[0]?.price||0)/100));setStock(String(p.variants[0]?.stock||0));setUnit(p.variants[0]?.label||'1 adet');setImageUrl(p.images[0]);}}>Düzenle</button></article>)}</div>
   </section>
   <section className="seller-panel"><div className="seller-section-title"><div><h2>Siparişler</h2><p>Demo siparişler gerçek ödeme olarak tahsil edilmez.</p></div><ShoppingBag/></div>{dashboard.orders.length?dashboard.orders.map(o=><article className="seller-order" key={o.id}><div className="seller-order-head"><b>Sipariş #{o.id.slice(0,8)}</b><span className="demo-paid">Demo paid</span></div><p>{o.address?.name} · {o.address?.phone} · {o.address?.district}</p><p>{o.items.map(i=>i.name+' × '+i.quantity).join(', ')}</p><div className="seller-order-money"><span>Alıcı toplamı <b>{money(o.total)}</b></span><span>Gooby komisyonu <b>{money(o.commissionAmount)}</b></span><span>Satıcı tutarı <b>{money(o.sellerAmount)}</b></span></div><div className="seller-order-actions"><span>{o.status}</span>{o.status==='Alındı'&&<button className="outline" disabled={busy} onClick={()=>void updateStatus(o.id,'Hazırlanıyor')}>Hazırlanıyor</button>}{o.status==='Hazırlanıyor'&&<button className="outline" disabled={busy} onClick={()=>void updateStatus(o.id,'Yola çıktı')}>Kargoya verildi</button>}{o.status==='Yola çıktı'&&<button className="outline" disabled={busy} onClick={()=>void updateStatus(o.id,'Teslim edildi')}>Teslim edildi</button>}{!['Teslim edildi','İptal edildi'].includes(o.status)&&<button className="text-button" disabled={busy} onClick={()=>void updateStatus(o.id,'İptal edildi')}>İptal et</button>}</div></article>):<p>Henüz sipariş yok.</p>}</section>
  </>}
 </main>;
}
