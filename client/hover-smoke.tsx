'use client';

import {useEffect,useRef,type RefObject} from 'react';

export default function HoverSmoke({triggerRef}:{triggerRef:RefObject<HTMLElement|null>}){
 const layerRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const trigger=triggerRef.current,layer=layerRef.current;
  if(!trigger||!layer)return;
  const hide=()=>{delete layer.dataset.active;};
  const enter=(event:PointerEvent)=>{
   if(event.pointerType==='mouse'||event.pointerType==='pen')layer.dataset.active='true';
  };
  const visibility=()=>{if(document.hidden)hide();};
  trigger.addEventListener('pointerenter',enter);
  trigger.addEventListener('pointerleave',hide);
  trigger.addEventListener('pointercancel',hide);
  window.addEventListener('blur',hide);
  document.addEventListener('visibilitychange',visibility);
  if(window.matchMedia('(any-hover: hover) and (any-pointer: fine)').matches&&trigger.matches(':hover')){
   layer.dataset.active='true';
  }
  return()=>{
   hide();
   trigger.removeEventListener('pointerenter',enter);
   trigger.removeEventListener('pointerleave',hide);
   trigger.removeEventListener('pointercancel',hide);
   window.removeEventListener('blur',hide);
   document.removeEventListener('visibilitychange',visibility);
  };
 },[triggerRef]);

 return <div ref={layerRef} className="hover-smoke hover-smoke--radar" aria-hidden="true">
  <i/><i/><i/>
 </div>;
}
