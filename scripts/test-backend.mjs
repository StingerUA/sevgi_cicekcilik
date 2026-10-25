import {build} from 'esbuild';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
const dir=await mkdtemp(join(tmpdir(),'gooby-tests-'));
try{await build({entryPoints:{iyzico:'worker/iyzico.ts',paytr:'worker/paytr.ts',contracts:'worker/contracts.ts',index:'worker/index.ts',mailer:'worker/mailer.ts',wholesale:'lib/wholesale.ts'},bundle:true,platform:'node',format:'esm',outdir:dir,outExtension:{'.js':'.mjs'},logLevel:'silent'});const result=spawnSync(process.execPath,['--experimental-strip-types','--test','tests/commerce.test.mjs','tests/backend/database.test.mjs','tests/backend/payment.test.mjs','tests/backend/paytr.test.mjs','tests/backend/deployment.test.mjs','tests/backend/storefront.test.mjs','tests/backend/wholesale.test.mjs'],{stdio:'inherit',env:{...process.env,GOOBY_TEST_BUNDLE_DIR:dir}});process.exitCode=result.status??1;}finally{await rm(dir,{recursive:true,force:true});}
