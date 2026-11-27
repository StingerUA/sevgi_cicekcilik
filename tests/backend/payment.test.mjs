import {test,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const base=process.env.GOOBY_TEST_BUNDLE_DIR;if(!base)throw new Error('Run pnpm test:backend');
const {hmac,responseSignature,verifyWebhook,minor,hostedUrl,reconcile,initialize}=await import(pathToFileURL(join(base,'iyzico.mjs')));
const worker=(await import(pathToFileURL(join(base,'index.mjs')))).default;
const env={SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'public-test',SUPABASE_SERVICE_ROLE_KEY:'service-test',APP_ORIGIN:'https://gooby.example',PAYMENT_MODE:'sandbox',IYZICO_API_KEY:'test-key',IYZICO_SECRET_KEY:'test-secret'};
const savedFetch=globalThis.fetch;afterEach(()=>{globalThis.fetch=savedFetch;});
const order={id:'11111111-1111-4111-8111-111111111111',test:true,total:44900,subtotal:40000,discount:0,delivery:4900,paymentStatus:'pending',items:[{name:'Cheese',productId:'cheese',variantId:'std',price:20000,quantity:2}],address:{name:'Test Buyer',line:'Test Street 10',district:'Efeler',phone:'05310000000'}};
const record={order,payment:{token:'test-token',details:{}}};
async function signedResult(changes={}){const d={status:'success',paymentStatus:'SUCCESS',paymentId:'test-payment',currency:'TRY',basketId:order.id,conversationId:order.id,paidPrice:'449.00',price:'449.00',token:'test-token',fraudStatus:1,itemTransactions:[],...changes};d.signature=await hmac('test-secret',[d.paymentStatus,d.paymentId,d.currency,d.basketId,d.conversationId,String(Number(d.paidPrice)),String(Number(d.price)),d.token].join(':'));return d;}
test('HMAC SHA256 matches a known vector',async()=>{assert.equal(await hmac('key','The quick brown fox jumps over the lazy dog'),'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8');});
test('response signature normalizes decimals and fails on forged fields',async()=>{const d=await signedResult();const keys=['paymentStatus','paymentId','currency','basketId','conversationId','paidPrice','price','token'];assert.equal(await responseSignature('test-secret',d,keys),true);d.price='1';assert.equal(await responseSignature('test-secret',d,keys),false);});
test('webhook V3 validates HPP payload and rejects tampering',async()=>{const p={iyziEventType:'CHECKOUT_FORM_AUTH',iyziPaymentId:'42',token:'t',paymentConversationId:'c',status:'SUCCESS'};const signature=await hmac('s','sCHECKOUT_FORM_AUTH42tcSUCCESS');assert.equal(await verifyWebhook('s',p,signature),true);assert.equal(await verifyWebhook('s',{...p,status:'FAILURE'},signature),false);});
test('money conversion never rounds fractional kuruş silently',()=>{assert.equal(minor('10.50000'),1050);assert.throws(()=>minor('10.501'));assert.throws(()=>minor('-1'));assert.throws(()=>minor('NaN'));});
test('hosted redirect refuses arbitrary hosts, protocols and wrong environment',()=>{assert.equal(hostedUrl('https://sandbox-cpp.iyzipay.com/x','sandbox'),'https://sandbox-cpp.iyzipay.com/x');assert.throws(()=>hostedUrl('https://evil.test','sandbox'));assert.throws(()=>hostedUrl('javascript:alert(1)','sandbox'));assert.throws(()=>hostedUrl('https://cpp.iyzipay.com','sandbox'));});
test('reconciliation checks authoritative amount before recording paid',async()=>{let writes=0;globalThis.fetch=async url=>{if(String(url).includes('iyzipay.com'))return Response.json(await signedResult({paidPrice:'1'}));writes++;return Response.json(null);};await assert.rejects(reconcile(env,record),/doğrulanamadı/);assert.equal(writes,0);});
test('a forged success response cannot settle a payment',async()=>{globalThis.fetch=async()=>Response.json({...await signedResult(),signature:'0'.repeat(64)});await assert.rejects(reconcile(env,record),/doğrulanamadı/);});
test('verified payment records only transaction references, no card fields',async()=>{let body;globalThis.fetch=async(url,options)=>{if(String(url).includes('iyzipay.com'))return Response.json({...await signedResult(),cardNumber:'must-not-persist',binNumber:'must-not-persist'});body=JSON.parse(options.body);return Response.json({});};await reconcile(env,record);assert.equal(body.p_data.state,'paid');assert.deepEqual(body.p_data.details,{transactions:[]});assert.equal(JSON.stringify(body).includes('must-not-persist'),false);});
test('fraud-review result remains review and is never approved automatically',async()=>{let state;globalThis.fetch=async(url,options)=>{if(String(url).includes('iyzipay.com'))return Response.json(await signedResult({fraudStatus:0}));state=JSON.parse(options.body).p_data.state;return Response.json({});};await reconcile(env,record);assert.equal(state,'review');});
test('provider initialize uses stored price, idempotent conversation and no client price',async()=>{let payload;globalThis.fetch=async(url,options)=>{if(String(url).includes('iyzipay.com')){payload=JSON.parse(options.body);return Response.json({status:'success',conversationId:order.id,token:'provider-token',paymentPageUrl:'https://sandbox-cpp.iyzipay.com/test',signature:await hmac('test-secret',order.id+':provider-token')});}assert.equal(String(options.body).includes('12345678901'),false);return Response.json({});};await initialize(env,order,{id:'buyer',email:'test@example.com'},'12345678901','127.0.0.1');assert.equal(payload.paidPrice,'449.00');assert.equal(payload.basketItems.reduce((n,x)=>n+minor(x.price),0),44900);assert.match(payload.callbackUrl,/order=/);});
test('API rejects request without valid session before invoking a database command',async()=>{const calls=[];globalThis.fetch=async url=>{calls.push(String(url));return Response.json({}, {status:401});};const response=await worker.fetch(new Request(env.APP_ORIGIN+'/api/command',{method:'POST',headers:{Origin:env.APP_ORIGIN,Authorization:'Bearer invalid','Content-Type':'application/json'},body:JSON.stringify({action:'product.hide',data:{id:'cheese'}})}),env,{});assert.equal(response.status,401);assert.equal(calls.length,1);assert.match(calls[0],/auth\/v1\/user/);});
test('API rejects cross-origin mutation even with a bearer token',async()=>{globalThis.fetch=()=>{throw new Error('must not reach network');};const response=await worker.fetch(new Request(env.APP_ORIGIN+'/api/command',{method:'POST',headers:{Origin:'https://evil.example',Authorization:'Bearer valid'},body:'{}'}),env,{});assert.equal(response.status,403);});
test('unconfigured production backend fails closed',async()=>{const response=await worker.fetch(new Request('https://gooby.example/api/checkout',{method:'POST',headers:{Origin:'https://gooby.example'},body:'{}'}),{APP_ORIGIN:'https://gooby.example'},{});assert.equal(response.status,503);});
test('old live PayTR secrets cannot reactivate florist checkout',async()=>{
 const saved=globalThis.fetch;
 try{
  globalThis.fetch=()=>{throw new Error('disabled checkout must not reach auth or payment providers');};
  const live={...env,PAYMENT_MODE:'live',PAYMENT_PROVIDER:'paytr',SALES_ENABLED:'true',PAYTR_MERCHANT_ID:'123456',PAYTR_MERCHANT_KEY:'old-key',PAYTR_MERCHANT_SALT:'old-salt'};
  const config=await worker.fetch(new Request(env.APP_ORIGIN+'/api/config'),live,{});
  const publicConfig=await config.json();
  assert.equal(publicConfig.paymentMode,'disabled');
  assert.equal(publicConfig.paymentProvider,'disabled');
  assert.equal(publicConfig.paymentsReady,false);
  assert.equal(publicConfig.salesEnabled,false);
  const response=await worker.fetch(new Request(env.APP_ORIGIN+'/api/checkout',{method:'POST',headers:{Origin:env.APP_ORIGIN,Authorization:'Bearer valid','Content-Type':'application/json'},body:'{}'}),live,{});
  assert.equal(response.status,503);
 }finally{globalThis.fetch=saved;}
});
test('webhook with missing signature cannot change state',async()=>{globalThis.fetch=()=>{throw new Error('must not reach network');};const response=await worker.fetch(new Request(env.APP_ORIGIN+'/api/payments/webhook',{method:'POST',body:JSON.stringify({token:'t'})}),env,{});assert.equal(response.status,401);});
test('stopping live sales still reconciles payments already in progress',async()=>{let state;globalThis.fetch=async(url,options)=>{if(String(url).includes('iyzipay.com')){assert.equal(new URL(url).origin,'https://api.iyzipay.com');return Response.json(await signedResult());}state=JSON.parse(options.body).p_data.state;return Response.json({});};await reconcile({...env,PAYMENT_MODE:'live',SALES_ENABLED:'false'},{...record,order:{...order,test:false}});assert.equal(state,'paid');});
test('stopping live sales prevents a new payment initialization',async()=>{globalThis.fetch=()=>{throw new Error('must not reach network');};await assert.rejects(initialize({...env,PAYMENT_MODE:'live',SALES_ENABLED:'false'},{...order,test:false},{id:'buyer',email:'test@example.com'},'12345678901','127.0.0.1'),/Canlı satış/);});


test('marketplace demo order status never contacts PayTR or iyzico',async()=>{
 const calls=[];
 globalThis.fetch=async(url)=>{
  const target=String(url);calls.push(target);
  if(target.endsWith('/auth/v1/user'))return Response.json({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',email:'buyer@example.com',email_confirmed_at:'2026-10-21T00:00:00Z'});
  if(target.endsWith('/rest/v1/rpc/gooby_snapshot'))return Response.json({orders:[{id:order.id,paymentStatus:'paid',paymentMethod:'marketplace_demo',test:true}]});
  if(target.endsWith('/rest/v1/rpc/gooby_order_payment'))return Response.json({order:{...order,paymentStatus:'paid',paymentMethod:'marketplace_demo'},payment:{token:'marketplace-demo:test',details:{provider:'marketplace_demo',realFunds:false}}});
  throw new Error('Unexpected network request: '+target);
 };
 const response=await worker.fetch(new Request(env.APP_ORIGIN+'/api/orders/'+order.id+'/payment',{headers:{Authorization:'Bearer valid'}}),env,{});
 assert.equal(response.status,200);
 const result=await response.json();
 assert.equal(result.provider,'marketplace_demo');
 assert.equal(result.demo,true);
 assert.equal(result.realFunds,false);
 assert.equal(result.url,null);
 assert.equal(calls.some(x=>/paytr|iyzipay\.com/.test(x)),false);
});
