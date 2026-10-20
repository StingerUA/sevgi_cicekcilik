// Inspect only readiness; never print environment values or credentials.
const required=['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','APP_ORIGIN'];
const missing=required.filter(k=>!process.env[k]);
if(missing.length){console.error('Missing settings: '+missing.join(', '));process.exit(1);}
if(process.env.SUPABASE_URL.includes('qfohfbuwnpjcbhmyosaf')){console.error('City Guide project is not a Gooby deployment target.');process.exit(1);}
for(const key of ['SUPABASE_URL','APP_ORIGIN'])if(new URL(process.env[key]).protocol!=='https:')throw new Error(key+' requires HTTPS');
if(process.env.PAYMENT_MODE==='live'){
 const liveMissing=['IYZICO_API_KEY','IYZICO_SECRET_KEY','TERMS_URL','PRIVACY_URL','MERCHANT_NAME'].filter(k=>!process.env[k]);
 if(liveMissing.length||process.env.SALES_ENABLED!=='true')throw new Error('Live checkout is not fully configured.');
}
console.log('Required configuration present. Merchant sandbox acceptance still required.');
