'use client';
import {createContext,useContext,useEffect,useState,useCallback,useRef,ReactNode} from 'react';
import {initialStore,Store} from './catalog';
import type {LiveContext} from '../standalone/live-store';
const STORE_KEY='sevgi-preview-v1';
function openDB():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const request=indexedDB.open(STORE_KEY,1);request.onupgradeneeded=()=>request.result.createObjectStore('state');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
async function readDB():Promise<Store|undefined>{const db=await openDB();return new Promise((resolve,reject)=>{const request=db.transaction('state').objectStore('state').get('store');request.onsuccess=()=>{db.close();resolve(request.result);};request.onerror=()=>{db.close();reject(request.error);};});}
async function saveDB(value:Store){const db=await openDB();return new Promise<void>((resolve,reject)=>{const tx=db.transaction('state','readwrite');tx.objectStore('state').put(value,'store');tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};});}
export type StoreValue={store:Store;setStore:(value:Store|((s:Store)=>Store))=>boolean|Promise<boolean>;ready:boolean;toast:(message:string)=>void;live?:LiveContext};
export const StoreContext=createContext<StoreValue|null>(null);
export function StoreProvider({children}:{children:ReactNode}){const[store,setState]=useState<Store>(initialStore);const[ready,setReady]=useState(false);const[message,setMessage]=useState('');const current=useRef(store);const hydrated=useRef(false);const channel=useRef<BroadcastChannel|null>(null);const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);const saving=useRef(Promise.resolve());
 const toast=useCallback((text:string)=>{setMessage(text);clearTimeout(timer.current);timer.current=setTimeout(()=>setMessage(''),4500);},[]);
 useEffect(()=>{let alive=true;readDB().then(s=>{if(alive&&s?.version===1){current.current=s;setState(s);}}).catch(()=>toast('Tarayıcı kaydı kullanılamıyor; değişiklikler bu oturumda kalacak.')).finally(()=>{if(alive){hydrated.current=true;setReady(true);}});if(typeof BroadcastChannel!=='undefined'){channel.current=new BroadcastChannel(STORE_KEY);channel.current.onmessage=e=>{if(e.data?.version===1){current.current=e.data;setState(e.data);}};}return()=>{alive=false;channel.current?.close();clearTimeout(timer.current);};},[toast]);
 const setStore=useCallback((value:Store|((s:Store)=>Store))=>{if(!hydrated.current){toast('Veriler yükleniyor, lütfen tekrar deneyin.');return false;}const next=typeof value==='function'?value(current.current):value;current.current=next;setState(next);saving.current=saving.current.then(()=>saveDB(next)).catch(()=>toast('Kayıt başarısız. Tarayıcı depolama alanını kontrol edin.'));channel.current?.postMessage(next);return true;},[toast]);
 useEffect(()=>{document.documentElement.dataset.theme=store.preferences.theme;},[store.preferences.theme]);
 return <StoreContext.Provider value={{store,setStore,ready,toast}}>{children}{message&&<div className="toast" role="status">{message}</div>}</StoreContext.Provider>;
}
export function useStore(){const value=useContext(StoreContext);if(!value)throw new Error('StoreProvider is required');return value;}
