import {pathToFileURL} from 'node:url';

// Inspect readiness only. Error messages contain setting names, never values.
export function checkDeploymentConfig(env){
 const errors=[];
 const present=key=>typeof env[key]==='string'&&env[key].trim().length>0;
 const requireKeys=keys=>{for(const key of keys)if(!present(key))errors.push(`Missing ${key}`);};
 const https=(key,originOnly=false)=>{
  if(!present(key))return;
  try{const url=new URL(env[key]);if(url.protocol!=='https:'||url.username||url.password||(originOnly&&url.origin!==env[key]))throw Error();}
  catch{errors.push(`Invalid HTTPS ${originOnly?'origin':'URL'}: ${key}`);}
 };
 requireKeys(['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','APP_ORIGIN']);
 https('SUPABASE_URL',true);https('APP_ORIGIN',true);
 if(env.SUPABASE_URL?.includes('qfohfbuwnpjcbhmyosaf'))errors.push('City Guide is not a Gooby deployment target');
 const provider=env.PAYMENT_PROVIDER||'iyzico',mode=env.PAYMENT_MODE||'disabled';
 if(!['paytr','iyzico'].includes(provider))errors.push('Invalid PAYMENT_PROVIDER');
 if(!['disabled','sandbox','live'].includes(mode))errors.push('Invalid PAYMENT_MODE');
 if(['sandbox','live'].includes(mode)){
  requireKeys(provider==='paytr'?['PAYTR_MERCHANT_ID','PAYTR_MERCHANT_KEY','PAYTR_MERCHANT_SALT']:['IYZICO_API_KEY','IYZICO_SECRET_KEY']);
  if(provider==='paytr'&&present('PAYTR_MERCHANT_ID')&&!/^\d+$/.test(env.PAYTR_MERCHANT_ID))errors.push('Invalid PAYTR_MERCHANT_ID');
 }
 if(mode==='live'){
  requireKeys(['TERMS_URL','PRIVACY_URL','MERCHANT_NAME']);
  https('TERMS_URL');https('PRIVACY_URL');
  if(env.SALES_ENABLED!=='true')errors.push('Live checkout requires SALES_ENABLED=true');
 }
 return {ok:errors.length===0,provider,mode,errors};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=checkDeploymentConfig(process.env);
 if(!result.ok){console.error(result.errors.join('\n'));process.exitCode=1;}
 else console.log(`Configuration valid (${result.provider}, ${result.mode}). This does not replace PayTR merchant acceptance.`);
}
