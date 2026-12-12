import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const source=await readFile(new URL('../app/card-material.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {dossierModelsFor,dossierModels,dossierFramesFor}=await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const catalog=JSON.parse(await readFile(new URL('../data/catalog.json',import.meta.url),'utf8'));
const ids=catalog.artists.map(artist=>artist.id);

test('visible records use all fifteen instruments without repeating the seven preceding neighbours',()=>{
 assert.equal(dossierModels.length,15);
 for(const order of [ids,[...ids].reverse(),ids.filter((_,i)=>i%3===0)]){
  const models=dossierModelsFor(order);
  assert.equal(models.size,order.length);
  order.forEach((id,index)=>{
   assert.ok(dossierModels.includes(models.get(id)));
   for(const neighbour of order.slice(Math.max(0,index-7),index))assert.notEqual(models.get(id),models.get(neighbour));
  });
  assert.equal(new Set(models.values()).size,dossierModels.length);
 }
});

test('instrument selection is repeatable and supports an empty or single-record feed',()=>{
 assert.deepEqual([...dossierModelsFor(ids)],[...dossierModelsFor(ids)]);
 assert.equal(dossierModelsFor([]).size,0);
 assert.equal(dossierModelsFor(['record']).size,1);
});

test('the catalogue uses all 36 dossier frames without repeating the eight preceding neighbours',()=>{
 const expected=['pipes','cage','conduit','alloy','heatsink','latches',
  'rackmount','relay','shockmount','copper-loop','bayonet','punchplate','strut','gearcase','oxide','busbar',
  'ceramic','transformer','service-hatch','truss','cast-aluminum',
  'sight-glass','mesh-guard','rescue-case','braided','relay-cabinet',
  'forged','pipe-bridge','locking-bar','enamel-rib','cast-grille',
  'toggle-bank','angle-cage','venturi','spring-saddle','chain-drive'];
 const assignments=dossierFramesFor(ids);
 assert.deepEqual(new Set(assignments.values()),new Set(expected));
 ids.forEach((id,index)=>{
  for(const neighbour of ids.slice(Math.max(0,index-8),index))assert.notEqual(assignments.get(id),assignments.get(neighbour));
 });
 assert.deepEqual(dossierFramesFor(ids),assignments);
 assert.deepEqual([...dossierFramesFor([...ids,'appended-record'])].slice(0,ids.length),[...assignments]);
});
