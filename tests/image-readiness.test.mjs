import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const source=await readFile(new URL('../client/image-readiness.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {observeImageReadiness,observeImagesReadiness}=await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function makeImage(complete=false){
 const image=new EventTarget();
 const decodes=[];
 Object.assign(image,{complete,naturalWidth:complete?1280:0,currentSrc:'logo.webp',decode:()=>new Promise((resolve,reject)=>decodes.push({resolve,reject}))});
 return {image,decodes};
}

test('cached logo keeps its preloader until decoding completes',async()=>{
 const {image,decodes}=makeImage(true),states=[];
 const cleanup=observeImageReadiness(image,state=>states.push(state));
 assert.equal(decodes.length,1);
 assert.deepEqual(states,[]);
 decodes[0].resolve();await flush();
 assert.deepEqual(states,['ready']);cleanup();
});

test('network load reveals the logo only after decoding',async()=>{
 const {image,decodes}=makeImage(),states=[];
 const cleanup=observeImageReadiness(image,state=>states.push(state));
 assert.equal(decodes.length,0);
 image.complete=true;image.naturalWidth=768;image.dispatchEvent(new Event('load'));
 assert.deepEqual(states,[]);
 decodes[0].resolve();await flush();
 assert.deepEqual(states,['ready']);cleanup();
});

test('failed downloads stop the loader, including a cached failure',async()=>{
 for(const cached of [false,true]){
  const {image}=makeImage(cached),states=[];image.naturalWidth=0;
  const cleanup=observeImageReadiness(image,state=>states.push(state));
  if(!cached)image.dispatchEvent(new Event('error'));
  await flush();assert.deepEqual(states,['error']);cleanup();
 }
});

test('a stale decode cannot reveal a replacement srcset image or update an unmounted logo',async()=>{
 const {image,decodes}=makeImage(true),states=[];
 const cleanup=observeImageReadiness(image,state=>states.push(state));
 image.currentSrc='larger-logo.webp';image.complete=false;
 decodes[0].resolve();await flush();assert.deepEqual(states,[]);
 image.complete=true;image.dispatchEvent(new Event('load'));
 cleanup();decodes[1].resolve();await flush();assert.deepEqual(states,[]);
 image.dispatchEvent(new Event('error'));assert.deepEqual(states,[]);
});

test('a decode rejection reports an error instead of revealing an unfinished image',async()=>{
 const {image,decodes}=makeImage(true),states=[];
 const cleanup=observeImageReadiness(image,state=>states.push(state));
 decodes[0].reject(new Error('Decode interrupted'));await flush();
 assert.deepEqual(states,['error']);cleanup();
});

function animationFrames(t){
 let id=0;const callbacks=new Map();
 t.mock.method(globalThis,'requestAnimationFrame',callback=>{callbacks.set(++id,callback);return id;});
 t.mock.method(globalThis,'cancelAnimationFrame',frame=>callbacks.delete(frame));
 return()=>{const current=[...callbacks.values()];callbacks.clear();current.forEach(callback=>callback());};
}
// Node has no animation loop; keep it explicitly controlled for paint gating.
globalThis.requestAnimationFrame??=()=>0;
globalThis.cancelAnimationFrame??=()=>{};

test('the page loader waits for the slowest hero asset and a paint, not just the logo',async t=>{
 const paint=animationFrames(t),states=[];
 const logo=makeImage(true),map=makeImage(true),scene=makeImage();
 const cleanup=observeImagesReadiness([logo.image,map.image,scene.image],state=>states.push(state));
 logo.decodes[0].resolve();map.decodes[0].resolve();await flush();
 paint();paint();assert.deepEqual(states,['loading']);
 scene.image.complete=true;scene.image.naturalWidth=1600;scene.image.dispatchEvent(new Event('load'));
 paint();paint();assert.deepEqual(states,['loading']);
 scene.decodes[0].resolve();await flush();
 paint();assert.deepEqual(states,['loading']);
 paint();assert.deepEqual(states,['loading','ready']);cleanup();
});

test('a hero image failure cannot be hidden by the remaining images finishing',async t=>{
 const paint=animationFrames(t),states=[],logo=makeImage(true),map=makeImage();
 const cleanup=observeImagesReadiness([logo.image,map.image],state=>states.push(state));
 map.image.dispatchEvent(new Event('error'));logo.decodes[0].resolve();await flush();
 paint();paint();assert.ok(states.includes('error'));assert.ok(!states.includes('ready'));cleanup();
});

test('switching pages cancels the pending hero reveal between animation frames',async t=>{
 const paint=animationFrames(t),states=[],logo=makeImage(true);
 const cleanup=observeImagesReadiness([logo.image],state=>states.push(state));
 logo.decodes[0].resolve();await flush();paint();cleanup();paint();
 assert.deepEqual(states,['loading']);
});
