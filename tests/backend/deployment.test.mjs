import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkDeploymentConfig} from '../../scripts/deploy-check.mjs';
import {verifyDeployment} from '../../scripts/verify-deployment.mjs';

const origin='https://gooby.example';
const base={SUPABASE_URL:'https://gooby-test.supabase.co',SUPABASE_ANON_KEY:'test-public',SUPABASE_SERVICE_ROLE_KEY:'test-private',APP_ORIGIN:origin,PAYMENT_PROVIDER:'paytr',PAYMENT_MODE:'disabled',SALES_ENABLED:'false'};
const live={...base,PAYMENT_MODE:'live',SALES_ENABLED:'true',PAYTR_MERCHANT_ID:'123456',PAYTR_MERCHANT_KEY:'test-key',PAYTR_MERCHANT_SALT:'test-salt',MERCHANT_NAME:'Test Shop',TERMS_URL:origin+'/terms',PRIVACY_URL:origin+'/privacy'};
test('PayTR launch validation uses PayTR keys, not legacy iyzico credentials',()=>{
 assert.equal(checkDeploymentConfig(live).ok,true);
 const missing=checkDeploymentConfig({...live,PAYTR_MERCHANT_SALT:undefined});
 assert.equal(missing.ok,false);assert.deepEqual(missing.errors,['Missing PAYTR_MERCHANT_SALT']);
 assert.equal(checkDeploymentConfig({...base,PAYMENT_MODE:'sandbox'}).ok,false);
 assert.equal(checkDeploymentConfig(base).ok,true);
});
test('launch validation rejects bad origins, modes and missing merchant configuration without logging values',()=>{
 for(const extra of [{APP_ORIGIN:origin+'/wrong'},{PAYMENT_MODE:'production'},{PAYMENT_PROVIDER:'typo'},{PAYTR_MERCHANT_ID:'wrong'},{SALES_ENABLED:'false'},{TERMS_URL:'http://unsafe.example'},{PRIVACY_URL:''},{MERCHANT_NAME:''}]){
  const result=checkDeploymentConfig({...live,...extra});assert.equal(result.ok,false,JSON.stringify(extra));
  assert.doesNotMatch(JSON.stringify(result),/test-private|test-key|test-salt/);
 }
 assert.equal(checkDeploymentConfig({...base,SUPABASE_URL:'https://qfohfbuwnpjcbhmyosaf.supabase.co'}).ok,false);
});
test('legacy deployment validation still requires iyzico keys when iyzico is selected',()=>{
 assert.equal(checkDeploymentConfig({...live,PAYMENT_PROVIDER:'iyzico'}).ok,false);
 assert.equal(checkDeploymentConfig({...live,PAYMENT_PROVIDER:'iyzico',IYZICO_API_KEY:'test',IYZICO_SECRET_KEY:'test'}).ok,true);
});

function service({config={},delivery=75000,csp="frame-src 'self' https://www.paytr.com; frame-ancestors 'none';",health='ok',htmlAsJson=false}={}){
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push({url,method:options.method});assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(new URL(url).origin,origin);
  const path=new URL(url).pathname;
  if(path==='/api/health')return Response.json({status:health,database:'connected'});
  if(path==='/api/config')return Response.json({configured:true,paymentProvider:'disabled',paymentMode:'disabled',paymentsReady:false,salesEnabled:false,...config});
  if(path==='/api/catalog')return htmlAsJson?new Response('<html>Login</html>',{headers:{'Content-Type':'text/html'}}):Response.json({delivery:{freeOver:delivery},products:[],orders:[],tickets:[],customer:null});
  const body=path.includes('/return')?'Ödeme durumunuzu kontrol edin':path.includes('kullanim')?'Kullanım Koşulları':path.includes('kvkk')?'Aydınlatma Metni':'<div id="root"></div>';
  return new Response(body,{headers:{'Content-Type':'text/html','Content-Security-Policy':csp}});
 };
 return {fetcher,calls};
}
test('published-site checks use only public GETs and do not claim disabled payments are live',async()=>{
 const {fetcher,calls}=service();const result=await verifyDeployment(origin,{fetcher,expectedFreeOver:75000});
 assert.equal(result.ok,true);assert.equal(result.summary.paymentsReady,false);assert.equal(result.summary.mode,'disabled');
 assert.equal(calls.length,9);assert.ok(calls.every(x=>x.method==='GET'));assert.equal(calls.some(x=>/checkout|callback/.test(x.url)),false);
});
test('deployment verification accepts current Sevgi legal notice placeholder titles',async()=>{
 const base=service();
 const fetcher=async(url,options)=>{
  const path=new URL(url).pathname;
  if(path==='/kullanim-kosullari/')return new Response('Satış koşulları güncelleniyor',{headers:{'Content-Type':'text/html'}});
  if(path==='/kvkk-aydinlatma-metni/')return new Response('KVKK aydınlatma metni hazırlanıyor',{headers:{'Content-Type':'text/html'}});
  return base.fetcher(url,options);
 };
 const result=await verifyDeployment(origin,{fetcher});
 assert.equal(result.ok,true);
});
test('activation checks fail until payments, merchant details and live sales are ready',async()=>{
 const unready=await verifyDeployment(origin,{...service(),requireLive:true});assert.equal(unready.ok,false);
 const ready=await verifyDeployment(origin,{...service({config:{paymentProvider:'paytr',paymentMode:'live',paymentsReady:true,salesEnabled:true,merchantName:'Test Shop',termsUrl:origin+'/terms',privacyUrl:origin+'/privacy'}}),requireLive:true});assert.equal(ready.ok,true);
});
test('published-site checks detect the original blocked-return CSP and wrong delivery setting',async()=>{
 const result=await verifyDeployment(origin,{...service({csp:"frame-src https://www.paytr.com; frame-ancestors 'none';",delivery:100000}),expectedFreeOver:75000});
 assert.equal(result.ok,false);assert.ok(result.failures.includes('PayTR frame and same-origin return allowed'));assert.ok(result.failures.includes('Expected delivery threshold'));
});
test('published-site checks reject a failed database and an HTML login page masquerading as an API',async()=>{
 assert.equal((await verifyDeployment(origin,service({health:'degraded'}))).ok,false);
 await assert.rejects(verifyDeployment(origin,service({htmlAsJson:true})),/unexpected content type/);
});
