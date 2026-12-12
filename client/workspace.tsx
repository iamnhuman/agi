import {useCallback,useEffect,useState} from 'react';
import AiConquerLogo from './ai-conquer-logo';
import CommandDeck from './command-deck';
import Atlas,{ToyotaFooter} from '@/app/atlas';
import Admin from '@/app/admin/panel';
import Videos from '@/app/videos';
import {siteUrl,catalogUrl} from './config';
import {prepareWorkspace,type InitialCatalog} from './startup';
import type {ImageReadiness} from './image-readiness';

function isVideoHash(hash:string){
 return hash==='#videos'||hash==='#video-archive'||hash.startsWith('#year-');
}

export default function Workspace({admin=false}:{admin?:boolean}){
 const [video,setVideo]=useState(()=>isVideoHash(location.hash));
 const [catalog,setCatalog]=useState<InitialCatalog|null>(null),[ready,setReady]=useState(false),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 const [videoTotal,setVideoTotal]=useState(0);
 const [heroReady,setHeroReady]=useState(false);
 const onHeroImageState=useCallback((state:ImageReadiness)=>{
  setHeroReady(state==='ready');
  if(state==='error')setError('Не удалось загрузить изображение экрана. Повторите попытку.');
 },[]);
 useEffect(()=>{
  const controller=new AbortController();let active=true;
  prepareWorkspace(admin?null:catalogUrl,document.fonts,fetch,controller.signal).then(current=>{
   if(!active)return;
   setCatalog(current);if(current)setVideoTotal(current.videos.length);setReady(true);
  }).catch(()=>{if(active)setError('Не удалось загрузить архив. Проверьте соединение и повторите попытку.');});
  return()=>{active=false;controller.abort();};
 },[admin,attempt,video]);
 useEffect(()=>{
  function change(){
   const hash=location.hash;
   const next=isVideoHash(hash)?true:hash==='#catalog'||!hash?false:video;
   if(next===video)return;
   setReady(false);setHeroReady(false);setError('');setVideo(next);
  }
  window.addEventListener('hashchange',change);return ()=>window.removeEventListener('hashchange',change);
 },[video]);
 if(error)return <div className="workspace-startup" role="alert"><p>{error}</p><button type="button" onClick={()=>{setError('');setReady(false);setHeroReady(false);setAttempt(value=>value+1);}}>Повторить</button></div>;
 if(!ready)return <div className="workspace-startup" role="status">Загрузка архива…</div>;
 const loader=!admin&&!heroReady?<div className="workspace-startup workspace-startup-overlay" role="status">Загрузка эмблемы и фона…</div>:null;
 if(!video)return admin?<><Admin/><ToyotaFooter homeHref={siteUrl+'/#catalog'}/></>:<>{loader}<Atlas initial={catalog!.artists} initialSections={catalog!.sections} onHeroImageState={onHeroImageState}/></>;
 return <>{loader}{admin?<header className="topbar video-admin-topbar">
  <a className="brand" href="#catalog" aria-label="AI & CONQUER — ASI ALERT, главная"><AiConquerLogo/></a>
  <nav className="primary-nav" aria-label="Разделы сайта">
   <a href="#catalog" className="primary-nav-link">ИИ-артисты и медиа</a>
   <a href="#videos" className="primary-nav-link is-active" aria-current="page">Видео · ИИ в творчестве</a>
  </nav>
 </header>:<CommandDeck mode="videos" total={videoTotal} onImageState={onHeroImageState}/>}
 <main className="videos-main" id="video-archive">
  <Videos admin={admin} initial={catalog?.videos} onTotalChange={setVideoTotal}/>
  {!admin&&<ToyotaFooter/>}
 </main>
 {admin&&<ToyotaFooter homeHref={siteUrl+'/#catalog'}/>}</>;
}
