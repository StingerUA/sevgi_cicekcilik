import {pathToFileURL} from 'node:url';

// Public GETs only: no authentication, checkout, callback POST, orders or emails.
export async function verifyDeployment(origin,{fetcher=fetch,expectedFreeOver,requirePayments=false,requireLive=false}={}){
 const base=new URL(origin);
 if(base.protocol!=='https:'||base.origin!==origin||base.username||base.password)throw Error('Provide the exact HTTPS origin without a trailing slash.');
 const checks=[],failures=[];
 const check=(name,ok)=>{checks.push({name,ok:!!ok});if(!ok)failures.push(name);};
 async function read(path,type){
  const res=await fetcher(origin+path,{method:'GET',redirect:'error',headers:{Accept:type==='json'?'application/json':'text/html'},signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error(`${path}: HTTP ${res.status}`);
  if(!(res.headers.get('content-type')||'').includes(type==='json'?'application/json':'text/html'))throw Error(`${path}: unexpected content type`);
  return {data:type==='json'?await res.json():await res.text(),headers:res.headers};
 }
 const [health,config,catalog]=await Promise.all(['/api/health','/api/config','/api/catalog'].map(p=>read(p,'json')));
 check('Database health',health.data.status==='ok'&&health.data.database==='connected');
 check('Application configured',config.data.configured===true);
 if(requirePayments||requireLive)check('Card payment provider is configured',!!config.data.paymentProvider&&config.data.paymentProvider!=='disabled');
 else check('Demo payments remain disabled',config.data.paymentProvider==='disabled'&&config.data.paymentMode==='disabled'&&config.data.paymentsReady===false&&config.data.salesEnabled===false);
 check('Payment mode recognised',['disabled','sandbox','live'].includes(config.data.paymentMode));
 check('Public configuration excludes server credentials',!Object.keys(config.data).some(k=>/service.?role|merchant.?key|merchant.?salt|secret/i.test(k)));
 check('Customer and payment data excluded from public catalog',!catalog.data.user&&!catalog.data.customer&&!(catalog.data.orders?.length)&&!(catalog.data.tickets?.length));
 const freeOver=catalog.data.delivery?.freeOver;
 check('Delivery threshold available',Number.isSafeInteger(freeOver)&&freeOver>0);
 if(expectedFreeOver!==undefined)check('Expected delivery threshold',freeOver===expectedFreeOver);
 if(requirePayments||requireLive)check('Card payments configured',config.data.paymentsReady===true);
 if(requireLive){
  check('Live mode enabled',config.data.paymentMode==='live'&&config.data.salesEnabled===true);
  check('Merchant details configured',!!config.data.merchantName&&!!config.data.termsUrl&&!!config.data.privacyUrl);
 }
 for(const [path,markers] of [['/',['id="root"']],['/toptan',['id="root"']],['/odeme',['id="root"']],['/kullanim-kosullari/',['Kullanım Koşulları','Satış koşulları güncelleniyor']],['/kvkk-aydinlatma-metni/',['Aydınlatma Metni','KVKK aydınlatma metni hazırlanıyor']]]){
  const page=await read(path,'html');
  const expected=markers.some(marker=>page.data.toLocaleLowerCase('tr').includes(marker.toLocaleLowerCase('tr')));
  check(`Page ${path}`,expected);
  if(path==='/odeme'){
   const policies=(page.headers.get('content-security-policy')||'').split(',');
   check('PayTR frame and same-origin return allowed',policies.every(policy=>{const src=policy.match(/(?:^|;)\s*frame-src\s+([^;]+)/)?.[1]?.split(/\s+/)||[];return src.includes("'self'")&&src.includes('https://www.paytr.com');}));
   check('Payment app cannot be embedded',policies.every(p=>/frame-ancestors\s+'none'(?:;|$)/.test(p)));
  }
 }
 const returned=await read('/api/payments/paytr/return?order=00000000-0000-4000-8000-000000000000','html');
 check('Browser return does not claim payment success',returned.data.includes('Ödeme durumunuzu kontrol edin')&&!/Ödendi|Ödeme başarılı/.test(returned.data));
 return {ok:failures.length===0,checks,failures,summary:{provider:config.data.paymentProvider,mode:config.data.paymentMode,paymentsReady:config.data.paymentsReady===true,salesEnabled:config.data.salesEnabled===true,freeOver}};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [origin,...flags]=process.argv.slice(2);
 try{
  if(!origin)throw Error('Usage: pnpm verify:deployment https://YOUR_SEVGI_ORIGIN [--free-over=75000] [--require-payments|--require-live]');
  if(flags.some(f=>!['--require-payments','--require-live'].includes(f)&&!/^--free-over=\d+$/.test(f)))throw Error('Unknown verification option.');
  const amount=flags.find(f=>f.startsWith('--free-over='));
  const result=await verifyDeployment(origin,{expectedFreeOver:amount?Number(amount.split('=')[1]):undefined,requirePayments:flags.includes('--require-payments'),requireLive:flags.includes('--require-live')});
  for(const c of result.checks)console.log(`${c.ok?'PASS':'FAIL'} ${c.name}`);
  console.log(JSON.stringify(result.summary));
  console.log('Read-only checks complete. Merchant checkout acceptance is a separate test.');
  if(!result.ok)process.exitCode=1;
 }catch(e){console.error('Verification failed: '+e.message);process.exitCode=1;}
}
