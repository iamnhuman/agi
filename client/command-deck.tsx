'use client';
import {useEffect,useRef} from 'react';
import {ArrowUpRight,ChevronsDown,Contrast,RotateCw} from 'lucide-react';
import AiConquerLogo from './ai-conquer-logo';
import HoverSmoke from './hover-smoke';
import {CabinetShell} from './cabinet-casework';
import {alternateDesignName,followDesignSection} from './design-switch';
import {adminUrl,showLocalAdmin} from './config';
import {observeImagesReadiness,type ImageReadiness} from './image-readiness';

function CommandSignalPanel(){
 const panelRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const panel=panelRef.current;if(!panel)return;
  const bars=Array.from(panel.querySelectorAll<HTMLElement>('.command-signal i'));
  const rest=bars.map(bar=>parseFloat(getComputedStyle(bar).getPropertyValue('--signal-rest')));
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let bounds=panel.getBoundingClientRect(),active=false,frame=0,last=0,amount=0;
  let scrollX=window.scrollX,scrollY=window.scrollY;
  let targetX=.5,targetY=.5,x=.5,y=.5;
  const reset=()=>{
   ['--signal-active','--signal-x','--signal-y','--signal-tilt-x','--signal-tilt-y','--signal-shift-x','--signal-shift-y'].forEach(name=>panel.style.removeProperty(name));
   bars.forEach(bar=>{bar.style.removeProperty('--signal-level');bar.style.removeProperty('--signal-heat');});
   delete panel.dataset.signalActive;
  };
  const paint=(now:number)=>{
   const ease=1-Math.exp(-Math.min(now-last||16,64)/70);last=now;
   x+=(targetX-x)*ease;y+=(targetY-y)*ease;amount+=((active?1:0)-amount)*ease;
   // Motion follows the pointer; the reduced setting keeps the response very shallow.
   const movement=amount*(motion.matches ? .25 : 1);
   panel.style.setProperty('--signal-active',amount.toFixed(3));
   panel.style.setProperty('--signal-x',`${(x*100).toFixed(2)}%`);
   panel.style.setProperty('--signal-y',`${(y*100).toFixed(2)}%`);
   panel.style.setProperty('--signal-tilt-x',`${((.5-y)*5*movement).toFixed(3)}deg`);
   panel.style.setProperty('--signal-tilt-y',`${((x-.5)*6*movement).toFixed(3)}deg`);
   panel.style.setProperty('--signal-shift-x',`${((x-.5)*5*movement).toFixed(3)}px`);
   panel.style.setProperty('--signal-shift-y',`${((y-.5)*4*movement).toFixed(3)}px`);
   bars.forEach((bar,index)=>{
    const distance=(index/(bars.length-1)-x)*3.8;
    const proximity=Math.exp(-(distance*distance));
    const wave=Math.sin(now*(motion.matches ? .0015 : .005)-index*.7)*.13;
    const peak=Math.max(.13,Math.min(.98,.24+proximity*.61+wave*(.4+proximity*.6)));
    const response=amount*(motion.matches ? .45 : 1);
    bar.style.setProperty('--signal-level',(rest[index]+(peak-rest[index])*response).toFixed(3));
    bar.style.setProperty('--signal-heat',((index===7?1:0)*(1-amount)+proximity*amount).toFixed(3));
   });
   if(active||amount>.002)frame=window.requestAnimationFrame(paint);
   else {frame=0;last=0;reset();}
  };
  const start=()=>{if(!frame)frame=window.requestAnimationFrame(paint);};
  const locate=(event:PointerEvent)=>{
   targetX=Math.max(0,Math.min(1,(event.clientX-bounds.left-scrollX+window.scrollX)/bounds.width));
   targetY=Math.max(0,Math.min(1,(event.clientY-bounds.top-scrollY+window.scrollY)/bounds.height));
  };
  const enter=(event:PointerEvent)=>{
   if(event.pointerType!=='mouse'&&event.pointerType!=='pen')return;
   bounds=panel.getBoundingClientRect();scrollX=window.scrollX;scrollY=window.scrollY;
   locate(event);active=true;
   panel.dataset.signalActive='true';start();
  };
  const move=(event:PointerEvent)=>{if(active)locate(event);};
  const leave=()=>{active=false;targetX=.5;targetY=.5;start();};
  const visibility=()=>{if(document.hidden)leave();};
  panel.addEventListener('pointerenter',enter);panel.addEventListener('pointermove',move);
  panel.addEventListener('pointerleave',leave);panel.addEventListener('pointercancel',leave);
  window.addEventListener('blur',leave);window.addEventListener('resize',leave);
  document.addEventListener('visibilitychange',visibility);
  return()=>{
   window.cancelAnimationFrame(frame);reset();
   panel.removeEventListener('pointerenter',enter);panel.removeEventListener('pointermove',move);
   panel.removeEventListener('pointerleave',leave);panel.removeEventListener('pointercancel',leave);
   window.removeEventListener('blur',leave);window.removeEventListener('resize',leave);
   document.removeEventListener('visibilitychange',visibility);
  };
 },[]);
 return <div ref={panelRef} className="command-console-head">
  <span>ГЛАВНОЕ МЕНЮ</span>
  <div className="command-signal" aria-hidden="true">{Array.from({length:15},(_,index)=><i key={index}/>)}</div>
  <div className="console-cooling" aria-hidden="true"><i/><i/><i/></div>
 </div>;
}

