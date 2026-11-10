'use client';

import {useEffect,useRef,type RefObject} from 'react';
import {materialHash} from '@/app/card-material';
import {createWebGLProgram} from '@/lib/webgl-program';

const vertexSource=`#version 300 es
precision highp float;
out vec2 vUv;
const vec2 corners[3]=vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.));
void main(){
 vec2 position=corners[gl_VertexID];
 vUv=position*.5+.5;
 gl_Position=vec4(position,0.,1.);
}`;

const fragmentSource=`#version 300 es
precision highp float;
in vec2 vUv;
uniform float uTime;
uniform float uAmount;
uniform float uReach;
uniform bool uSinglePlume;
uniform vec4 uCardPlume; // Noise seed, drift, taper and density.
out vec4 outColor;

float hash(vec2 point){
 vec3 p=fract(point.xyx*.1031);
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float noise(vec2 point){
 vec2 cell=floor(point);
 vec2 f=fract(point);
 vec2 blend=f*f*(3.-2.*f);
 return mix(
  mix(hash(cell),hash(cell+vec2(1.,0.)),blend.x),
  mix(hash(cell+vec2(0.,1.)),hash(cell+vec2(1.,1.)),blend.x),
  blend.y
 );
}
float cloud(vec2 point){
 float sum=0.;
 float weight=.53;
 for(int octave=0;octave<4;octave++){
  sum+=weight*noise(point);
  point=mat2(.8,.6,-.6,.8)*point*2.03+7.1;
  weight*=.5;
 }
 return sum;
}

vec4 cardSmoke(vec2 uv){
 float x=(uv.x-.5)/.56;
 float y=uv.y;
 if(y>uReach+.15)return vec4(0.);
 vec2 origin=uCardPlume.x*vec2(59.,103.);
 float time=uTime*1.6;
 float curl=noise(vec2(x*4.5,y*4.6-time)+origin)-.5;
 float air=x-uCardPlume.y*y*y-curl*(.04+.26*y);
 float width=.82-uCardPlume.z*smoothstep(.25,1.,y);
 float edgeFade=smoothstep(0.,.075,min(uv.x,1.-uv.x));
 float coverage=(1.-smoothstep(width-.12,width+.12,abs(air)))*edgeFade;
 float detail=mix(5.5,8.5,uCardPlume.x);
 float fog=smoothstep(.22,.71,cloud(vec2(air*detail,y*6.2-time)+origin));
 float envelope=smoothstep(0.,.17,y)*(1.-smoothstep(.54,1.,y));
 float frontHeight=uReach+(noise(vec2(x*3.5,time*.52)+origin)-.5)*.18;
 float front=1.-smoothstep(frontHeight-.15,frontHeight+.05,y);
 float alpha=uAmount*front*envelope*coverage*mix(.33,1.,fog)*uCardPlume.w;
 vec3 smoke=mix(vec3(.51,.46,.44),vec3(.84,.81,.76),fog);
 return vec4(smoke,alpha);
}

// Two circulation cells move up the center, across the ceiling and down the sides.
vec2 screenFlow(vec2 p){
 vec2 angle=p*vec2(6.283185,3.141593);
 return vec2(.5*sin(angle.x)*cos(angle.y),-cos(angle.x)*sin(angle.y));
}
vec2 traceSmoke(vec2 p,float age){
 vec2 midpoint=p-screenFlow(p)*age*.5;
 vec2 samplePoint=p-screenFlow(midpoint)*age;
 return 1.-abs(mod(samplePoint,2.)-1.);
}
vec4 radarSmoke(vec2 uv){
 // Use the same elliptical corners as the CRT so the current follows its rim.
 vec2 radius=uv.y<.5 ? vec2(.19,.21) : vec2(.25,.20);
 float corner=max(0.,1.-min(uv.y,1.-uv.y)/radius.y);
 float wall=radius.x*(1.-sqrt(max(0.,1.-corner*corner)));
 if(uv.x<wall||uv.x>1.-wall)return vec4(0.);
 vec2 p=vec2((uv.x-wall)/(1.-2.*wall),uv.y);
 float phase=fract(uTime*.72);
 float other=fract(phase+.5);
 vec2 scale=vec2(6.4,4.8);
 vec2 evolution=uTime*vec2(.12,-.22);
 float first=cloud(traceSmoke(p,phase*.39)*scale+evolution);
 float second=cloud(traceSmoke(p,other*.39)*scale+evolution);
 float fog=smoothstep(.21,.75,mix(first,second,abs(1.-2.*phase)));
 float frontHeight=uReach+(noise(vec2(p.x*6.,uTime*.84))-.5)*.17;
 float spread=smoothstep(.48,1.06,uReach);
 float front=mix(1.-smoothstep(frontHeight-.18,frontHeight+.05,p.y),1.,smoothstep(.86,1.08,uReach));
 float inlet=1.-smoothstep(.055,.23,min(abs(uv.x-.2416),abs(uv.x-.7584)));
 float rim=max(smoothstep(.72,1.,p.y),1.-smoothstep(.02,.18,min(p.x,1.-p.x)));
 float density=mix(inlet,1.,spread)*mix(.26,.74,fog)+spread*rim*mix(.10,.29,fog);
 float alpha=uAmount*front*smoothstep(0.,.025,p.y)*min(.85,density);
 vec3 smoke=mix(vec3(.46,.37,.34),vec3(.81,.72,.65),fog);
 return vec4(smoke,alpha);
}

void main(){
 outColor=uSinglePlume ? cardSmoke(vUv) : radarSmoke(vUv);
}`;

