export type ImageReadiness='loading'|'ready'|'error';

// A cached image can finish before React attaches a load handler. Decode it
// before revealing it, and ignore an old source/unmounted component finishing.
export function observeImageReadiness(image:HTMLImageElement,update:(state:ImageReadiness)=>void){
 let active=true,revision=0;
 const failed=()=>{revision++;if(active)update('error');};
 const loaded=async()=>{
  const request=++revision;
  const source=image.currentSrc;
  if(!image.naturalWidth){failed();return;}
  try{await image.decode();}catch{
   if(active&&request===revision&&image.currentSrc===source)failed();
   return;
  }
  if(active&&request===revision&&image.currentSrc===source&&image.complete)update(image.naturalWidth>0?'ready':'error');
 };
 image.addEventListener('load',loaded);
 image.addEventListener('error',failed);
 if(image.complete)void loaded();
 return()=>{active=false;revision++;image.removeEventListener('load',loaded);image.removeEventListener('error',failed);};
}

// Keep the page loader until every displayed hero asset has decoded and the
// browser has had a paint opportunity. No timeout may reveal an unfinished hero.
export function observeImagesReadiness(images:HTMLImageElement[],update:(state:ImageReadiness)=>void){
 const states:ImageReadiness[]=images.map(()=> 'loading');
 let active=true,frame=0;
 const cancel=()=>{cancelAnimationFrame(frame);frame=0;};
 const check=()=>{
  cancel();
  if(states.includes('error')){update('error');return;}
  if(states.some(state=>state!=='ready'))return;
  frame=requestAnimationFrame(()=>{
   frame=requestAnimationFrame(()=>{frame=0;if(active)update('ready');});
  });
 };
 update('loading');
 const cleanups=images.map((image,index)=>observeImageReadiness(image,state=>{
  states[index]=state;check();
 }));
 if(!images.length)check();
 return()=>{active=false;cancel();cleanups.forEach(cleanup=>cleanup());};
}
