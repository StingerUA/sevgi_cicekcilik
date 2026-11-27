import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('address map tile origin is explicitly permitted by the production CSP',async()=>{
 const map=await readFile('app/components/AddressMap.tsx','utf8');
 const headers=await readFile('standalone/_headers','utf8');
 const tileUrl=map.match(/https:\/\/tile\.openstreetmap\.org\/\{z\}\/\{x\}\/\{y\}\.png/);
 assert.ok(tileUrl,'Leaflet should request tiles from the canonical OpenStreetMap host');
 const imagePolicy=headers.match(/img-src ([^;]+);/);
 assert.ok(imagePolicy,'CSP image-src directive must exist');
 assert.ok(imagePolicy[1].split(/\s+/).includes('https://tile.openstreetmap.org'),'CSP must allow the exact non-wildcard OSM tile host');
});

test('buyer storefront never exposes an administrative entry or management-panel copy',async()=>{
 const shop=await readFile('app/components/Shop.tsx','utf8');
 assert.doesNotMatch(shop,/href\s*=\s*["']\/admin\b/i);
 assert.doesNotMatch(shop,/\bYönetim paneli\b|\byönetim paneli\b/i);
 assert.doesNotMatch(shop,/<Link\b/);
});

import {pathToFileURL} from 'node:url';
import {join} from 'node:path';

test('Worker overrides asset CSP with a policy that loads real OpenStreetMap tiles',async()=>{
 const base=process.env.GOOBY_TEST_BUNDLE_DIR;
 assert.ok(base,'Run this test through pnpm test:backend');
 const worker=(await import(pathToFileURL(join(base,'index.mjs')))).default;
 const env={SUPABASE_URL:'https://project.supabase.co',ASSETS:{fetch:async()=>new Response('<html></html>',{headers:{'Content-Type':'text/html'}})}};
 const response=await worker.fetch(new Request('https://gooby.example/'),env,{waitUntil(){}});
 assert.equal(response.status,200);
 const policy=response.headers.get('Content-Security-Policy')||'';
 const sources=(policy.match(/img-src ([^;]+);/)||[])[1]?.split(/\s+/)||[];
 assert.ok(sources.includes('https://tile.openstreetmap.org'),'The actual Worker CSP must allow the exact tile host');
});

test('Worker health checks live database connectivity, not only secret presence',async()=>{
 const base=process.env.GOOBY_TEST_BUNDLE_DIR;
 assert.ok(base);
 const worker=(await import(pathToFileURL(join(base,'index.mjs')))).default;
 const env={SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'public-test',SUPABASE_SERVICE_ROLE_KEY:'legacy-service-test',APP_ORIGIN:'https://gooby.example'};
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async()=>Response.json({code:'PGRST301',message:'invalid key'},{status:401});
  const failed=await worker.fetch(new Request('https://gooby.example/api/health'),env,{waitUntil(){}});
  assert.equal(failed.status,503);
  assert.deepEqual((await failed.json()).database,'unavailable');
  globalThis.fetch=async()=>Response.json({products:[],orders:[]});
  const healthy=await worker.fetch(new Request('https://gooby.example/api/health'),env,{waitUntil(){}});
  assert.equal(healthy.status,200);
  assert.deepEqual((await healthy.json()).database,'connected');
 }finally{globalThis.fetch=original;}
});

test('uses apikey only with modern Supabase server keys',async()=>{
 const base=process.env.GOOBY_TEST_BUNDLE_DIR;
 assert.ok(base);
 const worker=(await import(pathToFileURL(join(base,'index.mjs')))).default;
 const env={SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'sb_publishable_test',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_example',APP_ORIGIN:'https://gooby.example'};
 const oldFetch=globalThis.fetch,seen=[];
 try{
  globalThis.fetch=async(_url,options)=>{
   const h=new Headers(options.headers);
   seen.push({key:h.get('apikey'),authorization:h.get('Authorization')});
   return Response.json({products:[],orders:[]});
  };
  assert.equal((await worker.fetch(new Request('https://gooby.example/api/health'),env,{waitUntil(){}})).status,200);
  env.SUPABASE_SERVICE_ROLE_KEY='legacy-jwt-test';
  assert.equal((await worker.fetch(new Request('https://gooby.example/api/health'),env,{waitUntil(){}})).status,200);
  assert.deepEqual(seen,[{key:'sb_secret_example',authorization:null},{key:'legacy-jwt-test',authorization:'Bearer legacy-jwt-test'}]);
 }finally{globalThis.fetch=oldFetch;}
});

test('Sevgi Çiçekçilik email templates are Turkish, escape product names and never claim payment before settlement',async()=>{
 const base=process.env.GOOBY_TEST_BUNDLE_DIR;
 assert.ok(base);
 const mailer=await import(pathToFileURL(join(base,'mailer.mjs')));
 const payload={orderId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',total:24000,test:false,items:[{name:'<script>bad</script>',quantity:2}]};
 const draft=mailer.renderOrderEmail({id:'test',kind:'order_received',recipient:'buyer@example.com',payload},'https://gooby.example');
 assert.match(draft.text_body,/Ödeme henüz onaylanmadı/);
 assert.doesNotMatch(draft.html_body,/<script>/);
 assert.match(draft.html_body,/&lt;script&gt;/);
 const paid=mailer.renderOrderEmail({id:'test',kind:'payment_confirmed',recipient:'buyer@example.com',payload},'https://gooby.example');
 assert.match(paid.text_body,/Ödemeniz doğrulandı/);
 assert.equal(mailer.transactionalMailEnabled({}),false);
 assert.equal(mailer.transactionalMailEnabled({EMAIL_NOTIFICATIONS_ENABLED:'true',MAIL_FROM:'sender@example.com'}),false);
 assert.equal(mailer.mailTestReady({SMTP2GO_API_KEY:'test',MAIL_FROM:'gooby@albaspace.com.tr'}),false);
 assert.equal(mailer.mailTestReady({SMTP2GO_API_KEY:'test',MAIL_FROM:'test@example.test'}),true);
});

test('owner test email sends one message while automated emails remain disabled',async()=>{
 const base=process.env.GOOBY_TEST_BUNDLE_DIR;
 assert.ok(base);
 const worker=(await import(pathToFileURL(join(base,'index.mjs')))).default;
 const env={SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'public-test',SUPABASE_SERVICE_ROLE_KEY:'service-test',APP_ORIGIN:'https://gooby.example',MAIL_FROM:'test@example.test',SMTP2GO_API_KEY:'test-smtp-key',EMAIL_NOTIFICATIONS_ENABLED:'false'};
 const original=globalThis.fetch, calls=[];
 try{
  globalThis.fetch=async(url,options)=>{
   const address=String(url);
   calls.push(address);
   if(address.endsWith('/auth/v1/user'))return Response.json({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',email:'owner@example.com',email_confirmed_at:'2026-10-21T00:00:00Z'});
   if(address.endsWith('/rest/v1/rpc/gooby_email_test_authorize'))return Response.json(null);
   if(address==='https://api.smtp2go.com/v3/email/send'){
    const msg=JSON.parse(options.body);
    assert.equal(msg.sender,'Sevgi Çiçekçilik <test@example.test>');
    assert.deepEqual(msg.to,['owner@example.com']);
    assert.match(msg.subject,/Test/);
    return Response.json({data:{succeeded:1,failed:0,email_id:'test-id'}});
   }
   throw new Error('Unexpected URL: '+address);
  };
  const response=await worker.fetch(new Request('https://gooby.example/api/email/test',{method:'POST',headers:{Origin:'https://gooby.example',Authorization:'Bearer valid'}}),env,{});
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true,accepted:true,recipient:'owner@example.com'});
  assert.equal(calls.filter(x=>x.includes('smtp2go.com')).length,1);
  assert.equal(env.EMAIL_NOTIFICATIONS_ENABLED,'false');
 }finally{globalThis.fetch=original;}
});
test('public and cross-origin users cannot send test email',async()=>{
 const base=process.env.GOOBY_TEST_BUNDLE_DIR;
 const worker=(await import(pathToFileURL(join(base,'index.mjs')))).default;
 const env={APP_ORIGIN:'https://gooby.example',SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'public-test',SUPABASE_SERVICE_ROLE_KEY:'service-test',MAIL_FROM:'test@example.test',SMTP2GO_API_KEY:'test-key'};
 const req=(origin,authorization)=>new Request('https://gooby.example/api/email/test',{method:'POST',headers:{Origin:origin,...(authorization?{Authorization:authorization}:{})}});
 assert.equal((await worker.fetch(req('https://attacker.example','Bearer valid'),env,{})).status,403);
 assert.equal((await worker.fetch(req('https://gooby.example'),env,{})).status,401);
});

test('DEMO mail templates visibly disclose that no order or payment exists',async()=>{
 const base=process.env.GOOBY_TEST_BUNDLE_DIR;
 const mailer=await import(pathToFileURL(join(base,'mailer.mjs')));
 for(const kind of ['order_received','payment_confirmed','campaign']){
  const content=mailer.renderDemoEmail(kind);
  assert.match(content.subject,/\[DEMO\]/);
  assert.match(content.text_body,/GERÇEK SİPARİŞ VEYA ÖDEME YOKTUR/);
  assert.match(content.html_body,/DEM[O]/);
  assert.doesNotMatch(content.text_body,/https:\/\/cpp.iyzipay.com/);
 }
 const sample=mailer.renderMarketingEmail({id:'x',recipient:'test@example.com',subject:'<script>bad</script>',message:'hello <img src=x onerror=alert(1)>',token:'demo'},'https://gooby.example');
 assert.doesNotMatch(sample.html_body,/<script>/);
 assert.match(sample.html_body,/&lt;script&gt;/);
 assert.match(sample.text_body,/api\/marketing\/unsubscribe/);
 assert.equal(mailer.marketingMailEnabled({SMTP2GO_API_KEY:'secret',MAIL_FROM:'test@example.test',MARKETING_EMAIL_ENABLED:'false'}),false);
 assert.equal(mailer.marketingMailEnabled({SMTP2GO_API_KEY:'secret',MAIL_FROM:'gooby@albaspace.com.tr',MARKETING_EMAIL_ENABLED:'true'}),false);
});
test('DEMO email is addressed only to authenticated owner email and never creates real orders',async()=>{
 const base=process.env.GOOBY_TEST_BUNDLE_DIR;
 const worker=(await import(pathToFileURL(join(base,'index.mjs')))).default;
 const env={APP_ORIGIN:'https://gooby.example',SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'public-test',SUPABASE_SERVICE_ROLE_KEY:'service-test',SMTP2GO_API_KEY:'test-secret',MAIL_FROM:'test@example.test',PAYMENT_MODE:'disabled',SALES_ENABLED:'false',MARKETING_EMAIL_ENABLED:'false'};
 const saved=globalThis.fetch,calls=[];
 try{
  globalThis.fetch=async(url,options)=>{
   const address=String(url);calls.push(address);
   if(address.endsWith('/auth/v1/user'))return Response.json({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',email:'owner@example.com',email_confirmed_at:'2026-10-21T00:00:00Z'});
   if(address.endsWith('/rest/v1/rpc/gooby_email_test_authorize'))return Response.json(null);
   if(address==='https://api.smtp2go.com/v3/email/send'){
    const body=JSON.parse(options.body);
    assert.deepEqual(body.to,['owner@example.com']);
    assert.match(body.subject,/\[DEMO\]/);
    assert.match(body.text_body,/GERÇEK SİPARİŞ VEYA ÖDEME YOKTUR/);
    return Response.json({data:{succeeded:1,failed:0}});
   }
   throw new Error('Unexpected network request: '+address);
  };
  const res=await worker.fetch(new Request('https://gooby.example/api/email/demo',{method:'POST',headers:{Origin:'https://gooby.example',Authorization:'Bearer valid','Content-Type':'application/json'},body:JSON.stringify({kind:'payment_confirmed'})}),env,{});
  assert.equal(res.status,200);
  assert.equal((await res.json()).demo,true);
  assert.equal(calls.filter(x=>x.includes('smtp2go.com')).length,1);
  assert.equal(calls.some(x=>x.includes('gooby_reserve')||x.includes('iyzipay.com')),false);
 }finally{globalThis.fetch=saved;}
});
test('bulk marketing cannot launch while İYS live delivery is not enabled',async()=>{
 const base=process.env.GOOBY_TEST_BUNDLE_DIR;
 const worker=(await import(pathToFileURL(join(base,'index.mjs')))).default;
 const env={APP_ORIGIN:'https://gooby.example',SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'test',SUPABASE_SERVICE_ROLE_KEY:'test',MARKETING_EMAIL_ENABLED:'false'};
 const saved=globalThis.fetch;
 try{
  globalThis.fetch=async()=>Response.json({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',email:'owner@example.com',email_confirmed_at:'2026-10-21T00:00:00Z'});
  const res=await worker.fetch(new Request('https://gooby.example/api/marketing/launch',{method:'POST',headers:{Origin:'https://gooby.example',Authorization:'Bearer valid','Content-Type':'application/json'},body:JSON.stringify({subject:'New offers',message:'Discounts for our customers'})}),env,{});
  assert.equal(res.status,409);
 }finally{globalThis.fetch=saved;}
});


test('public florist catalogue excludes third-party seller inventory and non-flower categories',async()=>{
 const shop=await readFile('app/components/Shop.tsx','utf8');
 const live=await readFile('standalone/live-store.tsx','utf8');
 assert.match(live,/const flowerCategories=new Set/);
 assert.match(live,/const flowerProducts=\(snapshot\.products\|\|\[\]\)\.filter\(p=>!p\.sellerId&&flowerCategories\.has\(p\.category\)\)/);\n assert.match(live,/products:flowerProducts\.length\?flowerProducts:initialProducts/);
 assert.doesNotMatch(shop,/className=\{\`wholesale-entry/);
 assert.doesNotMatch(shop,/title:'Satıcı paneli'/);
});
