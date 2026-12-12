import {useEffect,type RefObject} from 'react';
import {paintVhsFrame} from './vhs-frame';

/** Move one tracking overlay between the active portraits in the grid. */
export default function CardVhsOverlay({gridRef}:{gridRef:RefObject<HTMLDivElement|null>}){
 useEffect(()=>{
  const grid=gridRef.current;
  if(!grid)return;
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const overlay=document.createElement('div');
  overlay.className='card-vhs-overlay';
  overlay.setAttribute('aria-hidden','true');
  const surface=document.createElement('canvas');
  const ctx=surface.getContext('2d',{willReadFrequently:true});
  if(!ctx)return;
  const counter=document.createElement('span');
  counter.className='card-vhs-counter';
  overlay.append(surface,counter);
  let hovered:HTMLElement|null=null,focused:HTMLElement|null=null,active:HTMLElement|null=null;
  let raf=0;

  function play(image:HTMLImageElement){
   if(!active||!image.naturalWidth||!image.naturalHeight||!ctx)return;
   const width=surface.width=288;
   const height=surface.height=Math.round(width*active.clientHeight/Math.max(1,active.clientWidth));
   if(!height)return;
   const fit=Math.max(width/image.naturalWidth,height/image.naturalHeight);
   const w=image.naturalWidth*fit,h=image.naturalHeight*fit;
   ctx.drawImage(image,(width-w)/2,(height-h)/2,w,h);
   let original:ImageData|undefined;
   try{original=ctx.getImageData(0,0,width,height);}catch{/* Cross-origin: draw tracking strips without reading the pixels. */}
   const output=ctx.createImageData(width,height);
   const start=performance.now();
   let previous=-1,second=-1;
   const draw=(now:number)=>{
    if(!active?.isConnected||!active.contains(image)){clear();return;}
    const elapsed=Math.max(0,now-start)/1000;
    const frame=Math.floor(elapsed*(reducedMotion.matches?16:25));
    if(frame!==previous){
     previous=frame;
     if(original){
      paintVhsFrame(original,output,elapsed,reducedMotion.matches);
      ctx.putImageData(output,0,0);
     }else{
      ctx.drawImage(image,(width-w)/2,(height-h)/2,w,h);
      const band=Math.floor(height*(1-(elapsed*.35+.26)%1));
      for(let i=0;i<16;i++){
       const y=band+i*2;
       ctx.drawImage(surface,0,y,width,2,Math.sin(i+frame)*15,y,width,2);
      }
     }
     const tick=Math.floor(elapsed);
     if(tick!==second){
      second=tick;
      counter.textContent=String(Math.floor(tick/60)%100).padStart(2,'0')+':'+String(tick%60).padStart(2,'0');
     }
    }
    raf=requestAnimationFrame(draw);
   };
   active.append(overlay);
   draw(start);
  }

  function screenAt(target:EventTarget|null){
   const card=target instanceof Element?target.closest('article'):null;
   return card?.parentElement===grid?card.querySelector<HTMLElement>('[data-vhs-screen]'):null;
  }
  function select(){
   const next=hovered||focused;
   if(next===active)return;
   cancelAnimationFrame(raf);
   overlay.remove();
   active=next;
   const image=next?.querySelector<HTMLImageElement>('img.artist-portrait');
   if(image?.complete)play(image);
  }
  function pointer(event:PointerEvent){
   if(event.pointerType!=='mouse'&&event.pointerType!=='pen')return;
   hovered=screenAt(event.type==='pointerout'?event.relatedTarget:event.target);
   select();
  }
  function cancel(){
   hovered=null;
   select();
  }
  function focus(event:FocusEvent){
   const target=event.type==='focusout'?event.relatedTarget:event.target;
   focused=target instanceof Element&&target.matches(':focus-visible')?screenAt(target):null;
   select();
  }
  function loaded(event:Event){
   if(event.target instanceof HTMLImageElement&&event.target.matches('.artist-portrait')&&active?.contains(event.target)){
    cancelAnimationFrame(raf);
    play(event.target);
   }
  }
  function clear(){
   hovered=null;
   focused=null;
   select();
  }
  function sync(){
   const finePointer=window.matchMedia('(any-hover: hover) and (any-pointer: fine)').matches;
   hovered=finePointer?screenAt(grid?.querySelector(':scope > article:hover')??null):null;
   focused=screenAt(grid?.querySelector(':focus-visible')??null);
   select();
  }
  function visibility(){if(document.hidden)clear();else sync();}
  grid.addEventListener('pointerover',pointer);
  grid.addEventListener('pointerout',pointer);
  grid.addEventListener('pointercancel',cancel);
  grid.addEventListener('focusin',focus);
  grid.addEventListener('focusout',focus);
  grid.addEventListener('load',loaded,true);
  window.addEventListener('blur',clear);
  window.addEventListener('focus',sync);
  document.addEventListener('visibilitychange',visibility);
  sync();
  return()=>{
   cancelAnimationFrame(raf);
   overlay.remove();
   grid.removeEventListener('pointerover',pointer);
   grid.removeEventListener('pointerout',pointer);
   grid.removeEventListener('pointercancel',cancel);
   grid.removeEventListener('focusin',focus);
   grid.removeEventListener('focusout',focus);
   grid.removeEventListener('load',loaded,true);
   window.removeEventListener('blur',clear);
   window.removeEventListener('focus',sync);
   document.removeEventListener('visibilitychange',visibility);
  };
 },[gridRef]);
 return null;
}
