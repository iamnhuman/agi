import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const source=await readFile(new URL('../lib/catalog-pagination.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {getCatalogPage}=await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('catalog pages contain at most 100 records and cover the ordered result exactly once',()=>{
 for(const total of [0,1,99,100,101,200,201,339]){
  const records=Array.from({length:total},(_,i)=>i);
  const pages=getCatalogPage(total,1).pageCount;
  assert.equal(pages,Math.max(1,Math.ceil(total/100)));
  const shown=[];
  for(let number=1;number<=pages;number++){
   const {page,start,end}=getCatalogPage(total,number);
   assert.equal(page,number);
   const slice=records.slice(start,end);
   assert.equal(slice.length,Math.min(100,total-shown.length));
   shown.push(...slice);
  }
  assert.deepEqual(shown,records);
 }
});

test('a shorter result set clamps the current page to the last available records',()=>{
 assert.deepEqual(getCatalogPage(339,4),{page:4,pageCount:4,start:300,end:339,total:339});
 assert.deepEqual(getCatalogPage(101,4),{page:2,pageCount:2,start:100,end:101,total:101});
 assert.deepEqual(getCatalogPage(0,4),{page:1,pageCount:1,start:0,end:0,total:0});
});

test('show all returns the complete result and keeps the numbered pages available',()=>{
 assert.deepEqual(getCatalogPage(341,'all'),{page:'all',pageCount:4,start:0,end:341,total:341});
 assert.deepEqual(getCatalogPage(0,'all'),{page:'all',pageCount:1,start:0,end:0,total:0});
});
