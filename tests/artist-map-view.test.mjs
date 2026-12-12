import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const source=await readFile(new URL('../app/artist-map-view.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {boundMapView,mapViewport,mapHome,zoomMap}=await import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));
const box={width:4000,height:3000};
const map={...box,regions:[
 {left:0,right:2000,bottom:1800},
 {left:0,right:1500,bottom:3000},
 {left:2000,right:3000,bottom:1200},
 {left:3000,right:4000,bottom:1400},
]};

test('large drags at 131% stop at the top and the sides of the map',()=>{
 const zoom=1.31;
 const left=boundMapView(map,box,{x:-1e6,y:-1e6,zoom});
 const right=boundMapView(map,box,{x:1e6,y:1e6,zoom});
 assert.equal(left.x,box.width/(2*zoom));
 assert.equal(left.y,box.height/(2*zoom));
 assert.equal(right.x,box.width-box.width/(2*zoom));
 assert.ok(right.y<=box.height-box.height/(2*zoom));
 for(const zoom of [.5,.8,1]){
  assert.deepEqual(boundMapView(map,box,{x:1e6,y:-1e6,zoom}),{...mapHome(map),zoom});
 }
});

test('the lower edge follows unequal columns continuously and all group corners remain reachable',()=>{
 const zoom=3,w=box.width/(2*zoom),h=box.height/(2*zoom);
 const bottom=x=>boundMapView(map,box,{x,y:1e6,zoom}).y+h;
 assert.equal(bottom(900),3000);
 assert.equal(bottom(3300),1400);
 for(let x=700;x<3300;x++)assert.ok(Math.abs(bottom(x+1)-bottom(x))<4);
 for(const region of map.regions){
  for(const x of [region.left,region.right]){
   const view=boundMapView(map,box,{x,y:region.bottom,zoom});
   assert.ok(Math.abs(view.x-x)<=w+1e-6);
   assert.ok(Math.abs(view.y-region.bottom)<=h+1e-6);
  }
 }
});

test('wheel zoom keeps the point under the cursor until a bound is reached; zooming out recentres',()=>{
 const home=mapHome(map);
 const view=zoomMap(map,box,home,2,-500,-250);
 assert.equal(view.x-500/view.zoom,home.x-500);
 assert.equal(view.y-250/view.zoom,home.y-250);
 assert.deepEqual(zoomMap(map,box,view,1),home);
 assert.equal(zoomMap(map,box,view,12).zoom,3);
 assert.equal(zoomMap(map,box,view,.01).zoom,.5);
});

test('a tall viewport and a smaller filtered map constrain each axis independently',()=>{
 const tall=mapViewport(box,{width:400,height:600});
 assert.deepEqual(tall,{width:4000,height:6000,scale:.1});
 const old={x:0,y:2000,zoom:2};
 assert.deepEqual(boundMapView(map,tall,old),{x:1000,y:1500,zoom:2});
 const single={width:400,height:450,regions:[{left:0,right:400,bottom:450}]};
 assert.deepEqual(boundMapView(single,{width:760,height:760},old),{x:190,y:260,zoom:2});
});
