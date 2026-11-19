'use client';
import {useCallback,useEffect,useState,FormEvent} from 'react';
import {Check,Clock,Package,RefreshCw,Store,UserCheck,UserX} from 'lucide-react';
import {Product,money} from '../../lib/catalog';
import {useStore} from '../../lib/store';
import {translateText} from '../../lib/localization';

type Seller={
 id:string;user_id:string;email:string;store_name:string;seller_type:'individual'|'company';
 contact_phone:string;status:'pending'|'approved'|'rejected'|'suspended';
 payout_enabled:boolean;productCount:number;publishedProductCount:number;paidOrders:number;grossSales:number;
};
export default function SellerAdminPanel({products,onRefresh}:{products:Product[];onRefresh:()=>Promise<void>}){
 const {store,live,toast}=useStore();const locale=store.preferences.language||'tr';const tr=(s:string)=>translateText(locale,s);
 const [sellers,setSellers]=useState<Seller[]>([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState('');
 const [email,setEmail]=useState('');
 const [storeName,setStoreName]=useState('');
 const [phone,setPhone]=useState('');
 const [sellerType,setSellerType]=useState<'individual'|'company'>('individual');
 const [error,setError]=useState('');
 const api=useCallback(async<T,>(path:string,body?:unknown,method?:string):Promise<T>=>{
  if(!live)throw Error('Yönetim oturumu gerekli.');
  const {data,error}=await live.client.auth.getSession();
  if(error||!data.session?.access_token)throw Error('Yeniden giriş yapın.');
  const response=await fetch(path,{method:method||(body?'POST':'GET'),headers:{Authorization:'Bearer '+data.session.access_token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const result=await response.json() as T&{error?:string};
  if(!response.ok)throw Error(result.error||'İşlem tamamlanamadı.');
  return result;
 },[live]);
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  try{setSellers(await api<Seller[]>('/api/admin/sellers'));}
  catch(e){setError(e instanceof Error?e.message:'Satıcı listesi yüklenemedi.');}
  finally{setLoading(false);}
 },[api]);
 useEffect(()=>{void load();},[load]);
 async function createSeller(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;setBusy('create');setError('');
  try{
   await api('/api/admin/sellers',{action:'create',data:{email:email.trim(),storeName:storeName.trim(),sellerType,contactPhone:phone.trim()}});
   setEmail('');setStoreName('');setPhone('');toast('Satıcı hesabı oluşturuldu. İnceleme bekliyor.');await load();
  }catch(e){setError(e instanceof Error?e.message:'Satıcı oluşturulamadı.');}
  finally{setBusy('');}
 }
 async function setStatus(seller:Seller,status:'approved'|'rejected'|'suspended'|'pending'){
  if(busy)return;
  if(status==='approved'&&!window.confirm(locale==='tr'?seller.store_name+' satıcısını onaylamak istiyor musunuz?':locale==='en'?'Approve seller "'+seller.store_name+'"?':'Одобрить продавца «'+seller.store_name+'»?'))return;
  setBusy(seller.user_id);setError('');
  try{await api('/api/admin/sellers',{action:'status',data:{userId:seller.user_id,status}});toast(tr('Satıcı durumu güncellendi.'));await load();}
  catch(e){setError(tr(e instanceof Error?e.message:'Satıcı durumu güncellenemedi.'));}
  finally{setBusy('');}
 }
 async function reviewProduct(product:Product,published:boolean){
  if(busy)return;
  if(published&&!window.confirm(locale==='tr'?product.name+' ürününü mağazada yayınlamak istiyor musunuz?':locale==='en'?'Publish "'+product.name+'" in the store?':'Опубликовать товар «'+product.name+'» в магазине?'))return;
  setBusy(product.id);setError('');
  try{
   await api('/api/admin/seller-products/'+encodeURIComponent(product.id),{published},'PATCH');
   toast(tr(published?'Satıcı ürünü yayınlandı.':'Satıcı ürünü gizlendi.'));
   await onRefresh();
  }catch(e){setError(tr(e instanceof Error?e.message:'Ürün durumu güncellenemedi.'));}
  finally{setBusy('');}
 }
 return <div className="seller-admin">
  <div className="admin-title"><div><span className="eyebrow">MARKETPLACE</span><h1>Satıcılar</h1><p>Satıcı başvurularını ve üçüncü taraf ürünlerini yönetin. Şu anda üçüncü taraf siparişlerde yalnızca demo ödeme yapılır.</p></div><button className="outline" onClick={()=>void load()}><RefreshCw size={16}/> Yenile</button></div>
  <section className="admin-panel">
   <div className="panel-heading"><div><h2>Satıcı hesabı oluştur</h2><p>Satıcı önce Gooby hesabı oluşturmuş olmalıdır. Hesabı e-posta adresiyle bulunur.</p></div><Store/></div>
   <form className="form-stack" onSubmit={createSeller}>
    <div className="form-grid"><label>Gooby hesap e-postası<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="seller@example.com"/></label><label>Mağaza adı<input required maxLength={120} value={storeName} onChange={e=>setStoreName(e.target.value)} placeholder="Satıcı mağazası"/></label></div>
    <div className="form-grid"><label>Satıcı türü<select value={sellerType} onChange={e=>setSellerType(e.target.value as typeof sellerType)}><option value="individual">Şahıs / Bireysel</option><option value="company">Şirket</option></select></label><label>Telefon<input type="tel" required maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+90…"/></label></div>
    <button className="primary" disabled={busy==='create'}>{busy==='create'?'Kaydediliyor…':'Satıcı hesabını oluştur'}</button>
   </form>
  </section>
  <section className="admin-panel">
   <div className="panel-heading"><div><h2>Satıcı hesapları</h2><p>{sellers.length} satıcı</p></div><UserCheck/></div>
   {loading?<p>Yükleniyor…</p>:sellers.length?<div className="table-scroll"><table><thead><tr><th>Mağaza</th><th>Hesap</th><th>Durum</th><th>Ürün</th><th>Demo satış</th><th>İşlemler</th></tr></thead><tbody>{sellers.map(s=><tr key={s.id}><td><b>{s.store_name}</b><small>{s.seller_type==='company'?'Şirket':'Bireysel'} · {s.contact_phone}</small></td><td><b>{s.email}</b><small><code>{s.user_id}</code></small></td><td><span className="status-badge">{({pending:'İnceleniyor',approved:'Onaylı',rejected:'Reddedildi',suspended:'Askıya alındı'} as Record<string,string>)[s.status]}</span></td><td>{s.publishedProductCount}/{s.productCount}</td><td>{s.paidOrders} sipariş · {money(s.grossSales)}</td><td><div className="button-group">{s.status!=='approved'&&<button className="primary" disabled={!!busy} onClick={()=>void setStatus(s,'approved')}><Check size={15}/> Onayla</button>}{s.status!=='rejected'&&<button className="outline" disabled={!!busy} onClick={()=>void setStatus(s,'rejected')}><UserX size={15}/> Reddet</button>}{s.status!=='suspended'&&<button className="outline" disabled={!!busy} onClick={()=>void setStatus(s,'suspended')}><Clock size={15}/> Askıya al</button>}</div></td></tr>)}</tbody></table></div>:<p>Henüz satıcı hesabı yok.</p>}
  </section>
  <section className="admin-panel">
   <div className="panel-heading"><div><h2>Satıcı ürünleri — yayın öncesi kontrol</h2><p>{products.filter(p=>!p.published).length} inceleme bekliyor</p></div><Package/></div>
   {products.length?products.map(p=><article className="seller-product-review" key={p.id}>
    <div className="order-top"><div><b>{p.name}</b><small>Satıcı ID: {p.sellerId} · {p.category}</small></div><span className="status-badge">{p.published?'Yayında':'Taslak / İnceleme'}</span></div>
    <p>{p.description}</p>
    <div className="order-items">{p.variants.map(v=><div key={v.id}><span><b>{v.label}</b><small>Satıcı: {money(v.sellerBasePrice||0)} · Müşteri: {money(v.price)}</small></span><strong>{v.stock} adet</strong></div>)}</div>
    <div className="button-group">{!p.published?<button className="primary" disabled={!!busy} onClick={()=>void reviewProduct(p,true)}><Check size={15}/> Onayla ve yayınla</button>:<button className="outline" disabled={!!busy} onClick={()=>void reviewProduct(p,false)}>Yayından kaldır</button>}</div>
   </article>):<p>Henüz üçüncü taraf ürün gönderilmedi.</p>}
  </section>
  {error&&<p className="form-error" role="alert">{error}</p>}
 </div>;
}
