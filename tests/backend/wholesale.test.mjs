import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const bundle=process.env.GOOBY_TEST_BUNDLE_DIR;
const {wholesalePrice,wholesaleRuleError,wholesaleTotals}=await import(pathToFileURL(join(bundle,'wholesale.mjs')));
const {wholesaleCheckout,product,commands}=await import(pathToFileURL(join(bundle,'contracts.mjs')));
const worker=(await import(pathToFileURL(join(bundle,'index.mjs')))).default;
const rule={enabled:true,minimum:10,step:1,tiers:[{minQuantity:10,price:20000},{minQuantity:50,price:17000}]};
const p={id:'cheese',name:'Cheese',description:'',category:'peynir',origin:'Aydın',images:['/assets/cheese.jpg'],published:true,featured:false,variants:[{id:'kg',label:'1 kg',price:50000,stock:100,wholesale:rule}]};
const user='11111111-1111-4111-8111-111111111111';
const input={key:'22222222-2222-4222-8222-222222222222',cart:[{productId:'cheese',variantId:'kg',quantity:50}],addressId:'33333333-3333-4333-8333-333333333333',note:'',expectedTotal:850000,consent:true};
test('volume tiers use integer kuruş and apply to all selected units',()=>{
 assert.equal(wholesalePrice(rule,9),null);assert.equal(wholesalePrice(rule,10),20000);assert.equal(wholesalePrice(rule,49),20000);assert.equal(wholesalePrice(rule,50),17000);assert.equal(wholesalePrice(rule,50.5),null);assert.equal(wholesalePrice({...rule,step:5},11),null);assert.equal(wholesalePrice({...rule,enabled:false},50),null);
 assert.deepEqual(wholesaleTotals([p],input.cart,{minimum:100,fee:4900,freeOver:100000}),{subtotal:850000,discount:0,delivery:0,total:850000});
 assert.equal(wholesaleTotals([p],[{...input.cart[0],quantity:10}],{fee:4900,freeOver:300000}).total,204900);
 assert.equal(wholesaleTotals([p],[],{fee:4900,freeOver:300000}).total,0);
});
test('tier schema rejects increasing prices, duplicate thresholds and mismatched minimums',()=>{
 assert.equal(wholesaleRuleError(rule),null);assert.equal(product.safeParse(p).success,true);
 for(const invalid of [{...rule,minimum:9},{...rule,step:3},{...rule,tiers:[]},{...rule,tiers:[{minQuantity:10,price:17000},{minQuantity:50,price:20000}]},{...rule,tiers:[rule.tiers[0],rule.tiers[0]]}]){
  assert.ok(wholesaleRuleError(invalid));assert.equal(product.safeParse({...p,variants:[{...p.variants[0],wholesale:invalid}]}).success,false);
 }
 assert.equal(product.safeParse({...p,variants:[{...p.variants[0],wholesale:{...rule,enabled:false,tiers:[]}}]}).success,true);
});
test('wholesale API accepts only cart quantities; client cannot supply prices, discounts or approval',()=>{
 assert.equal(wholesaleCheckout.safeParse(input).success,true);
 for(const bad of [{...input,price:1},{...input,coupon:'WELCOME'},{...input,channel:'retail'},{...input,userId:user},{...input,consent:false},{...input,cart:[{...input.cart[0],price:1}]}])assert.equal(wholesaleCheckout.safeParse(bad).success,false);
 const profile={companyName:'Cafe',businessType:'cafe',taxNumber:'1234567890',taxOffice:'Efeler',contactName:'Test Buyer',phone:'05310000000',invoiceAddress:'Test address 123'};
 assert.equal(commands['wholesale.apply'].safeParse({profile,revision:0,status:'approved'}).success,false);
 assert.equal(commands['wholesale.apply'].safeParse({profile:{...profile,status:'approved'},revision:0}).success,false);
});
test('wholesale checkout API stays hidden for the local flower shop',async()=>{
 const originalFetch=globalThis.fetch;
 try{
  globalThis.fetch=()=>{throw new Error('retired wholesale endpoint must not reach the database');};
  const env={APP_ORIGIN:'https://gooby.example',SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'public-test',SUPABASE_SERVICE_ROLE_KEY:'service-test'};
  const response=await worker.fetch(new Request('https://gooby.example/api/wholesale/checkout',{method:'POST',headers:{Origin:env.APP_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify(input)}),env,{waitUntil(){}});
  assert.equal(response.status,404);
 }finally{globalThis.fetch=originalFetch;}
});
