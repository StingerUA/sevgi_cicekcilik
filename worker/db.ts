import type {Env} from './contracts';
export class HttpError extends Error{constructor(public status:number,message:string){super(message);}}
export function configured(env:Env){return !!(env.SUPABASE_URL&&/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(env.SUPABASE_URL)&&!env.SUPABASE_URL.includes('qfohfbuwnpjcbhmyosaf')&&env.SUPABASE_ANON_KEY&&env.SUPABASE_SERVICE_ROLE_KEY&&env.APP_ORIGIN&&/^https:\/\/[^/]+$/.test(env.APP_ORIGIN));}
export function requireConfig(env:Env){if(!configured(env))throw new HttpError(503,'Mağaza bağlantıları henüz tamamlanmadı.');}
export async function rpc<T=unknown>(env:Env,name:string,args:Record<string,unknown>={}):Promise<T>{
 requireConfig(env);
 const key=env.SUPABASE_SERVICE_ROLE_KEY!;
 const headers:Record<string,string>={apikey:key,'Content-Type':'application/json'};
 if(!key.startsWith('sb_secret_'))headers.Authorization=`Bearer ${key}`;
 const response=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`,{method:'POST',headers,body:JSON.stringify(args),signal:AbortSignal.timeout(15000)});
 if(!response.ok){
  const e=await response.json().catch(()=>({})) as {code?:string;message?:string};
  console.error('gooby_supabase_rpc_failed',{function:name,status:response.status,code:typeof e.code==='string'?e.code.slice(0,30):'unknown'});
  if(e.code==='P0001')throw new HttpError(409,e.message||'İşlem tamamlanamadı.');
  if(response.status===401||response.status===403)throw new HttpError(503,'Supabase erişim anahtarlarını kontrol edin.');
  if(response.status===404)throw new HttpError(503,'Supabase Gooby veritabanı işlevlerini kontrol edin.');
  throw new HttpError(503,'Veri hizmeti yanıt vermedi. Lütfen tekrar deneyin.');
 }
 const raw=await response.text();return (raw?JSON.parse(raw):null) as T;
}
export async function authenticate(request:Request,env:Env):Promise<{id:string;email:string}>{
 requireConfig(env);const bearer=request.headers.get('Authorization');if(!bearer?.startsWith('Bearer ')||bearer.length>8192)throw new HttpError(401,'Lütfen giriş yapın.');
 const response=await fetch(`${env.SUPABASE_URL}/auth/v1/user`,{headers:{apikey:env.SUPABASE_ANON_KEY!,Authorization:bearer},signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new HttpError(response.status>=500?503:401,'Oturum doğrulanamadı. Tekrar giriş yapın.');
 const user=await response.json() as {id:string;email?:string;email_confirmed_at?:string};if(!user.id||!user.email_confirmed_at||!user.email)throw new HttpError(403,'E-posta adresinizi doğrulayın.');
 return {id:user.id,email:user.email};
}
export function json(data:unknown,status=200){return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
export async function readBytes(request:{body:ReadableStream<Uint8Array>|null},max:number){const reader=request.body?.getReader();if(!reader)return new Uint8Array();const parts:Uint8Array[]=[];let size=0;while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new HttpError(413,'İstek çok büyük.');}parts.push(value);}const result=new Uint8Array(size);let offset=0;for(const part of parts){result.set(part,offset);offset+=part.byteLength;}return result;}
export async function readJSON(request:Request,max=65536){const raw=new TextDecoder().decode(await readBytes(request,max));try{return JSON.parse(raw);}catch{throw new HttpError(400,'Geçersiz istek.');}}
export function sameOrigin(request:Request,env:Env){const origin=request.headers.get('Origin');if(origin!==env.APP_ORIGIN)throw new HttpError(403,'Geçersiz istek kaynağı.');}
