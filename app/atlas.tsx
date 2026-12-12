'use client';
import {useCallback,useState,useEffect,useLayoutEffect,useMemo,useRef,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {catalogUrl,adminUrl,showLocalAdmin} from '@/client/config';
import ArtistMap from './artist-map';
import ArtistCanvasDeck from './artist-canvas-deck';
import CatalogRatingToggle from './catalog-rating-toggle';
import {cardMaterial,dossierFramesFor,dossierModelsFor} from './card-material';
import {connectCardNameScroll} from './card-name-scroll';
import {DossierCasework} from './archive-hardware';
import DossierInstruments from './dossier-instruments';
import {defaultSections,type Artist,type Section} from '@/lib/types';
import {matchesArtistSearch} from '@/lib/artist-search';
import {getCatalogPage,type CatalogPageSelection} from '@/lib/catalog-pagination';
import {ArrowUp, ArrowUpRight, Grid2X2, PanelTop, List, Network, Layers3, Pencil, Radio, UsersRound, Shuffle, ListOrdered, Type, Menu, X} from 'lucide-react';
import SignalRain from './signal-rain';
import {paintSignalScanlines,signalHash,signalRasterScale} from './signal-screen';
import {createPixelBubbleRenderer,PIXEL_BUBBLE_DURATION} from './pixel-bubble';
import {resolveClientIp,type ClientIpStatus} from './client-signal';
import CommandDeck from '@/client/command-deck';
import type {ImageReadiness} from '@/client/image-readiness';
import CardVhsOverlay from '@/client/card-vhs-overlay';
import {CabinetShell,CatalogMarquee} from '@/client/cabinet-casework';
import ArchiveSearch from '@/client/archive-search';

const catalogViews=[
 [Grid2X2,'grid','Карточки-досье'],
 [PanelTop,'compact','Компактные карточки'],
 [Type,'names','Имена'],
 [List,'list','Реестр'],
 [Layers3,'deck','Трёхмерная колода'],
 [Network,'map','Тактическая карта'],
] as const;
type CatalogView=(typeof catalogViews)[number][1];
const catalogSizes=['sm','md','lg'] as const;
type CatalogSize=(typeof catalogSizes)[number];
const defaultCatalogSize:CatalogSize='md';
const defaultListSize:CatalogSize='lg';
const defaultCatalogFilters={section:'all',kind:'all',rating:'all',q:'',sortMode:'posting' as 'posting'|'random',shuffleSeed:0};

const cuneiformGlyphs=[
  ...Array.from({length:96},(_,index)=>String.fromCodePoint(0x12000+index)),
  ...Array.from({length:24},(_,index)=>String.fromCodePoint(0x12400+index)),
];
const toyotaPixelRuns=(()=>{
 const ellipses=[
  {cx:30,cy:20,rx:28,ry:16,thickness:2.2},
  {cx:30,cy:15,rx:15,ry:6.5,thickness:2.1},
  {cx:30,cy:19,rx:7.5,ry:15,thickness:2.1},
 ];
 const pixels:{x:number;y:number;width:number}[]=[];
 const occupied=(x:number,y:number)=>ellipses.some(({cx,cy,rx,ry,thickness})=>{
  const dx=x+.5-cx,dy=y+.5-cy;
  return (dx/rx)**2+(dy/ry)**2<=1
   &&(dx/(rx-thickness))**2+(dy/(ry-thickness))**2>=1;
 });
 for(let y=0;y<40;y++)for(let x=0;x<60;){
  if(!occupied(x,y)){x++;continue;}
  const start=x;
  while(x<60&&occupied(x,y))x++;
  pixels.push({x:start,y,width:x-start});
 }
 return pixels;
})();
const toyotaWordRuns=(()=>{
 const glyphs:Record<string,string[]>={
  T:['1111111','1111111','0011100','0011100','0011100','0011100','0011100'],
  O:['0111110','1100011','1100011','1100011','1100011','1100011','0111110'],
  Y:['1100011','1100011','0110110','0011100','0011100','0011100','0011100'],
  A:['0011100','0110110','1100011','1100011','1111111','1100011','1100011'],
 };
 return Array.from('TOYOTA').flatMap((letter,index)=>glyphs[letter].flatMap((row,y)=>
  Array.from(row, (pixel,x)=>pixel==='1'?{x:4+index*9+x,y}:null).filter((pixel):pixel is {x:number;y:number}=>pixel!==null)
 ));
})();
type SignalConsoleState={lines:string[];line:number;chars:number;pause:number};
function signalValue(value:unknown):string{
 let rendered:string;
 if(typeof value==='string')rendered=value;
 else if(value===null||typeof value==='number'||typeof value==='boolean')rendered=String(value);
 else if(value===undefined)rendered='unavailable';
 else {try{rendered=JSON.stringify(value)??String(value);}catch{rendered=String(value);}}
 return rendered.replace(/\s+/g,' ').slice(0,72);
}
async function collectClientSignalLines(publish:(lines:string[])=>void):Promise<void>{
 const device=navigator as Navigator&{
  deviceMemory?:number;
  connection?:{effectiveType?:string;downlink?:number;rtt?:number;saveData?:boolean};
 };
 const facts:[string,unknown][]=[
  ['USER_AGENT',navigator.userAgent],
  ['PLATFORM',navigator.platform],
  ['VENDOR',navigator.vendor],
  ['LANGUAGES',navigator.languages],
  ['TIME_ZONE',Intl.DateTimeFormat().resolvedOptions().timeZone],
  ['SCREEN',`${screen.width}x${screen.height} @${window.devicePixelRatio}x`],
  ['VIEWPORT',`${window.innerWidth}x${window.innerHeight}`],
  ['COLOR_DEPTH',screen.colorDepth],
  ['CPU_THREADS',navigator.hardwareConcurrency],
  ['DEVICE_MEMORY_GB',device.deviceMemory],
  ['TOUCH_POINTS',navigator.maxTouchPoints],
  ['COOKIES',navigator.cookieEnabled],
  ['ONLINE',navigator.onLine],
  ['NETWORK',device.connection?.effectiveType],
  ['DOWNLINK_MBPS',device.connection?.downlink],
  ['ROUND_TRIP_MS',device.connection?.rtt],
  ['DATA_SAVER',device.connection?.saveData],
 ];
 const lines=['> LIVE CLIENT DATA // LOCAL SESSION'];
 for(const [key,value] of facts)if(value!==undefined&&value!==null&&value!=='')lines.push(`> ${key}=${signalValue(value)}`);
 publish([...lines]);
 try{
  const {default:FingerprintJS}=await import('@fingerprintjs/fingerprintjs');
  // The npm build enables installation telemetry by default; keep this inspection local.
  const agent=await FingerprintJS.load({monitoring:false});
  const result=await agent.get();
  lines.push(`> FINGERPRINT=${result.visitorId}`);
  for(const [key,component] of Object.entries(result.components)){
   lines.push(`> FP.${key.toUpperCase()}=${'value' in component?signalValue(component.value):'unavailable'}`);
  }
 }catch{
  lines.push('> FINGERPRINT=unavailable');
 }
 publish(lines);
}
// Terminal halftone derived from a public-domain skull silhouette:
// https://commons.wikimedia.org/wiki/File:Black_Skull_icon.svg
const signalSkull=Array.from({length:25},(_,y)=>{
 let row='';
 for(let x=0;x<43;x++){
  const dx=(x-21)/20,dy=(y-9)/9;
  const dome=dx*dx+dy*dy<1;
  const cheek=Math.abs(x-21)<15&&y>=9&&y<18;
  const jaw=Math.abs(x-21)<13-(y-17)*.55&&y>=17&&y<=24;
  const leftEye=((x-12)/6)**2+((y-11)/3.5)**2<1;
  const rightEye=((x-30)/6)**2+((y-11)/3.5)**2<1;
  const nose=y>=14&&y<19&&Math.abs(x-21)<(y-14)*.68;
  const teeth=y>=20&&y<=23&&x>=11&&x<=31&&((x-11)%4===0||y===20);
  let glyph=' ';
  if((dome||cheek||jaw)&&!leftEye&&!rightEye&&!nose){
   const grain=signalHash(x*173+y*997)%17;
   glyph=teeth?'|':dome&&dx*dx+dy*dy>.83?'%':grain<2?'#':'@';
  }
  row+=glyph;
 }
 return row.trimEnd();
}).join('\n');
function orderHash(value:string,seed:number){let hash=2166136261^seed;for(let i=0;i<value.length;i++)hash=Math.imul(hash^value.charCodeAt(i),16777619);return hash>>>0;}
function PixelSignalConsole({active,revision,ip}:{active:boolean;revision:string;ip:string}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  if(!active)return;
  const canvas=ref.current,panel=canvas?.parentElement;
  if(!canvas||!panel)return;
  const context=canvas.getContext('2d');if(!context)return;
  const frame=panel.getBoundingClientRect(),width=frame.width,height=frame.height;
  if(width<2||height<2)return;
  canvas.width=Math.ceil(width*signalRasterScale);canvas.height=Math.ceil(height*signalRasterScale);
  context.setTransform(signalRasterScale,0,0,signalRasterScale,0,0);
  context.imageSmoothingEnabled=false;
  const box=(element:Element|null)=>{if(!element)return null;const rect=element.getBoundingClientRect();return {x:rect.left-frame.left,y:rect.top-frame.top,width:rect.width,height:rect.height};};
  const title=box(panel.querySelector('.signal-console-title'));
  const client=box(panel.querySelector('.signal-client-bar'));
  const log=box(panel.querySelector('.signal-console-log'));
  const skull=box(panel.querySelector('.signal-skull-block'));
  const skullPre=box(panel.querySelector('.signal-skull-block pre'));
  context.fillStyle='#090d12';context.fillRect(0,0,width,height);
  paintSignalScanlines(context,width,height);
  if(title){context.fillStyle='#250d16';context.fillRect(0,title.y,width,title.height);context.fillStyle='#7d3241';context.fillRect(0,title.y+title.height-1,width,1);}
  if(client){context.fillStyle='#170b12';context.fillRect(0,client.y,width,client.height);context.fillStyle='#73303e';context.fillRect(0,client.y+client.height-1,width,1);}
  if(skull&&log&&skull.x>log.x){context.fillStyle='#6f2c3944';context.fillRect(skull.x-8,skull.y,1,skull.height);}
  const write=(value:string,x:number,y:number,maxWidth:number,size:number,color:string,weight=700,align:CanvasTextAlign='left',baseline:CanvasTextBaseline='top')=>{
   context.font=`${weight} ${size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
   context.textAlign=align;context.textBaseline=baseline;context.fillStyle=color;
   if(maxWidth<context.measureText('…').width)return;
   let visible=value;
   if(context.measureText(visible).width>maxWidth){
    let low=0,high=visible.length;
    while(low<high){const middle=Math.ceil((low+high)/2);if(context.measureText(visible.slice(0,middle)+'…').width<=maxWidth)low=middle;else high=middle-1;}
    visible=visible.slice(0,low)+'…';
   }
   context.fillText(visible,align==='center'?x+maxWidth/2:align==='right'?x+maxWidth:x,y);
  };
  const textWidth=(value:string,size:number)=>{
   context.font=`700 ${size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
   return context.measureText(value).width;
  };
  const titleNode=panel.querySelector('.signal-console-title');
  if(title&&titleNode){
   const right=titleNode.querySelector('b');
   const rightBox=right&&getComputedStyle(right).display!=='none'?box(right):null;
   const inset=16,rowY=title.y+title.height/2;
   const leftWidth=rightBox?Math.max(0,rightBox.x-title.x-inset-12):title.width-inset*2;
   write('ROOTKIT://GHOST_SESSION',title.x+inset,rowY,leftWidth,16,'#ffe1d4',700,'left','middle');
   if(rightBox)write(right?.textContent||'',title.x+title.width-inset-rightBox.width,rowY,rightBox.width,14,'#ff6978',700,'right','middle');
  }
  const bar=panel.querySelector('.signal-client-bar');
  if(client&&bar){
   const [label,address,live]=Array.from(bar.children);
   const inset=16,gap=12,rowY=client.y+client.height/2;
   const labelText=label?.textContent||'',addressText=address?.textContent||'',liveText=live?.textContent||'';
   const labelX=client.x+inset,labelWidth=textWidth(labelText,14);
   const liveWidth=live&&getComputedStyle(live).display!=='none'?textWidth(liveText,14):0;
   const rightEdge=client.x+client.width-inset;
   const addressX=labelX+labelWidth+gap;
   const addressWidth=Math.max(0,(liveWidth?rightEdge-liveWidth-gap:rightEdge)-addressX);
   write(labelText,labelX,rowY,labelWidth+1,14,'#f27683',700,'left','middle');
   write(addressText,addressX,rowY,addressWidth,14,'#ffe0ca',700,'left','middle');
   if(liveWidth)write(liveText,rightEdge-liveWidth-1,rowY,liveWidth+1,14,'#f27683',700,'right','middle');
  }
  const lineNodes=panel.querySelectorAll('.signal-console-log .console-line');
  if(log){lineNodes.forEach((element,index)=>{const rect=box(element);if(!rect)return;write(element.textContent||'',rect.x,rect.y,rect.width,Math.min(15,Math.max(12,rect.height*.82)),element.classList.contains('is-active')?'#ffe3d2':index%3===2?'#bf7780':'#e8abb1',700);});}
  const skullNode=panel.querySelector('.signal-skull-block');
  if(skull&&skullNode){
   const top=box(skullNode.firstElementChild),bottom=box(skullNode.lastElementChild);
   const captionX=skullPre?.x??skull.x,captionWidth=skullPre?.width??skull.width;
   if(top)write(skullNode.firstElementChild?.textContent||'',captionX,top.y,captionWidth,10,'#d97a88',700,'center');
   if(skullPre){
    const rows=signalSkull.split('\n'),fontSize=Math.min(8.5,Math.max(6,skullPre.height/rows.length*.9)),lineHeight=skullPre.height/rows.length;
    context.font=`700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const textWidth=context.measureText('M'.repeat(43)).width;
    const x=skullPre.x+(skullPre.width-textWidth)/2;
    rows.forEach((row,index)=>write(row,x,skullPre.y+index*lineHeight,textWidth,fontSize,'#ff7380'));
   }
   if(bottom)write(skullNode.lastElementChild?.textContent||'',captionX,bottom.y,captionWidth,10,'#d97a88',700,'center');
  }
  context.strokeStyle='#a04955';context.lineWidth=2;context.strokeRect(1,1,width-2,height-2);
  panel.dataset.pixelReady='true';
 },[active,revision,ip]);
 useEffect(()=>{const panel=ref.current?.parentElement;return()=>{if(panel)delete panel.dataset.pixelReady;};},[]);
 return <canvas ref={ref} className="pixel-console-canvas" aria-hidden="true"/>;
}

function CardNameScreen({name}:{name:string}){
 const screen=useRef<HTMLSpanElement>(null);
 useEffect(()=>screen.current?connectCardNameScroll(screen.current):undefined,[name]);
 return <span className="card-name-screen" ref={screen}>
  <span className="card-name-text">{name}</span>
  <span className="card-name-track" aria-hidden="true"><span>{name}</span><span>{name}</span></span>
 </span>;
}

function ArtistCardCaption({name}:{name:string}){
 return <div className="artist-card-caption"><h2 title={name}><CardNameScreen name={name}/></h2></div>;
}

function ArtistPortrait({image,name}:Pick<Artist,'image'|'name'>){
 const [readiness,setReadiness]=useState<ImageReadiness>('loading');
 if(!image||readiness==='error')return <div className="missing-avatar" role="img" aria-label="Аватарка отсутствует">
  <span aria-hidden="true">×</span>
 </div>;
 return <img className="artist-portrait" src={image} alt={name} loading="lazy" draggable={false}
  referrerPolicy="no-referrer" data-ready={readiness==='ready'||undefined}
  onLoad={()=>setReadiness('ready')} onError={()=>setReadiness('error')}/>;
}

function ArtistCardTags({artist,showRatings,variant}:{artist:Artist;showRatings:boolean;variant:'grid'|'compact'}){
 const kind=artist.kind==='collective'?{Icon:UsersRound,label:'Проект'}:artist.kind==='media'?{Icon:Radio,label:'Медиа'}:null;
 const rating=artist.rating||'A';
 const platform=artist.platform==='Instagram'?'IG':artist.platform==='Telegram'?'TG':artist.platform.slice(0,2);
 const labelWidths={
  '--dossier-kind-chars':kind?.label.length??0,
  '--dossier-rating-chars':showRatings?rating.length:0,
 } as CSSProperties;
 const tags=(showRatings||kind)&&<div className="dossier-tags" style={labelWidths}>
   {kind&&<span className="record-type record-type--avatar" title={kind.label}>
    <kind.Icon size={13} aria-hidden="true"/><span className="record-type-label">{kind.label}</span>
   </span>}
   {showRatings&&<span className="art-badges"><span className={`rating-tag rating-${rating.toLowerCase()}`}>{rating}</span></span>}
  </div>;
 const source=<span className="art-platform-tag" aria-hidden="true"><span className="platform-label"><span className="platform-short">{platform}</span><ArrowUpRight size={13}/></span></span>;
 return variant==='compact'?<>{tags}{source}</>:<div className="dossier-labels">{tags}{source}</div>;
}

function ArtistRegionBadge({section}:{section:Artist['section']}){
 if(section!=='world'&&section!=='runet')return null;
 const world=section==='world';
 return <span className="art-region-badge">
  <img src={world?'./badges/region-en-eagle-cutout.png':'./badges/region-ru-emblem-cutout.png'} alt={world?'Мир':'Рунет'} loading="lazy" decoding="async"/>
 </span>;
}

export function ToyotaFooter({homeHref}:{homeHref?:string}={}){
 const [signalOpen,setSignalOpen]=useState(false);
 const [bubbleActive,setBubbleActive]=useState(false);
 const bubbleCanvasRef=useRef<HTMLCanvasElement>(null);
 const [clientIp,setClientIp]=useState<ClientIpStatus>({label:'PUBLIC IP',value:'RESOLVING…'});
 const clientIpRef=useRef<string|undefined>(undefined);
 const telemetryRef=useRef<string[]>([]);
 const telemetryCursorRef=useRef(0);
 const [consoleState,setConsoleState]=useState<SignalConsoleState>({lines:[],line:0,chars:0,pause:0});
 useLayoutEffect(()=>{
  if(!signalOpen)return;
  const root=document.documentElement,body=document.body;
  const touch=window.matchMedia('(hover: none)').matches;
  const scrollX=window.scrollX,scrollY=window.scrollY;
  const properties=['position','top','left','width'] as const;
  const savedStyles=properties.map(property=>({property,value:body.style.getPropertyValue(property),priority:body.style.getPropertyPriority(property)}));
  const existingTheme=document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const theme=existingTheme||document.createElement('meta');
  const themeContent=theme.getAttribute('content');
  if(!existingTheme){theme.name='theme-color';document.head.append(theme);}
  theme.content='#050609';
  root.classList.add('toyota-signal-open');
  if(touch){
   // Safari's transparent chrome may sample the document outside a fixed overlay.
   // Freeze and hide the page beneath it, retaining the original Toyota control.
   root.classList.add('toyota-signal-touch');
   body.style.setProperty('position','fixed');
   body.style.setProperty('top',`${-scrollY}px`);
   body.style.setProperty('left',`${-scrollX}px`);
   body.style.setProperty('width','100%');
  }
  return()=>{
   root.classList.remove('toyota-signal-open','toyota-signal-touch');
   if(existingTheme){
    if(themeContent===null)theme.removeAttribute('content');else theme.content=themeContent;
   }else theme.remove();
   if(touch){
    for(const {property,value,priority} of savedStyles){
     if(value)body.style.setProperty(property,value,priority);else body.style.removeProperty(property);
    }
    window.scrollTo({left:scrollX,top:scrollY,behavior:'instant'});
   }
  };
 },[signalOpen]);
 useEffect(()=>{
  if(!signalOpen){setBubbleActive(false);return;}
  setBubbleActive(true);
  const timer=window.setTimeout(()=>setBubbleActive(false),PIXEL_BUBBLE_DURATION);
  return()=>window.clearTimeout(timer);
 },[signalOpen]);
 useEffect(()=>{
  const canvas=bubbleCanvasRef.current;if(!canvas||!bubbleActive)return;
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const draw=createPixelBubbleRenderer(canvas),started=performance.now();
  let frame=0,lastPaint=-Infinity;
  const animate=(now:number)=>{
   const elapsed=Math.min(PIXEL_BUBBLE_DURATION,now-started);
   const paintInterval=1000/(reducedMotion.matches?8:30);
   if(elapsed-lastPaint>=paintInterval){draw(elapsed,reducedMotion.matches);lastPaint=elapsed;}
   if(elapsed<PIXEL_BUBBLE_DURATION)frame=requestAnimationFrame(animate);
  };
  const onMotionChange=()=>{cancelAnimationFrame(frame);lastPaint=-Infinity;animate(performance.now());};
  animate(started);reducedMotion.addEventListener('change',onMotionChange);
  return()=>{cancelAnimationFrame(frame);reducedMotion.removeEventListener('change',onMotionChange);};
 },[bubbleActive]);
 useEffect(()=>{
  if(!signalOpen)return;
  let active=true,lookup:AbortController|undefined;
  clientIpRef.current=undefined;
  telemetryRef.current=[];
  telemetryCursorRef.current=0;
  setClientIp({label:'PUBLIC IP',value:'RESOLVING…'});
  setConsoleState({lines:['> LIVE CLIENT DATA // LOCAL SESSION','> READING BROWSER PARAMETERS…'],line:0,chars:0,pause:0});
  const refreshIp=()=>{
   lookup?.abort();
   const controller=new AbortController();lookup=controller;
   void resolveClientIp(controller.signal).then(ip=>{
    if(!active||controller.signal.aborted)return;
    clientIpRef.current=ip.value==='UNAVAILABLE'?undefined:ip.value;
    setClientIp(ip);
   });
  };
  const refreshFacts=()=>void collectClientSignalLines(lines=>{
   if(!active)return;
   const first=telemetryRef.current.length===0;
   telemetryRef.current=lines;
   if(first)setConsoleState({lines:lines.slice(0,8),line:0,chars:0,pause:0});
  });
  const refresh=()=>{refreshIp();refreshFacts();};
  const onVisibility=()=>{if(document.visibilityState==='visible')refresh();};
  const connection=(navigator as Navigator&{connection?:EventTarget}).connection;
  refresh();
  window.addEventListener('online',refresh);window.addEventListener('offline',refresh);
  document.addEventListener('visibilitychange',onVisibility);connection?.addEventListener('change',refresh);
  const refreshTimer=window.setInterval(refreshIp,30000);
  const timer=window.setInterval(()=>setConsoleState(current=>{
   if(document.visibilityState!=='visible'||!current.lines.length)return current;
   const text=current.lines[current.line];
   if(current.chars<text.length)return {...current,chars:Math.min(text.length,current.chars+3)};
   const finalLine=current.line===current.lines.length-1;
   if(current.pause<(finalLine?5:2))return {...current,pause:current.pause+1};
   if(finalLine){
    const pool=telemetryRef.current;
    if(!pool.length)return current;
    const next=Array.from({length:5},()=>pool[(telemetryCursorRef.current++)%pool.length]);
    if(clientIpRef.current)next.unshift(`> CLIENT_IP=${clientIpRef.current}`);
    next.unshift(`> UTC_TIME=${new Date().toISOString()}`);
    const retained=current.lines.slice(-8);
    return {lines:[...retained,...next],line:retained.length,chars:0,pause:0};
   }
   return {...current,line:current.line+1,chars:0,pause:0};
  }),30);
  return()=>{
   active=false;lookup?.abort();window.clearInterval(timer);window.clearInterval(refreshTimer);
   window.removeEventListener('online',refresh);window.removeEventListener('offline',refresh);
   document.removeEventListener('visibilitychange',onVisibility);connection?.removeEventListener('change',refresh);
  };
 },[signalOpen]);
 const firstConsoleLine=Math.max(0,consoleState.line-7);
 const consoleLines=consoleState.lines.slice(firstConsoleLine,consoleState.line+1);
 const toyotaMarkProps={
  className:'toyota-mark',
  'aria-controls':'toyota-transmission',
  'aria-expanded':signalOpen,
  onPointerEnter:(event:React.PointerEvent<HTMLElement>)=>{if(event.pointerType==='mouse')setSignalOpen(true);},
  onPointerLeave:(event:React.PointerEvent<HTMLElement>)=>{if(event.pointerType==='mouse')setSignalOpen(false);},
  onBlur:()=>setSignalOpen(false),
  onKeyDown:(event:React.KeyboardEvent<HTMLElement>)=>{if(event.key==='Escape')setSignalOpen(false);},
 };
 const toyotaMarkContent=<><svg viewBox="0 0 60 40" aria-hidden="true" shapeRendering="crispEdges">{toyotaPixelRuns.map(({x,y,width})=><rect key={`${x}-${y}`} x={x} y={y} width={width} height="1"/>)}</svg><svg className="toyota-wordmark" viewBox="0 0 60 9" aria-hidden="true" shapeRendering="crispEdges">{toyotaWordRuns.map(({x,y})=><rect key={`${x}-${y}`} x={x} y={y} width="1" height="1"/>)}</svg></>;
 const transmission=signalOpen?createPortal(<div className="manifesto manifesto-overlay" data-open="true">
  <div id="toyota-transmission" className="manifesto-transmission">
   <SignalRain active={signalOpen}/>
   <div className="manifesto-interference">
   <div className="signal-console-title">ROOTKIT://GHOST_SESSION <b>CLIENT // LIVE DATA</b></div>
   <div className="signal-client-bar"><span>{clientIp.label}</span><strong>{clientIp.value}</strong><span className="signal-client-live">● LIVE STREAM</span></div>
    <div className="signal-console-body">
     <div className="signal-console-log">{consoleLines.map((fragment,i)=>{const lineIndex=firstConsoleLine+i;const active=lineIndex===consoleState.line;return <span className={active?'console-line is-active':'console-line'} key={`${lineIndex}-${active?'active':'done'}`}>{active?fragment.slice(0,consoleState.chars):fragment}</span>;})}</div>
     <div className="signal-skull-block"><div>BROWSER // READ ONLY</div><pre>{signalSkull}</pre><div>LOCAL CLIENT SNAPSHOT</div></div>
    </div>
    <PixelSignalConsole active={signalOpen} revision={`${consoleState.line}:${consoleState.chars}:${consoleState.pause}`} ip={clientIp.value}/>
   </div>
   <div className="manifesto-zalgo" data-play={bubbleActive} style={{'--bubble-duration':`${PIXEL_BUBBLE_DURATION}ms`} as React.CSSProperties} aria-hidden="true"><canvas ref={bubbleCanvasRef} className="comic-bubble-canvas" width="300" height="100"/></div>
   <button className="toyota-transmission-mark" type="button" tabIndex={-1} aria-label="Закрыть трансляцию" onClick={()=>setSignalOpen(false)}>{toyotaMarkContent}</button>
  </div>
 </div>,document.body):null;
 return <><footer className={homeHref?'command-footer':'command-footer command-footer--archive'}>
  <CabinetShell/>
  <div className="command-footer-credits">
   <strong>Конец ленты</strong>
   <span>Собрано человеком</span>
  </div>
  <div className="manifesto" data-open={signalOpen}>
   <div className="toyota-mark-frame">
    {homeHref?<a {...toyotaMarkProps} href={homeHref} aria-label="Toyota: перейти на главную">{toyotaMarkContent}</a>:<button {...toyotaMarkProps} type="button" aria-label="Toyota" onClick={()=>{if(window.matchMedia('(hover: none)').matches)setSignalOpen(open=>!open);else setSignalOpen(true);}}>{toyotaMarkContent}</button>}
   </div>
  </div>
  <div className="command-footer-controls">
   <button className="footer-return" type="button" onClick={()=>window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}>К началу <ArrowUp size={15} aria-hidden="true"/></button>
  </div>
 </footer>{transmission}</>;
}

function ArtistNameFlow({artists,showRatings}:{artists:Artist[];showRatings:boolean}){
 const [preview,setPreview]=useState<{artist:Artist;left:number;top:number;below:boolean;width:number;maxHeight:number}|null>(null);
 const activeName=useRef<HTMLElement|null>(null);
 function previewPosition(element:HTMLElement){
  const rect=element.getBoundingClientRect();
  const viewportWidth=document.documentElement.clientWidth;
  const availableBelow=window.innerHeight-rect.bottom;
  const below=rect.top<210&&availableBelow>rect.top;
  const width=Math.min(400,viewportWidth-24);
  const left=Math.max(12,Math.min(rect.left+(rect.width-width)/2,viewportWidth-width-12));
  const top=below?Math.max(12,rect.bottom+10):Math.min(window.innerHeight-12,rect.top-10);
  const visible=rect.bottom>0&&rect.top<window.innerHeight;
  const maxHeight=visible?Math.max(0,(below?window.innerHeight-top:top)-12):0;
  return {left,top,below,width,maxHeight};
 }
 useEffect(()=>{
  const sync=()=>{
   const element=activeName.current;if(!element)return;
   const position=previewPosition(element);
   setPreview(current=>current?{...current,...position}:null);
  };
  window.addEventListener('scroll',sync,true);window.addEventListener('resize',sync);
  return ()=>{window.removeEventListener('scroll',sync,true);window.removeEventListener('resize',sync);};
 },[]);
 function showPreview(artist:Artist,element:HTMLElement){activeName.current=element;setPreview({artist,...previewPosition(element)});}
 function hidePreview(){activeName.current=null;setPreview(null);}
 const artist=preview?.artist;
 const previewTags=artist?.tags.split(/[,;#]+/).map(tag=>tag.trim()).filter(Boolean)??[];
 const previewKind=artist?.kind==='collective'?'Проект':artist?.kind==='media'?'Медиа':'Артист';
 return <><div className="artist-name-flow" data-ratings-visible={showRatings} aria-label="Имена в архиве">{artists.map(entry=><span key={entry.id} className="artist-name-item"><a className="artist-name-link" data-rating={showRatings?entry.rating||'A':'none'} href={entry.url} target="_blank" rel="noopener noreferrer" onMouseEnter={event=>showPreview(entry,event.currentTarget)} onMouseLeave={hidePreview} onFocus={event=>showPreview(entry,event.currentTarget)} onBlur={hidePreview}>{entry.name}</a>{showLocalAdmin&&<a className="artist-name-edit" href={`${adminUrl}/?edit=${encodeURIComponent(entry.id)}`} aria-label={`Редактировать ${entry.name}`} title="Редактировать запись"><Pencil size={15} aria-hidden="true"/></a>}</span>)}</div>
 {preview&&artist&&preview.maxHeight>=90&&createPortal(
  <div key={artist.id} className={'artist-name-preview'+(preview.below?' is-below':'')} data-rating={showRatings?artist.rating||'A':'none'}
   data-short={preview.maxHeight<170||undefined}
   style={{left:preview.left,top:preview.top,width:preview.width,maxHeight:preview.maxHeight}} aria-hidden="true">
   <CabinetShell/>
   <div className="artist-name-preview-image">
    <span>{artist.name.slice(0,1)}</span>
    {artist.image&&<img src={artist.image} alt="" referrerPolicy="no-referrer" onError={event=>{event.currentTarget.style.display='none';}}/>}
   </div>
   <div className="artist-name-preview-details">
    <div className="artist-name-preview-heading">
     <span>Досье</span>
     <i/>
     {(artist.section==='world'||artist.section==='runet')&&<ArtistRegionBadge section={artist.section}/>}
    </div>
    <div className="artist-name-preview-screen">
     <strong className="artist-name-preview-name">{artist.name}</strong>
     <div className="artist-name-preview-tags">
      <span>{previewKind}</span>
      {showRatings&&<span className="artist-name-preview-rating">{artist.rating||'A'}</span>}
      {previewTags.map((tag,index)=><span key={`${tag}-${index}`}>{tag}</span>)}
     </div>
    </div>
    <DossierInstruments id={artist.id} preview/>
   </div>
  </div>,document.body)}
 </>;
}

function CatalogSearch({query,onChange,onReset,resetDisabled}:{query:string;onChange:(value:string)=>void;onReset:()=>void;resetDisabled:boolean}){
 return <ArchiveSearch value={query} onChange={onChange} onReset={onReset} resetDisabled={resetDisabled} resetLabel="Сбросить поиск и настройки каталога"/>;
}

export default function Atlas({initial,initialSections=defaultSections,onHeroImageState}:{initial:Artist[];initialSections?:Section[];onHeroImageState?:(state:ImageReadiness)=>void}){
const [data,setData]=useState(initial),[sections,setSections]=useState<Section[]>(initialSections),[error,setError]=useState('');
async function refresh(){try{const r=await fetch(catalogUrl,{cache:'no-store'});const d:any=await r.json();if(!r.ok)throw Error(d.error);setData(d.artists);setSections(d.sections);setError('');}catch{setError('Связь с архивом потеряна. Показаны последние доступные досье.');}}
useEffect(()=>{const onFocus=()=>refresh();window.addEventListener('focus',onFocus);return ()=>window.removeEventListener('focus',onFocus);},[]);
const [view,setView]=useState<CatalogView>('grid');
const [{section,kind,rating,q,sortMode,shuffleSeed},setFilters]=useState(defaultCatalogFilters);
const [requestedPage,setPage]=useState<CatalogPageSelection>(1);
const updateFilters=useCallback((changes:Partial<typeof defaultCatalogFilters>)=>{
 setFilters(current=>({...current,...changes}));
 setPage(current=>current==='all'?current:1);
},[]);
const [showRatings,setShowRatings]=useState(true);
const catalogRef=useRef<HTMLElement>(null);
const gridRef=useRef<HTMLDivElement>(null);
const cardGrid=view==='grid'||view==='compact';
useLayoutEffect(()=>{
 const catalog=catalogRef.current;
 if(!catalog)return;
 // Let the new layout paint before re-enabling the cards' hover transitions.
 let frame=requestAnimationFrame(()=>{
  frame=requestAnimationFrame(()=>{catalog.dataset.viewReady='true';});
 });
 return()=>{cancelAnimationFrame(frame);delete catalog.dataset.viewReady;};
},[view]);
function toggleRatings(){setShowRatings(visible=>!visible);if(rating!=='all')updateFilters({rating:'all'});}
const [deckZoom,setDeckZoom]=useState(1.1);
const changeDeckZoom=(step:number)=>setDeckZoom(current=>Math.round(Math.max(.4,Math.min(1.5,current+step))*100)/100);
const [cardSize,setCardSize]=useState<CatalogSize>(defaultCatalogSize);
const [listSize,setListSize]=useState<CatalogSize>(defaultListSize);
const artists=useMemo(()=>{
 const matches=data.filter(a=>(section==='all'||a.section===section)&&(kind==='all'||(a.kind||'artist')===kind)&&(rating==='all'||(a.rating||'A').toUpperCase()===rating)&&matchesArtistSearch(a,q));
 return sortMode==='random'?matches.sort((a,b)=>orderHash(a.id,shuffleSeed)-orderHash(b.id,shuffleSeed)):matches;
},[data,section,kind,rating,q,sortMode,shuffleSeed]);
const pagination=getCatalogPage(artists.length,view==='map'?'all':requestedPage);
const {page,pageCount,start,end}=pagination;
const pageArtists=useMemo(()=>artists.slice(start,end),[artists,start,end]);
// Assign frames in posting order so filtering or shuffling never changes a record's casing.
const cardFrames=useMemo(()=>view==='grid'?dossierFramesFor(data.map(artist=>artist.id)):undefined,[view,data]);
const instrumentModels=useMemo(()=>view==='compact'?dossierModelsFor(artists.map(artist=>artist.id)):undefined,[view,artists]);
useEffect(()=>{setPage(current=>current==='all'?current:Math.min(current,pageCount));},[pageCount]);
const [controlsOpen,setControlsOpen]=useState(false);
const controlsToggle=useRef<HTMLButtonElement>(null);
function changeView(next:CatalogView){if(next===view)return;setView(next);setCardSize(defaultCatalogSize);setListSize(defaultListSize);}
const catalogIsDefault=(page==='all'||page===1)&&section==='all'&&kind==='all'&&rating==='all'&&showRatings&&!q&&cardSize===defaultCatalogSize&&listSize===defaultListSize&&sortMode==='posting'&&deckZoom===1.1;
function resetCatalog(){
 updateFilters(defaultCatalogFilters);
 setShowRatings(true);
 setCardSize(defaultCatalogSize);setListSize(defaultListSize);
 setDeckZoom(1.1);
}
function shuffleArtists(){updateFilters({sortMode:'random',shuffleSeed:Math.floor(Math.random()*0xffffffff)});}
function sortControls(position:'header'|'footer'){return <div className={'catalog-sort-switch catalog-sort-switch--'+position}><span>СОРТИРОВКА</span><div className="catalog-sort-options" role="radiogroup" aria-label="Порядок отображения"><label className={sortMode==='random'?'active':''} title="Случайный порядок"><input type="radio" name={'catalog-sort-'+position} value="random" checked={sortMode==='random'} onClick={()=>{if(sortMode==='random')shuffleArtists();}} onChange={shuffleArtists}/><Shuffle size={18}/><span className="sr-only">Случайный порядок</span></label><label className={sortMode==='posting'?'active':''} title="Порядок публикации"><input type="radio" name={'catalog-sort-'+position} value="posting" checked={sortMode==='posting'} onChange={()=>updateFilters({sortMode:'posting'})}/><ListOrdered size={18}/><span className="sr-only">Порядок публикации</span></label></div></div>;}
useEffect(()=>{const context=(document as any).modelContext;if(!context?.registerTool)return;const lifecycle=new AbortController();try{Promise.resolve(context.registerTool({name:'filter_artists',description:'Filter the visible artist catalog by name or section.',inputSchema:{type:'object',properties:{query:{type:'string'},section:{type:'string'},kind:{type:'string',enum:['all','artist','media','collective']}},additionalProperties:false},annotations:{readOnlyHint:true},execute(input:any){if(!input||typeof input!=='object'||input.query!==undefined&&typeof input.query!=='string'||input.section!==undefined&&!['all',...sections.map(s=>s.id)].includes(input.section))throw Error('Invalid filter');if(input.kind!==undefined&&!['all','artist','media','collective'].includes(input.kind))throw Error('Invalid kind');updateFilters({kind:input.kind||'all',q:input.query||'',section:input.section||'all'});return {count:data.filter(a=>(!input.section||input.section==='all'||a.section===input.section)&&(!input.kind||input.kind==='all'||(a.kind||'artist')===input.kind)&&matchesArtistSearch(a,input.query||'')).length};}},{signal:lifecycle.signal})).catch(()=>{});}catch{}return ()=>lifecycle.abort();},[data,sections,updateFilters]);
return <>
<CommandDeck mode="catalog" total={data.length} onImageState={onHeroImageState}/>
<main className="catalog-page">
<section ref={catalogRef} className="catalog catalog-rack" id="catalog" data-view={view}>
<CabinetShell cornerPlates/>
<div className="catalog-panel">
<CabinetShell recessed/>
<CatalogMarquee pagination={pagination} catalogSize={data.length} onPageChange={setPage} lockPages={view==='map'}/>
{error&&<p className="error" role="alert">{error} <button onClick={refresh}>Восстановить связь</button>
</p>}<div className="catalog-controls" onKeyDown={event=>{if(event.key==='Escape'&&controlsOpen&&controlsToggle.current?.getClientRects().length){event.preventDefault();setControlsOpen(false);controlsToggle.current.focus();}}}>
<div className="search-row catalog-mobile-bar">
<CatalogSearch query={q} onChange={q=>updateFilters({q})} onReset={resetCatalog} resetDisabled={catalogIsDefault}/>
<button ref={controlsToggle} type="button" className="catalog-menu-toggle" aria-label={controlsOpen?'Закрыть настройки каталога':'Открыть настройки каталога'} aria-expanded={controlsOpen} aria-controls="catalog-settings" onClick={()=>setControlsOpen(open=>!open)}>{controlsOpen?<X size={22}/>:<Menu size={22}/>}</button>
</div>
<div id="catalog-settings" className="catalog-settings" data-open={controlsOpen}>
<div className="catalog-head">
<div className="filters">{[['all','Все'],...sections.map(s=>[s.id,s.name])].map(([id,title])=>
<button key={id} className={section===id?'active':''} onClick={()=>updateFilters({section:id})}>{title}<sup>{id==='all'?data.length:data.filter(a=>a.section===id).length}</sup>
</button>)}</div>
<div className="catalog-actions"><div className="catalog-view-controls">{cardGrid&&<div className="catalog-density" role="group" aria-label="Размер карточек">
<span>Размер</span>{catalogSizes.map(value=><button key={value} type="button" aria-label={`Размер карточек: ${value.toUpperCase()}`} aria-pressed={cardSize===value} onClick={()=>setCardSize(value)}>{value.toUpperCase()}</button>)}
</div>}{view==='list'&&<div className="catalog-density" role="group" aria-label="Размер элементов списка">
<span>Размер</span>{catalogSizes.map(value=><button key={value} type="button" aria-label={`Размер списка ${value.toUpperCase()}`} aria-pressed={listSize===value} onClick={()=>setListSize(value)}>{value.toUpperCase()}</button>)}
</div>}{sortControls('header')}<div className="view-switch" role="group" aria-label="Вид каталога">{catalogViews.map(([Icon,id,label])=>
<button type="button" key={id} aria-label={label} title={label} aria-pressed={view===id} className={view===id?'active':''} onClick={()=>changeView(id)}>
<Icon size={18}/>
</button>)}</div></div></div>
</div>
<div className="search-row">
<CatalogSearch query={q} onChange={q=>updateFilters({q})} onReset={resetCatalog} resetDisabled={catalogIsDefault}/>
{sortControls('footer')}
<div className="catalog-type-controls">
<div className="catalog-type-radios" role="radiogroup" aria-label="Тип записей">{[['all','Все'],['artist','Артисты'],['media','Медиа'],['collective','Проекты']].map(([id,label])=><label key={id} className={kind===id?'is-active':''}><input type="radio" name="catalog-kind" value={id} checked={kind===id} onChange={()=>updateFilters({kind:id})}/><span>{label}</span></label>)}</div>
<div className="catalog-tag-filter" data-ratings-visible={showRatings}><CatalogRatingToggle visible={showRatings} onToggle={toggleRatings}/>{showRatings?<div className="catalog-type-radios" role="radiogroup" aria-label="Рейтинг тегов">{[['all','Все'],['A','A'],['AA','AA'],['AAA','AAA'],['AAA+','AAA+']].map(([id,label])=><label key={id} className={rating===id?'is-active':''}><input type="radio" name="catalog-rating" value={id} checked={rating===id} onChange={()=>updateFilters({rating:id})}/><span>{label}</span></label>)}</div>:<small className="catalog-tags-disabled" role="status">ОТКЛЮЧЕНЫ</small>}</div>
</div>
 </div></div></div>
</div>
{view==='names'?<ArtistNameFlow key={page} artists={pageArtists} showRatings={showRatings}/>:
 view==='map'?<ArtistMap key={page} artists={pageArtists} sections={sections} showRatings={showRatings}/>:
 view==='deck'?<ArtistCanvasDeck artists={pageArtists} startIndex={start} zoom={deckZoom} onZoomStep={changeDeckZoom} showRatings={showRatings}/>:
 <div ref={view==='compact'?gridRef:undefined} className={view==='list'?'artist-list':'artist-grid'} data-size={cardGrid?cardSize:listSize}>{pageArtists.map((a,i)=>
<article className="artist-card" data-chassis={instrumentModels?.get(a.id)} data-frame={cardFrames?.get(a.id)} data-rating={showRatings?a.rating||'A':'none'} data-kind={a.kind||'artist'} data-section={a.section} style={cardMaterial(a.id)} key={a.id}>
{view==='grid'?<span className="dossier-frame" aria-hidden="true"/>:view==='compact'?<DossierCasework/>:null}
<div className={'art art-'+(start+i)%8} data-vhs-screen={view==='compact'||undefined}>
<span className="art-index">{String(start+i+1).padStart(3,'0')}</span>
<ArtistPortrait key={a.image} image={a.image} name={a.name}/>
{view==='compact'&&<ArtistCardTags artist={a} showRatings={showRatings} variant={view}/>}
{view==='compact'&&<ArtistRegionBadge section={a.section}/>}
{showLocalAdmin&&cardGrid&&<a className="card-edit card-edit--image" aria-label={"Редактировать "+a.name} href={adminUrl+"/?edit="+encodeURIComponent(a.id)+"#catalog"}><Pencil size={15}/></a>}
</div>
{view==='grid'&&<ArtistCardTags artist={a} showRatings={showRatings} variant={view}/>}
{view==='grid'&&<ArtistRegionBadge section={a.section}/>}
{cardGrid?<ArtistCardCaption name={a.name}/>:<div className="card-info">
<div>
<h2 title={a.name}><CardNameScreen name={a.name}/><span className="list-source-cue" aria-hidden="true"><ArrowUpRight size={13}/></span></h2>
<div className="list-tags">{(a.section==='world'||a.section==='runet')&&<span className="list-region-badge" title={a.section==='world'?'Мир':'Рунет'}><img src={a.section==='world'?'./badges/region-en-eagle-cutout.png':'./badges/region-ru-emblem-cutout.png'} alt={a.section==='world'?'Мир':'Рунет'} loading="lazy" decoding="async"/></span>}{showRatings&&<span className="list-rating-tag"><span className="list-tag-text">{a.rating||'A'}</span></span>}{a.kind==='collective'?<span className="list-kind-tag" title="Проект"><UsersRound size={11} aria-hidden="true"/><span className="list-tag-text">Проект</span></span>:a.kind==='media'?<span className="list-kind-tag" title="Медиа"><Radio size={11} aria-hidden="true"/><span className="list-tag-text">Медиа</span></span>:null}</div>
</div></div>}
<a className="card-hit-area" href={a.url} target="_blank" rel="noopener noreferrer" aria-label={"Открыть источник: "+a.name}/>
{showLocalAdmin&&view==='list'&&<a className="card-edit" aria-label={"Редактировать "+a.name} href={adminUrl+"/?edit="+encodeURIComponent(a.id)+"#catalog"}><Pencil size={15}/></a>}
</article>)}{view==='compact'&&<CardVhsOverlay key={page} gridRef={gridRef}/>}</div>}{!artists.length&&view!=='deck'&&<p className="empty">Сигнал не обнаружен. Измените запрос или фильтр.</p>}
</section>
<ToyotaFooter/>
</main>
</>;
}