export default function CommandDeck({mode,total,onImageState}:{mode:'catalog'|'videos';total:number;onImageState?:(state:ImageReadiness)=>void}){
 const videos=mode==='videos';
 const actionRef=useRef<HTMLAnchorElement>(null);
 const deckRef=useRef<HTMLElement>(null);
 useEffect(()=>{
  if(!deckRef.current||!onImageState)return;
  return observeImagesReadiness(Array.from(deckRef.current.querySelectorAll('img')),onImageState);
 },[onImageState]);
 useEffect(()=>{
  const deck=deckRef.current;if(!deck)return;
  let visible=true;
  const update=()=>deck.toggleAttribute('data-animation-paused',document.hidden||!visible);
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update();});
  observer.observe(deck);document.addEventListener('visibilitychange',update);update();
  return()=>{observer.disconnect();document.removeEventListener('visibilitychange',update);};
 },[]);
 return <header ref={deckRef} className="command-deck" aria-label="Главное меню архива">
  <div className="command-monitor"><div className="command-monitor-assembly">
   <img className="command-monitor-frame" src="./textures/command-monitor-armored.webp" alt="" fetchPriority="high"/>
   <div className="command-screen">
    <img className="command-map" src="./radar-world-red.webp" alt="" aria-hidden="true" fetchPriority="high"/>
    <div className="command-sweep-field" aria-hidden="true">
     <div className="command-sweep-window">
      <div className="command-scan"/>
      <div className="command-battle-sweep">
       <div className="command-battle-scene">
        <img className="command-battlefield" src="./radar-battlefield.webp" alt="" decoding="async" fetchPriority="high"/>
        <div className="command-battle-landmarks">
         <div className="command-landmark command-liberty">
          <img src="./radar-landmarks.webp" alt="" decoding="async"/>
         </div>
         <div className="command-landmark command-msu">
          <img src="./radar-landmarks.webp" alt="" decoding="async"/>
         </div>
        </div>
       </div>
      </div>
      <div className="command-radar"/>
     </div>
    </div>
    <HoverSmoke triggerRef={actionRef}/>
    <div className="command-screen-content">
     <AiConquerLogo hero/>
     <strong className="command-screen-caption">{videos?'АРХИВ РАБОТ':'АРТИСТЫ · ПРОЕКТЫ · МЕДИА'}</strong>
    </div>
    <div className="command-screen-action">
     <a ref={actionRef} href={videos?'#video-archive':'#catalog'}>
      <span className="command-action-lamps" aria-hidden="true"><i/><i/><i/></span>
      <span className="command-action-label">{videos?'К ЛЕНТЕ РАБОТ':'К КАТАЛОГУ'}</span>
      <span className="command-action-key" aria-hidden="true"><ChevronsDown size={17}/></span>
     </a>
    </div>
   </div>
  </div></div>
  <div className="command-cable-link" aria-hidden="true"/>
  <aside className="command-console">
   <CabinetShell/>
   <CommandSignalPanel/>
   <nav className="command-menu" aria-label="Разделы сайта">
    <a className={!videos?'is-active':''} aria-label="ИИ-артисты и медиа" aria-current={!videos?'page':undefined} href="#catalog">
     <span className="command-menu-channel" aria-hidden="true">01</span>
     <span className="command-menu-label">АРТИСТЫ И МЕДИА</span><ArrowUpRight size={14} aria-hidden="true"/>
    </a>
    <a className={videos?'is-active':''} aria-label="ИИ в творчестве" aria-current={videos?'page':undefined} href="#videos">
     <span className="command-menu-channel" aria-hidden="true">02</span>
     <span className="command-menu-label">ИИ В ТВОРЧЕСТВЕ</span><ArrowUpRight size={14} aria-hidden="true"/>
    </a>
    {showLocalAdmin&&<a href={adminUrl} aria-label="Кураторский штаб" className="command-menu-admin">
     <span className="command-menu-channel" aria-hidden="true">03</span>
     <span className="command-menu-label">КУРАТОРСКАЯ</span><ArrowUpRight size={14} aria-hidden="true"/>
    </a>}
    <a ref={followDesignSection} href="./brutalist.html" className="command-menu-design" aria-label={`Переключиться на дизайн «${alternateDesignName}»`}>
     <span className="command-menu-channel" aria-hidden="true"><Contrast size={12}/></span>
     <span className="command-menu-label">{alternateDesignName}</span><ArrowUpRight size={14} aria-hidden="true"/>
    </a>
   </nav>
   <div className="command-console-readout">
    <span className="command-console-readout-label"><span className="command-console-readout-title">{videos?'КАНАЛ / 02':'АРХИВ / 01'}</span><span className="command-console-update"><RotateCw size={12} aria-hidden="true"/>ОБНОВЛЕНИЕ</span></span>
    <div className="command-console-readout-main"><strong>{total}</strong><span className="command-console-count-label"><span>{videos?'РАБОТ':'ДОСЬЕ'}</span><span>{videos?'В АРХИВЕ':'В БАЗЕ'}</span></span></div>
    <div className="command-console-readout-meter" aria-hidden="true"/>
    {videos?<small>МУЗЫКА · ВИДЕО · ВИЗУАЛЬНОЕ</small>:<small className="command-console-readout-note"><span>СОБРАНО ЧЕЛОВЕКОМ</span><span className="command-console-readout-divider"> / </span><span>СОЗДАНО С ИИ</span></small>}
   </div>
  </aside>
 </header>;
}
