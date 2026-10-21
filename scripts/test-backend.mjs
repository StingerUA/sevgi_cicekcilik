import {build} from 'esbuild';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
const dir=await mkdtemp(join(tmpdir(),'gooby-tests-'));
try{await build({entryPoints:['worker/iyzico.ts','worker/contracts.ts','worker/index.ts','worker/mailer.ts'],bundle:true,platform:'node',format:'esm',outdir:dir,outExtension:{'.js':'.mjs'},logLevel:'silent'});const result=spawnSync(process.execPath,['--experimental-strip-types','--test','tests/commerce.test.mjs','tests/backend/database.test.mjs','tests/backend/payment.test.mjs','tests/backend/storefront.test.mjs'],{stdio:'inherit',env:{...process.env,GOOBY_TEST_BUNDLE_DIR:dir}});process.exitCode=result.status??1;}finally{await rm(dir,{recursive:true,force:true});}
