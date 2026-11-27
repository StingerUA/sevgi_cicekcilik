import {createClient,type SupabaseClient,type Session} from '@supabase/supabase-js';
import {useState,useEffect,useRef,useCallback,type ReactNode} from 'react';
import {StoreContext,type StoreValue} from '../lib/store';
import {initialStore,type Store,type Product} from '../lib/catalog';
import {translateText} from '../lib/localization';
export type LiveConfig={configured:boolean;supabaseUrl:string;supabaseKey:string;paymentMode:string;paymentProvider?:'paytr'|'iyzico';paymentsReady?:boolean;salesEnabled:boolean;termsUrl:string;privacyUrl:string;merchantName:string;emailNotificationsEnabled?:boolean;emailTestReady?:boolean;marketingEmailEnabled?:boolean};
export type LiveContext={user:{id:string;email:string}|null;role:string|null;client:SupabaseClient;config:LiveConfig;refresh:()=>Promise<void>;signOut:()=>Promise<void>;loadOlderOrders:()=>Promise<void>;command:(action:string,data:unknown)=>Promise<void>;upload:(file:File)=>Promise<string>;wholesaleCheckout:(data:Record<string,unknown>)=>Promise<{orderId:string;paymentStatus:string}>;checkout:(data:Record<string,unknown>)=>Promise<{url?:string;orderId:string;paymentStatus?:string}>;marketplaceDemoCheckout:(data:Record<string,unknown>)=>Promise<{orderId:string;paymentStatus:string;demo:boolean;realFunds:boolean}>};
type Snapshot={wholesale?:Store['wholesale'];products:Product[];campaigns:Store['campaigns'];delivery:Store['delivery'];orders:Store['orders'];tickets:Store['tickets'];role:string|null;user:LiveContext['user'];customer:Partial<Pick<Store,'addresses'|'favorites'|'profile'|'preferences'>>|null;marketingSubscribed?:boolean};
const flowerCategories=new Set(['gul-buketleri','ithal-guller','mevsim-buketleri','gerbera-buketleri','karisik-buketler','kutuda-cicek','orkideler','saksi-cicekleri','teraryum-bonsai-kaktus','cicek-cikolata','isteme-nisan','dogum-gunu','yeni-bebek','gecmis-olsun','gelin-arabasi','organizasyon','celenkler','ozel-tasarimlar']);
const blank=():Store=>({...structuredClone(initialStore),products:[],campaigns:[]});
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export function LiveStoreProvider({children,config}:{children:ReactNode;config:LiveConfig}){
 const [client]=useState(()=>createClient(config.supabaseUrl,config.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}}));
 const [store,setState]=useState<Store>(blank),[ready,setReady]=useState(false),[message,setMessage]=useState(''),[role,setRole]=useState<string|null>(null),[user,setUser]=useState<LiveContext['user']>(null);
 const current=useRef(store),session=useRef<Session|null>(null),queue=useRef(Promise.resolve()),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),generation=useRef(0);
 const toast=useCallback((text:string)=>{setMessage(translateText(current.current.preferences.language||'tr',text));clearTimeout(timer.current);timer.current=setTimeout(()=>setMessage(''),6000);},[]);
 const set=(s:Store)=>{current.current=s;setState(s);try{localStorage.setItem('sevgi-cart-v1',JSON.stringify({cart:s.cart,theme:s.preferences.theme,language:s.preferences.language}));}catch{/* cart remains usable in memory */}};
 const request=useCallback(async<T=Snapshot,>(path:string,body?:unknown,method?:string):Promise<T>=>{const {data}=await client.auth.getSession();const response=await fetch(path,{method:method||(body?'POST':'GET'),headers:{...(data.session?{Authorization:`Bearer ${data.session.access_token}`} : {}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});const result=await response.json() as T&{error?:string};if(!response.ok)throw new Error(result.error||'İşlem tamamlanamadı.');return result;},[client]);
 const refresh=useCallback(async()=>{
  const epoch=generation.current;let snapshot=await request('/api/catalog');let signedUser:LiveContext['user']=null;
  if(session.current){snapshot=await request('/api/me');signedUser=snapshot.user;if(location.pathname.startsWith('/admin')&&snapshot.role)snapshot=await request('/api/me?scope=admin');}
  if(epoch!==generation.current)return;
  const customer=snapshot.customer||{},base=current.current;
  set({...blank(),...base,products:snapshot.products.filter(p=>!p.sellerId&&flowerCategories.has(p.category)),wholesale:snapshot.wholesale,campaigns:snapshot.campaigns,delivery:snapshot.delivery,orders:snapshot.orders||[],tickets:snapshot.tickets||[],addresses:customer.addresses||[],favorites:customer.favorites||(signedUser?[]:base.favorites),profile:{name:customer.profile?.name||'',phone:customer.profile?.phone||'',email:signedUser?.email||'',preview:!!signedUser},preferences:{...base.preferences,...customer.preferences,...(signedUser?{email:!!snapshot.marketingSubscribed}:{})},selectedAddress:(customer.addresses||[]).some((a:{id:string})=>a.id===base.selectedAddress)?base.selectedAddress:customer.addresses?.[0]?.id||''});
  setRole(snapshot.role||null);setUser(signedUser);setReady(true);
 },[request]);
 useEffect(()=>{let alive=true;try{const local=JSON.parse(localStorage.getItem('sevgi-cart-v1')||'{}');if(Array.isArray(local.cart))current.current.cart=local.cart.filter((x:any)=>typeof x.productId==='string'&&typeof x.variantId==='string'&&Number.isInteger(x.quantity)&&x.quantity>0&&x.quantity<=100).slice(0,50);if(local.theme==='dark')current.current.preferences.theme='dark';if(['tr','en','ru'].includes(local.language))current.current.preferences.language=local.language;}catch{}
  const {data:{subscription}}=client.auth.onAuthStateChange((_event,s)=>{const changed=session.current?.user.id!==s?.user.id;session.current=s;if(changed){generation.current++;setReady(false);setUser(null);setRole(null);current.current={...blank(),cart:current.current.cart};}queueMicrotask(()=>{if(alive)refresh().catch(e=>toast(e.message));});});
  client.auth.getSession().then(({data})=>{session.current=data.session;if(alive)refresh().catch(e=>toast(e.message));});
  const focus=()=>refresh().catch(e=>toast(e.message));window.addEventListener('focus',focus);return()=>{alive=false;subscription.unsubscribe();window.removeEventListener('focus',focus);clearTimeout(timer.current);};
 },[client,refresh,toast]);
 useEffect(()=>{document.documentElement.dataset.theme=store.preferences.theme;},[store.preferences.theme]);
 const command=async(action:string,data:unknown)=>{await request('/api/command',{action,data});};
 const commit:StoreValue['setStore']=(value)=>{
  const task=queue.current.then(async()=>{const before=current.current,next=typeof value==='function'?value(before):value;const actions:{action:string;data:unknown}[]=[];
   const changedOrder=next.orders.find(o=>{const old=before.orders.find(x=>x.id===o.id);return old&&old.status!==o.status;});
   if(changedOrder){actions.push({action:'order.status',data:{id:changedOrder.id,status:changedOrder.status}});}
   else{
    if(!equal(before.orders,next.orders))throw new Error('Siparişler yalnızca sunucuda oluşturulabilir.');
    for(const p of next.products){const old=before.products.find(x=>x.id===p.id);if(!equal(old,p))actions.push({action:'product.save',data:p});}
    for(const p of before.products)if(!next.products.some(x=>x.id===p.id))actions.push({action:'product.hide',data:{id:p.id}});
    for(const c of next.campaigns)if(!equal(before.campaigns.find(x=>x.id===c.id),c))actions.push({action:'campaign.save',data:c});
    if(!equal(before.delivery,next.delivery))actions.push({action:'delivery.save',data:{...next.delivery,revision:before.delivery.revision}});
   }
   const customer:Record<string,unknown>={};
   if(!equal(before.addresses,next.addresses))customer.addresses=next.addresses;
   if(!equal(before.favorites,next.favorites))customer.favorites=next.favorites;
   if(before.profile.name!==next.profile.name||before.profile.phone!==next.profile.phone)customer.profile={name:next.profile.name,phone:next.profile.phone};
   if(!equal(before.preferences,next.preferences))customer.preferences=next.preferences;
   if(session.current&&before.preferences.email!==next.preferences.email)actions.push({action:'marketing.consent',data:{consent:next.preferences.email}});
   if(Object.keys(customer).length&&session.current)actions.push({action:'customer.save',data:customer});
   if(!session.current&&(customer.addresses||customer.profile))throw new Error('Adres kaydetmek için giriş yapın.');
   for(const t of next.tickets){const old=before.tickets.find(x=>x.id===t.id);if(!old)actions.push({action:'ticket.create',data:{topic:t.topic,subject:t.subject,body:t.body}});else if(t.status!==old.status)actions.push({action:'ticket.status',data:{id:t.id,status:t.status}});}
   for(const action of actions)await command(action.action,action.data);
   set({...current.current,cart:next.cart,selectedAddress:next.selectedAddress,preferences:next.preferences,...(!session.current?{favorites:next.favorites}:{})});
   if(actions.length)await refresh();return true;
  });queue.current=task.then(()=>{},()=>{});return task.catch(async e=>{toast(e.message);await refresh().catch(()=>{});return false;});
 };
 const live:LiveContext={user,role,client,config,refresh,command,loadOlderOrders:async()=>{const last=current.current.orders.at(-1);if(!last)return;const rows=await request<Store['orders']>('/api/orders?before='+encodeURIComponent(last.createdAt)+'&id='+last.id+(location.pathname.startsWith('/admin')?'&scope=admin':''));set({...current.current,orders:[...current.current.orders,...rows.filter(o=>!current.current.orders.some(x=>x.id===o.id))]});if(!rows.length)toast('Daha eski sipariş yok.');},signOut:async()=>{const {error}=await client.auth.signOut();if(error)throw error;},upload:async file=>{const {data}=await client.auth.getSession();const response=await fetch('/api/media',{method:'POST',headers:{Authorization:`Bearer ${data.session?.access_token}`,'Content-Type':file.type},body:file});const result=await response.json() as {url:string;error?:string};if(!response.ok)throw new Error(result.error);return result.url;},wholesaleCheckout:async data=>request<{orderId:string;paymentStatus:string}>('/api/wholesale/checkout',data),checkout:async data=>request<{url?:string;orderId:string;paymentStatus?:string}>('/api/checkout',data),marketplaceDemoCheckout:async data=>request<{orderId:string;paymentStatus:string;demo:boolean;realFunds:boolean}>('/api/marketplace/demo-checkout',data)};
 return <StoreContext.Provider value={{store,setStore:commit,ready,toast,live}}>{children}{!ready&&<div className="connection-status" role="status">Mağaza bilgileri yükleniyor… <button onClick={()=>refresh().catch(e=>toast(e.message))}>Yeniden dene</button></div>}{message&&<div className="toast" role="status">{message}</div>}</StoreContext.Provider>;
}