function createSmokeRenderer(canvas:HTMLCanvasElement,singlePlume:boolean){
 const gl=canvas.getContext('webgl2',{
  alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:false,powerPreference:'low-power',
 });
 if(!gl)return null;
 const program=createWebGLProgram(gl,vertexSource,fragmentSource);
 gl.useProgram(program);
 gl.uniform1i(gl.getUniformLocation(program,'uSinglePlume'),singlePlume?1:0);
 gl.viewport(0,0,canvas.width,canvas.height);
 gl.clearColor(0,0,0,0);
 const time=gl.getUniformLocation(program,'uTime');
 const amount=gl.getUniformLocation(program,'uAmount');
 const reach=gl.getUniformLocation(program,'uReach');
 const cardPlume=gl.getUniformLocation(program,'uCardPlume');
 return {
  setCardPlume(seed:number,drift:number,taper:number,density:number){
   gl.uniform4f(cardPlume,seed,drift,taper,density);
  },
  draw(seconds:number,density:number,height:number){
   gl.uniform1f(time,seconds);
   gl.uniform1f(amount,density);
   gl.uniform1f(reach,height);
   gl.drawArrays(gl.TRIANGLES,0,3);
  },
  clear(){gl.clear(gl.COLOR_BUFFER_BIT);},
  dispose(){gl.deleteProgram(program);},
 };
}

