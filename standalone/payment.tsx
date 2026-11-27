import {useCallback,useEffect,useState} from 'react';
import {ShieldCheck,RefreshCw,ArrowLeft} from 'lucide-react';
import {useStore} from '../lib/store';
import {paymentLabel} from '../app/components/Shop';
import AuthPanel from './auth-panel';

type Payment={paymentStatus:string;provider:'paytr'|'iyzico';url:string|null};
export default function PaymentPage(){
 const {live,ready}=useStore();
 const [payment,setPayment]=useState<Payment|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const orderId=new URLSearchParams(location.search).get('order')||'';
 const client=live?.client,userId=live?.user?.id;
 const refresh=useCallback(async(signal?:AbortSignal)=>{
  if(!client||!userId)return;
  setLoading(true);setError('');
  try{
   if(!/^[a-f0-9]{8}-[a-f0-9-]{27}$/.test(orderId))throw new Error('Geçersiz sipariş bağlantısı.');
   const {data}=await client.auth.getSession();
   const response=await fetch('/api/orders/'+orderId+'/payment',{headers:{Authorization:`Bearer ${data.session?.access_token}`},cache:'no-store',signal});
   const result=await response.json() as Payment&{error?:string};
   if(!response.ok)throw new Error(result.error||'Ödeme durumu alınamadı.');
   if(result.url&&result.provider==='paytr'&&!/^https:\/\/www\.paytr\.com\/odeme\/guvenli\/[A-Za-z0-9_-]{16,500}$/.test(result.url))throw new Error('Ödeme bağlantısı doğrulanamadı.');
   if(!signal?.aborted)setPayment(result);
  }catch(e){if(!signal?.aborted)setError((e as Error).message);}finally{if(!signal?.aborted)setLoading(false);}
 },[client,userId,orderId]);
 useEffect(()=>{if(!ready||!userId)return;const abort=new AbortController();void refresh(abort.signal);return()=>abort.abort();},[ready,userId,refresh]);
 useEffect(()=>{
  if(payment?.paymentStatus!=='pending')return;
  let checks=0;
  const timer=setInterval(()=>{if(++checks>20){clearInterval(timer);return;}if(document.visibilityState==='visible')void refresh();},15000);
  return()=>clearInterval(timer);
 },[payment?.paymentStatus,refresh]);
 return <main className="payment-page"><a href="/" className="payment-brand"><span className="brand-wordmark"><strong>SEVGİ</strong><small>ÇİÇEKÇİLİK</small></span></a><h1>Güvenli ödeme</h1><p><ShieldCheck size={19}/> Tek çekim · Taksit yapılmaz</p>{!ready?<p>Oturumunuz doğrulanıyor…</p>:!live?.user?<AuthPanel/>:<><p className="muted">Kart bilgileriniz doğrudan PayTR üzerinde işlenir ve Sevgi Çiçekçilik tarafından saklanmaz.</p>{live.config.paymentMode==='sandbox'&&<p className="wholesale-note">Test ortamı: gerçek kart kullanmayın. Gerçek tahsilat yapılmaz.</p>}{error&&<p className="form-error" role="alert">{error}</p>}{payment&&<div className="payment-state" role="status"><b>Ödeme: {paymentLabel(payment.paymentStatus)}</b>{payment.paymentStatus==='pending'&&<small>Sonuç PayTR bildirimiyle doğrulanır. Bu sayfayı kapatmanız siparişi iptal etmez.</small>}</div>}{payment?.paymentStatus==='pending'&&payment.url&&(payment.provider==='paytr'?<iframe title="PayTR güvenli kart ödeme formu" src={payment.url} className="paytr-frame" referrerPolicy="no-referrer" allow="payment"/>:<a className="primary" href={payment.url}>Ödemeye devam et</a>)}<div className="payment-controls"><button className="outline" disabled={loading} onClick={()=>void refresh()}><RefreshCw size={17}/>{loading?'Kontrol ediliyor…':'Ödeme durumunu yenile'}</button><a className="text-button" href="/#orders"><ArrowLeft size={17}/> Siparişlerime dön</a></div></>}</main>;
}
