import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
export default defineConfig({root:'standalone',publicDir:'../public',plugins:[{name:'standalone-headers',generateBundle(){this.emitFile({type:'asset',fileName:'_headers',source:readFileSync(new URL('./standalone/_headers',import.meta.url),'utf8')});}}],resolve:{alias:{'next/link':fileURLToPath(new URL('./standalone/link.tsx',import.meta.url))}},esbuild:{jsx:'automatic'},build:{outDir:'../dist-standalone',emptyOutDir:true}});
