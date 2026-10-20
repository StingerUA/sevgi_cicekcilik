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
