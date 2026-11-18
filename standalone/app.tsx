import {createRoot} from 'react-dom/client';
import {useEffect,useState} from 'react';
import Shop from '../app/components/Shop';
import Wholesale from '../app/components/Wholesale';
import Admin from '../app/components/Admin';
import {useStore} from '../lib/store';
import {LiveStoreProvider,type LiveConfig} from './live-store';
import AuthPanel from './auth-panel';
import PaymentPage from './payment';
import Localized from '../app/components/Localized';
import SellerApplication from '../app/components/SellerApplication';
import SellerDashboard from '../app/components/SellerDashboard';
import '../app/globals.css';
function ContentInner(){const {live,ready,store}=useStore();useEffect(()=>{if(ready&&live?.user&&location.pathname==='/'){try{if(sessionStorage.getItem('gooby-auth-return')==='/toptan'){sessionStorage.removeItem('gooby-auth-return');location.replace('/toptan');}}catch{}}},[ready,live?.user?.id]);if(location.pathname==='/odeme')return <PaymentPage/>;if(location.pathname==='/seller')return <SellerApplication/>;if(location.pathname==='/seller/dashboard')return <SellerDashboard/>;if(new URLSearchParams(location.search).has('reset'))return <main className="standalone-gate"><AuthPanel onDone={()=>location.assign('/#account')}/></main>;if(location.pathname.startsWith('/admin')){if(!ready)return <main className="standalone-gate">Oturumunuz doğrulanıyor…</main>;if(!live?.user)return <main className="standalone-gate"><a href="/">← Mağazaya dön</a><AuthPanel/></main>;if(!live.role)return <main className="standalone-gate"><h1>Personel yetkisi gerekiyor</h1><p>Bu hesap için yönetim erişimi tanımlı değil.</p><a href="/">Mağazaya dön</a></main>;return <Admin/>;}return /^\/(toptan|wholesale)\/?$/.test(location.pathname)?<Wholesale key={live?.user?.id||'guest'}/>:<Shop/>;}
function Content(){const {store}=useStore();return <Localized locale={store.preferences.language||'tr'}><ContentInner/></Localized>;}
function App(){const [config,setConfig]=useState<LiveConfig|null>(null),[error,setError]=useState('');useEffect(()=>{fetch('/api/config').then(r=>{if(!r.ok)throw Error();return r.json() as Promise<LiveConfig>;}).then(setConfig).catch(()=>setError('Bağlantı kurulamadı. Sayfayı yenileyin.'));},[]);if(error)return <main className="standalone-gate">{error}</main>;if(!config)return <main className="standalone-gate">Gooby yükleniyor…</main>;if(!config.configured)return <main className="standalone-gate"><img src="/assets/gooby-logo.png" width="110" alt="Gooby"/><h1>Gooby yakında burada.</h1><p>Mağazamız hazırlanıyor. Sipariş alımı henüz açılmadı.</p></main>;return <LiveStoreProvider config={config}><Content/></LiveStoreProvider>;}
createRoot(document.getElementById('root')!).render(<App/>);
