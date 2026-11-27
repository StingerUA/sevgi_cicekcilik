import type {Env} from './contracts';
import {rpc} from './db';

type MailJob={id:string;kind:'order_received'|'payment_confirmed'|'order_shipped'|'order_delivered';recipient:string;payload:{orderId?:string;total?:number;items?:{name?:string;quantity?:number;price?:number}[];test?:boolean}};
type SMTPResponse={data?:{succeeded?:number;failed?:number;failures?:unknown[];email_id?:string};request_id?:string};
const labels={
 order_received:{subject:'Siparişiniz alındı',intro:'Siparişiniz kaydedildi. Ödeme henüz onaylanmadı.'},
 payment_confirmed:{subject:'Ödemeniz onaylandı',intro:'Ödemeniz doğrulandı. Siparişinizi hazırlamaya başlıyoruz.'},
 order_shipped:{subject:'Siparişiniz yola çıktı',intro:'Siparişiniz teslimat için yola çıktı.'},
 order_delivered:{subject:'Siparişiniz teslim edildi',intro:'Siparişiniz teslim edildi olarak işaretlendi.'}
};
const price=(minor:number)=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(minor/100);
const escape=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]||c));

export function renderOrderEmail(job:MailJob,origin:string){
 const label=labels[job.kind];
 if(!label||!job.payload?.orderId)throw new Error('Unknown email template');
 const id=job.payload.orderId;
 const lines=(job.payload.items||[]).slice(0,50).map(item=>`${item.name||'Ürün'} × ${Number(item.quantity)||1}`);
 const total=Number.isSafeInteger(job.payload.total)?price(job.payload.total!):null;
 const title=`Sevgi Çiçekçilik | ${label.subject}`;
 const body=[label.intro,`Sipariş numarası: ${id}`,...lines,...(total?[`Toplam: ${total}`]:[]),...(job.payload.test?['Bu bir test siparişidir.']:[]),`Siparişlerim: ${origin}/#orders`, 'Bu e-posta siparişinizle ilgilidir; reklam değildir.'].join('\n');
 const html=`<!doctype html><html lang="tr"><body style="font-family:Arial,sans-serif;color:#3d2931;background:#fcf8f7;padding:24px"><div style="max-width:580px;margin:auto;background:white;border-radius:16px;padding:28px"><h1 style="color:#8d4c60;font-size:27px">Sevgi Çiçekçilik</h1><h2>${escape(label.subject)}</h2><p>${escape(label.intro)}</p><p><b>Sipariş numarası:</b> ${escape(id)}</p>${lines.length?`<ul>${lines.map(x=>`<li>${escape(x)}</li>`).join('')}</ul>`:''}${total?`<p><b>Toplam: ${escape(total)}</b></p>`:''}${job.payload.test?'<p><em>Bu bir test siparişidir.</em></p>':''}<p><a href="${escape(origin)}/#orders">Siparişlerimi görüntüle</a></p><hr><small>Bu e-posta yalnızca siparişinizle ilgilidir; pazarlama mesajı içermez.</small></div></body></html>`;
 return {subject:title,text_body:body,html_body:html};
}
const validSender=(env:Env)=>!!env.MAIL_FROM&&/^\S+@\S+\.\S+$/.test(env.MAIL_FROM)&&!/(gooby|albaspace)/i.test(env.MAIL_FROM);
export function transactionalMailEnabled(env:Env){
 return env.EMAIL_NOTIFICATIONS_ENABLED==='true'&&!!env.SMTP2GO_API_KEY&&validSender(env);
}
export function mailTestReady(env:Env){return !!env.SMTP2GO_API_KEY&&validSender(env);}
async function smtpSend(env:Env,recipient:string,content:{subject:string;text_body:string;html_body:string}){
 if(!mailTestReady(env))throw new Error('SMTP2GO configuration is missing');
 if(!/^\S+@\S+\.\S+$/.test(recipient))throw new Error('Recipient email is invalid');
 const response=await fetch('https://api.smtp2go.com/v3/email/send',{method:'POST',headers:{'Content-Type':'application/json','X-Smtp2go-Api-Key':env.SMTP2GO_API_KEY!},body:JSON.stringify({sender:`Sevgi Çiçekçilik <${env.MAIL_FROM}>`,to:[recipient],...content}),signal:AbortSignal.timeout(12000)});
 const result=await response.json().catch(()=>({})) as SMTPResponse;
 if(!response.ok||result.data?.failed||result.data?.succeeded!==1)throw new Error('Mail provider did not accept message');
 return result.data?.email_id||'accepted';
}
export async function sendTestEmail(env:Env,recipient:string){
 return smtpSend(env,recipient,{
  subject:'Sevgi Çiçekçilik | Test e-postası',
  text_body:'Bu mesaj Sevgi Çiçekçilik yönetim panelinden gönderilen bir test e-postasıdır. Otomatik sipariş ve pazarlama bildirimleri etkinleştirilmedi.',
  html_body:'<!doctype html><html lang="tr"><body style="font-family:Arial,sans-serif;padding:24px"><h1>Sevgi Çiçekçilik</h1><h2>Test e-postası</h2><p>Bu mesaj yönetim panelinden gönderilmiştir.</p><p>Otomatik sipariş ve pazarlama bildirimleri etkinleştirilmedi.</p></body></html>'
 });
}
export type DemoEmailKind='order_received'|'payment_confirmed'|'campaign';
export function renderDemoEmail(kind:DemoEmailKind){
 const values={
  order_received:{subject:'Örnek sipariş oluşturuldu',heading:'Siparişiniz alındı',message:'SEVGI-ORNEK-1001 numaralı örnek sipariş kaydedildi. Sepet: örnek çiçek tasarımı × 1. Gerçek fiyat ve sipariş oluşturulmaz. Ödeme bekleniyor.'},
  payment_confirmed:{subject:'Örnek ödeme bildirimi',heading:'Ödemeniz onaylandı (DEMO)',message:'SEVGI-ORNEK-1001 numaralı sipariş için örnek tutarda demo ödeme onayı gösterilmektedir. Gerçek bir ödeme veya tahsilat yapılmadı.'},
  campaign:{subject:'Örnek Sevgi Çiçekçilik kampanyası',heading:'Çiçeklerde örnek tanıtım',message:'Sevgi Çiçekçilik tanıtım örneği: Çiçek tasarımlarında DEMO kampanya ön izlemesi! Bu bir promosyon ön izlemesidir; geçerli bir teklif veya indirim kodu değildir.'}
 } as const;
 const c=values[kind];if(!c)throw new Error('Invalid demo email kind');
 const warning='DEMO / TANITIM AMAÇLIDIR — GERÇEK SİPARİŞ VEYA ÖDEME YOKTUR.';
 const html_body=`<!doctype html><html lang="tr"><body style="font-family:Arial,sans-serif;color:#3d2931;background:#f7eeee;padding:30px"><div style="max-width:600px;margin:auto;padding:28px;background:white;border-radius:16px"><h1 style="color:#8d4c60">Sevgi Çiçekçilik</h1><p style="background:#f8e9ed;color:#703849;padding:14px;border:2px solid #b77d8c;font-weight:bold">${warning}</p><h2>${escape(c.heading)}</h2><p>${escape(c.message)}</p><hr><p style="font-size:13px">Bu ileti yalnızca sunum ve test içindir. Gerçek sipariş, tahsilat veya kampanya oluşturmaz.</p></div></body></html>`;
 return {subject:'[DEMO] Sevgi Çiçekçilik | '+c.subject,text_body:warning+'\n\n'+c.heading+'\n'+c.message+'\n\nBu ileti yalnızca sunum içindir.',html_body};
}
export async function sendDemoEmail(env:Env,recipient:string,kind:DemoEmailKind){
 return smtpSend(env,recipient,renderDemoEmail(kind));
}
export async function sendTransactionalMail(env:Env,job:MailJob){
 if(!transactionalMailEnabled(env))throw new Error('Sevgi Çiçekçilik mail delivery is disabled');
 return smtpSend(env,job.recipient,renderOrderEmail(job,env.APP_ORIGIN!));
}
export type MarketingMailJob={id:string;recipient:string;subject:string;message:string;token:string};
export function marketingMailEnabled(env:Env){return env.MARKETING_EMAIL_ENABLED==='true'&&mailTestReady(env);}
export function renderMarketingEmail(job:MarketingMailJob,origin:string){
 const unsubscribe=origin+'/api/marketing/unsubscribe?token='+encodeURIComponent(job.token);
 const subject='Sevgi Çiçekçilik | '+job.subject;
 const text_body=job.message+'\n\nSevgi Çiçekçilik kampanya bildirimi.\nE-posta aboneliğinden çıkış: '+unsubscribe;
 const html_body=`<!doctype html><html lang="tr"><body style="font-family:Arial,sans-serif;background:#fcf8f7;color:#3d2931;padding:24px"><div style="max-width:600px;margin:auto;background:white;padding:28px;border-radius:16px"><h1 style="color:#8d4c60">Sevgi Çiçekçilik</h1><h2>${escape(job.subject)}</h2><p style="white-space:pre-line">${escape(job.message)}</p><hr><p style="font-size:13px">Sevgi Çiçekçilik kampanya bildirimi. <a href="${escape(unsubscribe)}">E-posta aboneliğinden çık</a>.</p></div></body></html>`;
 return {subject,text_body,html_body};
}
export async function drainMarketingMail(env:Env){
 if(!marketingMailEnabled(env))return;
 const jobs=await rpc<MarketingMailJob[]>(env,'gooby_marketing_claim',{p_max:10});
 for(const job of jobs){
  try{
   const eligible=await rpc<boolean>(env,'gooby_marketing_can_send',{p_id:job.id});
   if(!eligible){await rpc(env,'gooby_marketing_finish',{p_id:job.id,p_state:'suppressed',p_provider_id:null});continue;}
   const providerId=await smtpSend(env,job.recipient,renderMarketingEmail(job,env.APP_ORIGIN!));
   await rpc(env,'gooby_marketing_finish',{p_id:job.id,p_state:'sent',p_provider_id:providerId});
  }catch{
   console.error('gooby_marketing_delivery_failed',{type:'campaign'});
   await rpc(env,'gooby_marketing_finish',{p_id:job.id,p_state:'retry',p_provider_id:null}).catch(()=>{});
  }
 }
}
export async function drainTransactionalMail(env:Env){
 if(!transactionalMailEnabled(env))return;
 const jobs=await rpc<MailJob[]>(env,'gooby_email_claim',{p_max:10});
 for(const job of jobs){
  try{
   const providerId=await sendTransactionalMail(env,job);
   await rpc(env,'gooby_email_finish',{p_id:job.id,p_success:true,p_provider_id:providerId});
  }catch{
   console.error('gooby_mail_delivery_failed',{kind:job.kind});
   await rpc(env,'gooby_email_finish',{p_id:job.id,p_success:false,p_provider_id:null}).catch(()=>{});
  }
 }
}
