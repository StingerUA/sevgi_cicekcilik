import {useEffect,useState,type FormEvent} from 'react';
import {useStore} from '../lib/store';
import LegalLinks from '../app/components/LegalLinks';

function GoogleIcon(){
 return <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/>
  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6C44.4 38.02 46.98 31.84 46.98 24.55Z"/>
  <path fill="#FBBC05" d="M10.53 28.59A14.41 14.41 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.87 23.87 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.97-6.19Z"/>
  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/>
 </svg>;
}

export default function AuthPanel({onDone=()=>{}}:{onDone?:()=>void}){
 const {live,store,setStore}=useStore();
 const [mode,setMode]=useState<'login'|'register'|'forgot'|'password'>(new URLSearchParams(window.location.search).has('reset')?'password':'login');
 const [busy,setBusy]=useState(false),[googleBusy,setGoogleBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{const restore=(event:PageTransitionEvent)=>{if(event.persisted){setGoogleBusy(false);setBusy(false);}};window.addEventListener('pageshow',restore);return()=>window.removeEventListener('pageshow',restore);},[]);
 if(!live)return null;
 const signed=!!live.user&&mode!=='password';
 const pending=busy||googleBusy;
 const canUseGoogle=!signed&&(mode==='login'||mode==='register');

 async function googleSignIn(){
  if(!live||pending)return;
  setGoogleBusy(true);
  setMessage('');
  try{
   if(/^\/(toptan|wholesale)\/?$/.test(location.pathname))sessionStorage.setItem('sevgi-auth-return','/toptan');
   const {data,error}=await live.client.auth.signInWithOAuth({
    provider:'google',
    options:{
     redirectTo:new URL(window.location.pathname.startsWith('/admin')?'/admin':'/',window.location.origin).href,
     queryParams:{prompt:'select_account'},
    },
   });
   if(error)throw error;
   if(!data.url)throw new Error('Google ile giriş başlatılamadı. Lütfen tekrar deneyin.');
   // The SDK navigates to Google. Keep all sign-in actions disabled until navigation.
  }catch(e){
   setMessage(e instanceof Error?e.message:'Google ile giriş başlatılamadı. Lütfen tekrar deneyin.');
   setGoogleBusy(false);
  }
 }

 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(pending)return;
  setBusy(true);
  setMessage('');
  const f=new FormData(e.currentTarget),email=String(f.get('email')||''),password=String(f.get('password')||'');
  try{
   if(mode==='password'){
    const {error}=await live!.client.auth.updateUser({password});
    if(error)throw error;
    history.replaceState(null,'','/');
    setMessage('Şifreniz güncellendi.');
    onDone();
   }else if(live!.user){
    if(await setStore(s=>({...s,profile:{...s.profile,name:String(f.get('name')||''),phone:String(f.get('phone')||'')}})))onDone();
   }else if(mode==='forgot'){
    const {error}=await live!.client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/?reset=1'});
    if(error)throw error;
    setMessage('Hesap mevcutsa şifre yenileme bağlantısı gönderildi.');
   }else if(mode==='register'){
    const {error,data}=await live!.client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/#account'}});
    if(error)throw error;
    if(data.session){await live!.refresh();onDone();}
    else setMessage('E-postanızdaki doğrulama bağlantısını açın. Ardından giriş yapabilirsiniz.');
   }else{
    const {error}=await live!.client.auth.signInWithPassword({email,password});
    if(error)throw error;
    await live!.refresh();
    onDone();
   }
  }catch(e){setMessage((e as Error).message);}
  finally{setBusy(false);}
 }

 return <section className="form-stack auth-panel" aria-busy={pending}>
  <h2>{signed?'Profil bilgilerim':mode==='register'?'Hesap oluştur':mode==='forgot'?'Şifremi unuttum':mode==='password'?'Yeni şifre belirle':'Sevgi Çiçekçilik’ye giriş yap'}</h2>
  <p>{signed?live.user!.email:canUseGoogle?'Google hesabınızla veya e-posta adresinizle giriş yapın, adreslerinize ve siparişlerinize erişin.':'Doğrulanmış e-posta hesabınızla adreslerinize ve siparişlerinize erişin.'}</p>
  {canUseGoogle&&<LegalLinks/>}
  {canUseGoogle&&<div className="google-auth-section">
   <button type="button" className="google-auth-button" onClick={googleSignIn} disabled={pending}>
    <GoogleIcon/><span>{googleBusy?'Google’a yönlendiriliyor…':'Google ile devam et'}</span>
   </button>
   <p className="google-auth-hint">İlk kez geliyorsanız Google hesabınızla Sevgi Çiçekçilik hesabınız oluşturulur.</p>
   <div className="auth-divider"><span/>veya e-posta ile<span/></div>
  </div>}
  <form className="form-stack" onSubmit={submit}>
   {signed?<>
    <label>Ad soyad<input name="name" required maxLength={100} defaultValue={store.profile.name} autoComplete="name"/></label>
    <label>Telefon<input name="phone" maxLength={30} defaultValue={store.profile.phone} autoComplete="tel"/></label>
   </>:<>
    {mode!=='password'&&<label>E-posta<input type="email" name="email" required autoComplete="email" maxLength={254}/></label>}
    {mode!=='forgot'&&<label>Şifre<input type="password" name="password" required minLength={mode==='login'?1:12} maxLength={128} autoComplete={mode==='login'?'current-password':'new-password'}/></label>}
   </>}
   {message&&<p role="status" className="form-error">{message}</p>}
   <button className="primary full" disabled={pending}>{busy?'İşleniyor…':signed?'Kaydet':mode==='register'?'Kayıt ol':mode==='forgot'?'Bağlantı gönder':mode==='password'?'Şifreyi güncelle':'Giriş yap'}</button>
  </form>
  {!signed&&<div className="button-group">
   <button type="button" className="text-button" disabled={pending} onClick={()=>{setMode(mode==='register'?'login':'register');setMessage('');}}>{mode==='register'?'Hesabım var':'Hesap oluştur'}</button>
   <button type="button" className="text-button" disabled={pending} onClick={()=>{setMode(mode==='forgot'?'login':'forgot');setMessage('');}}>{mode==='forgot'?'Girişe dön':'Şifremi unuttum'}</button>
  </div>}
 </section>;
}
