import {useEffect,useRef,useState} from 'react';
import {observeImageReadiness,type ImageReadiness} from './image-readiness';

const sources=[384,768,1280,1920].map(width=>`./ai-conquer-ra2-display-${width}.webp ${width}w`).join(', ');
// Keep the hero sizes in sync with the responsive preload in site.html.
const heroSizes='(max-width: 840px) 70vw, (max-width: 1100px) 46vw, 590px';

export default function AiConquerLogo({hero=false}:{hero?:boolean}){
 const imageRef=useRef<HTMLImageElement>(null);
 const [state,setState]=useState<ImageReadiness>('loading');
 useEffect(()=>{
  if(hero&&imageRef.current)return observeImageReadiness(imageRef.current,setState);
 },[hero]);
 const image=<img ref={imageRef} className="ai-conquer-logo" src="./ai-conquer-ra2-display-1280.webp"
  srcSet={sources} sizes={hero?heroSizes:'(max-width: 840px) 335px, 390px'} width={1920} height={819}
  alt="AI & CONQUER — ASI ALERT, ИИзм" decoding="async" loading="eager" fetchPriority="high"/>;
 if(!hero)return image;
 return <div className="command-logo" data-image-state={state} aria-busy={state==='loading'}>
  {image}
  {state==='loading'&&<div className="command-logo-loader" role="status">
   <span className="command-logo-loader-symbol" aria-hidden="true"/>
   <span>ЗАГРУЗКА ЭМБЛЕМЫ</span>
   <span className="command-logo-loader-track" aria-hidden="true"><i/></span>
  </div>}
  {state==='error'&&<span className="command-logo-fallback" role="img" aria-label="ИИзм — изображение недоступно">ИИзм</span>}
 </div>;
}