export default function HoverSmoke({triggerRef,cards=false}:{triggerRef:RefObject<HTMLElement|null>;cards?:boolean}){
 const layerRef=useRef<HTMLDivElement>(null);
 const canvasRef=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const trigger=triggerRef.current,layer=layerRef.current,canvas=canvasRef.current;
  if(!trigger||!layer||!canvas)return;
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const riseSpeed=cards?4.3:3.8;
  const fadeInSpeed=cards?16:15;
  let renderer:ReturnType<typeof createSmokeRenderer>|undefined;
  let target:HTMLElement|null=null;
  let hovering=false,frame=0,previous=0,seconds=0,amount=0,reach=0;

  const targetAt=(node:EventTarget|null)=>{
   if(!(node instanceof Element)||!trigger.contains(node))return null;
   if(!cards)return trigger;
   const card=node.closest<HTMLElement>('.artist-card');
   return card?.parentElement===trigger?card:null;
  };
  const position=(card:HTMLElement)=>{
   const area=trigger.getBoundingClientRect(),bounds=card.getBoundingClientRect();
   const left=bounds.left-area.left-trigger.clientLeft;
   const top=bounds.top-area.top-trigger.clientTop;
   layer.style.transform=`translate(${left.toFixed(1)}px,${top.toFixed(1)}px)`;
   layer.style.width=`${bounds.width.toFixed(1)}px`;
  };
  const setTarget=(next:HTMLElement|null)=>{
   if(cards){
    target?.removeAttribute('data-smoke-source');
    next?.setAttribute('data-smoke-source','');
   }
   target=next;
  };
  const clear=()=>{
   window.cancelAnimationFrame(frame);
   frame=0;previous=0;amount=0;reach=0;
   renderer?.clear();
  };
  const leave=()=>{hovering=false;delete layer.dataset.active;};
  const reset=()=>{leave();clear();setTarget(null);};
  const tick=(now:number)=>{
   frame=0;
   if(!target||!trigger.contains(target)){reset();return;}
   const delta=previous?Math.min((now-previous)/1000,.05):1/60;
   previous=now;
   amount+=((hovering?1:0)-amount)*(1-Math.exp(-delta*(hovering?fadeInSpeed:5)));
   if(!hovering&&amount<.006){reset();return;}
   if(cards)position(target);
   const pace=reducedMotion.matches ? .6 : 1;
   seconds+=delta*pace;
   reach=Math.min(1.1,reach+delta*pace*riseSpeed);
   renderer?.draw(seconds,amount,reach);
   frame=window.requestAnimationFrame(tick);
  };
  const start=(next:HTMLElement)=>{
   if(target!==next){clear();setTarget(next);}
   hovering=true;
   layer.dataset.active='true';
   amount=Math.max(amount,cards ? .56 : .44);
   reach=Math.max(reach,cards ? .54 : .42);
   if(renderer===undefined){
    try{renderer=createSmokeRenderer(canvas,cards);}catch{renderer=null;}
    if(renderer)layer.dataset.shader='ready';
   }
   if(cards){
    const seed=materialHash(next.dataset.smokeId??'');
    const drift=((seed&255)/255-.5)*.84;
    const taper=.13+((seed>>>8)&255)/255*.26;
    const density=.66+((seed>>>16)&255)/255*.31;
    renderer?.setCardPlume(seed/0x100000000,drift,taper,density);
    layer.style.setProperty('--smoke-drift',String(drift));
    layer.style.setProperty('--smoke-density',String(density));
    layer.style.setProperty('--smoke-width',`${104-taper*36}%`);
    position(next);
   }
   if((renderer||cards)&&!frame){
    renderer?.draw(seconds,amount,reach);
    frame=window.requestAnimationFrame(tick);
   }
  };
  const over=(event:PointerEvent)=>{
   if(event.pointerType!=='mouse'&&event.pointerType!=='pen')return;
   const next=targetAt(event.target);
   if(next&&(next!==target||!hovering))start(next);
  };
  const out=(event:PointerEvent)=>{
   if(hovering&&targetAt(event.relatedTarget)!==target)leave();
  };
  const visibility=()=>{if(document.hidden)reset();};
  const lost=(event:Event)=>{
   event.preventDefault();
   renderer=null;
   delete layer.dataset.shader;
   if(!hovering){reset();return;}
   clear();
   if(cards)frame=window.requestAnimationFrame(tick);
  };
  const restored=()=>{
   renderer=undefined;
   if(hovering&&target)start(target);
  };

  trigger.addEventListener('pointerover',over);
  trigger.addEventListener('pointerout',out);
  trigger.addEventListener('pointercancel',leave);
  canvas.addEventListener('webglcontextlost',lost);
  canvas.addEventListener('webglcontextrestored',restored);
  window.addEventListener('blur',reset);
  document.addEventListener('visibilitychange',visibility);
  if(window.matchMedia('(any-hover: hover) and (any-pointer: fine)').matches){
   const initial=cards?trigger.querySelector<HTMLElement>(':scope > .artist-card:hover'):trigger.matches(':hover')?trigger:null;
   if(initial)start(initial);
  }
  return()=>{
   reset();
   renderer?.dispose();
   delete layer.dataset.shader;
   trigger.removeEventListener('pointerover',over);
   trigger.removeEventListener('pointerout',out);
   trigger.removeEventListener('pointercancel',leave);
   canvas.removeEventListener('webglcontextlost',lost);
   canvas.removeEventListener('webglcontextrestored',restored);
   window.removeEventListener('blur',reset);
   document.removeEventListener('visibilitychange',visibility);
  };
 },[triggerRef,cards]);

 return <div ref={layerRef} className={cards?'hover-smoke hover-smoke--card':'hover-smoke hover-smoke--radar'} aria-hidden="true">
  <canvas ref={canvasRef} className="hover-smoke-canvas" width={cards?320:512} height={cards?144:288}/>
  {cards?<div className="hover-smoke-fallback hover-smoke-fallback--single"><i/></div>:<div className="hover-smoke-fallback hover-smoke-fallback--radar"><i/><i/></div>}
 </div>;
}
