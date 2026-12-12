'use client';
import {useState,useRef,useLayoutEffect,useMemo} from 'react';
import {boundMapView,mapHome,mapViewport,zoomMap} from './artist-map-view';
import {Plus,Minus,RotateCcw,Pencil} from 'lucide-react';
import {adminUrl,showLocalAdmin} from '@/client/config';
import type {Artist,Section} from '@/lib/types';

const kindLabels={artist:'Артисты',media:'Медиа',collective:'Проекты'} as const;
type EntryKind=keyof typeof kindLabels;
const entryKind=(artist:Artist):EntryKind=>artist.kind==='media'||artist.kind==='collective'?artist.kind:'artist';
const ratingColor=(rating:Artist['rating'],showRatings:boolean)=>!showRatings?'#fff':rating==='AA'?'#cc9aff':rating==='AAA'?'#ffe067':rating==='AAA+'?'#94ed93':'#ff6670';

type MapBounds={left:number;right:number;top:number;bottom:number};
const overlaps=(a:MapBounds,b:MapBounds)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
function mapLayout(artists:Artist[],sections:Section[]){
 const kinds=(['artist','media','collective'] as EntryKind[]).filter(kind=>artists.some(artist=>entryKind(artist)===kind));
 const activeSections=sections.filter(section=>artists.some(artist=>artist.section===section.id));
 const clusters=kinds.flatMap((kind,kindIndex)=>activeSections.map((section,sectionIndex)=>{
  const members=artists.filter(artist=>entryKind(artist)===kind&&artist.section===section.id);
  const occupied:MapBounds[]=[{left:-110,right:110,top:-70,bottom:90}];
  const nodes=members.map((artist,index)=>{
   // Reserve the full name at its hover font size, dot and edit control.
   const labelWidth=Array.from(artist.name).length*11+4;
   for(let attempt=0;;attempt++){
    const angle=index*2.39996+(attempt%12)*(attempt%2?-.15:.15);
    const radius=120+Math.sqrt(index)*34+Math.floor(attempt/12)*24;
    const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;
    const labelAnchor:'start'|'end'=x<0?'end':'start';
    const labelX=x+(labelAnchor==='start'?17:-17);
    const bounds:MapBounds[]=[
     {left:(labelAnchor==='end'?labelX-labelWidth:labelX)-4,right:(labelAnchor==='start'?labelX+labelWidth:labelX)+4,top:y-15,bottom:y+13},
     {left:x-14,right:x+14,top:y-14,bottom:y+14},
     ...(showLocalAdmin?[{left:x-14,right:x+14,top:y-41,bottom:y-13}]:[]),
    ];
    if(bounds.some(box=>occupied.some(other=>overlaps(box,other))))continue;
    occupied.push(...bounds);
    return {artist,x,y,labelX,labelY:y+4,labelAnchor};
   }
  });
  const bounds={left:Math.min(...occupied.map(box=>box.left)),right:Math.max(...occupied.map(box=>box.right)),
   top:Math.min(...occupied.map(box=>box.top)),bottom:Math.max(...occupied.map(box=>box.bottom))};
  return {kind,section,kindIndex,sectionIndex,members,nodes,bounds};
 })).filter(group=>group.members.length);
 const columnWidths=kinds.map((_,index)=>Math.max(580,...clusters.filter(group=>group.kindIndex===index).map(group=>group.bounds.right-group.bounds.left+96)));
 const columns=columnWidths.map((_,index)=>columnWidths.slice(0,index).reduce((sum,value)=>sum+value,0));
 // Stack sections within each kind so small clusters do not inherit the artists' height.
 const columnTops=kinds.map(()=>130);
 const groups=clusters.map(group=>{
  const top=columnTops[group.kindIndex];
  columnTops[group.kindIndex]+=group.bounds.bottom-group.bounds.top+112;
  return {...group,cx:columns[group.kindIndex]+48-group.bounds.left,cy:top-group.bounds.top};
 });
 const nodes=groups.flatMap(group=>group.nodes.map(node=>({...node,x:node.x+group.cx,y:node.y+group.cy,
  labelX:node.labelX+group.cx,labelY:node.labelY+group.cy,cx:group.cx,cy:group.cy})));
 const regions=groups.map(group=>({left:group.cx+group.bounds.left-48,right:group.cx+group.bounds.right+48,bottom:group.cy+group.bounds.bottom+80}));
 const width=Math.max(0,...regions.map(region=>region.right)),height=Math.max(0,...regions.map(region=>region.bottom));
 const box={width:Math.max(760,width),height:Math.max(760,height)};
 return {kinds,columns,groups,nodes,width,height,box,regions};
}

export default function ArtistMap({artists,sections,showRatings}:{artists:Artist[];sections:Section[];showRatings:boolean}){
 const layout=useMemo(()=>mapLayout(artists,sections),[artists,sections]);
 const {kinds,columns,groups,nodes,height,box}=layout;
 const [view,setView]=useState(()=>mapHome(layout));
 const drag=useRef<{id:number;x:number;y:number}|null>(null);
 const svg=useRef<SVGSVGElement>(null);

 useLayoutEffect(()=>{
  const canvas=svg.current;if(!canvas)return;
  const resize=()=>{
   drag.current=null;
   const size=mapViewport(layout.box,canvas.getBoundingClientRect());
   setView(current=>boundMapView(layout,size,current));
  };
  const onWheel=(event:WheelEvent)=>{
   event.preventDefault();
   drag.current=null;
   const rect=canvas.getBoundingClientRect(),size=mapViewport(layout.box,rect);
   const x=(event.clientX-rect.left-rect.width/2)/size.scale;
   const y=(event.clientY-rect.top-rect.height/2)/size.scale;
   const wheelDelta=Math.abs(event.deltaY)>=Math.abs(event.deltaX)?event.deltaY:event.deltaX;
   const delta=wheelDelta*(event.deltaMode===1?16:event.deltaMode===2?rect.height:1);
   setView(current=>zoomMap(layout,size,current,current.zoom*Math.exp(-delta*.0012),x,y));
  };
  resize();
  const observer=new ResizeObserver(resize);
  // Observe the HTML wrapper so changes to the transformed SVG graphics cannot interrupt a drag.
  observer.observe(canvas.parentElement!);
  canvas.addEventListener('wheel',onWheel,{passive:false});
  return()=>{observer.disconnect();canvas.removeEventListener('wheel',onWheel);};
 },[layout]);

 function changeZoom(step:number){
  if(!svg.current)return;
  drag.current=null;
  const size=mapViewport(box,svg.current.getBoundingClientRect());
  setView(current=>zoomMap(layout,size,current,current.zoom+step));
 }
 return <div className="map-panel"><div className="map-note"><div className="map-legend"><span><i/> МИР</span><span><i/> РУНЕТ И ДРУГИЕ</span>{showRatings&&<span><i/> РЕЙТИНГ</span>}</div><p>Колесо мыши — масштаб · перетаскивайте карту</p></div>
 <div className="map-wrap">
 <svg ref={svg} role="group" aria-label="Карта артистов, медиа и проектов по разделам" viewBox={`0 0 ${box.width} ${box.height}`}
  onPointerDown={event=>{
   if(drag.current||event.button!==0||(event.target as Element).closest('[data-node]'))return;
   drag.current={id:event.pointerId,x:event.clientX,y:event.clientY};
   event.currentTarget.setPointerCapture(event.pointerId);
  }}
  onPointerMove={event=>{
   const last=drag.current;if(!last||last.id!==event.pointerId)return;
   const size=mapViewport(box,event.currentTarget.getBoundingClientRect());
   const dx=(event.clientX-last.x)/size.scale,dy=(event.clientY-last.y)/size.scale;
   last.x=event.clientX;last.y=event.clientY;
   setView(current=>boundMapView(layout,size,{x:current.x-dx/current.zoom,y:current.y-dy/current.zoom,zoom:current.zoom}));
  }}
  onLostPointerCapture={event=>{if(drag.current?.id===event.pointerId)drag.current=null;}}
  style={{touchAction:'none'}}>
 <defs><pattern id="dots" width="25" height="25" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#37402e"/></pattern></defs>
 <rect width={box.width} height={box.height} fill="url(#dots)"/>
 <g transform={`translate(${box.width/2} ${box.height/2}) scale(${view.zoom}) translate(${-view.x} ${-view.y})`}>
 {kinds.map((kind,index)=><g className="map-kind" key={kind}><text x={columns[index]+28} y="104">{kindLabels[kind]}</text>{index>0&&<line x1={columns[index]} y1="75" x2={columns[index]} y2={height-25}/>}</g>)}
 {nodes.map(({artist,x,y,cx,cy})=><line key={'line'+artist.id} x1={cx} y1={cy} x2={x} y2={y} stroke={artist.section==='world'?'#8dba5533':'#a18abe33'}/>)}
 {groups.map(group=><g key={`${group.kind}-${group.section.id}`}><circle cx={group.cx} cy={group.cy} r="31" fill="#17200f" stroke="#93b866"/><text x={group.cx} y={group.cy+5} textAnchor="middle" fill="#d5e8bc" fontSize="14">{group.section.name.slice(0,18)}</text><text className="map-group-count" x={group.cx} y={group.cy+54} textAnchor="middle">{group.members.length} {group.kind==='artist'?'АРТИСТОВ':group.kind==='media'?'МЕДИА':'ПРОЕКТОВ'}</text></g>)}
 {nodes.map(({artist,x,y,labelX,labelY,labelAnchor},index)=><g className="map-entry" key={artist.id}><a data-node="true" className="map-node" href={artist.url} target="_blank" rel="noopener noreferrer" aria-label={`Открыть источник: ${artist.name}`}><circle cx={x} cy={y} r="16" fill="transparent"/><circle cx={x} cy={y} r={index%7===0?10:7} fill="none" stroke={ratingColor(artist.rating,showRatings)} strokeWidth="1.5"/><circle cx={x} cy={y} r={index%7===0?6:3.5} fill={ratingColor(artist.rating,showRatings)}/><text x={labelX} y={labelY} textAnchor={labelAnchor} fill={ratingColor(artist.rating,showRatings)} stroke="#101510" strokeWidth="3" strokeLinejoin="round" paintOrder="stroke" fontSize="10">{artist.name}</text></a>{showLocalAdmin&&<a data-node="true" className="map-entry-edit" href={`${adminUrl}/?edit=${encodeURIComponent(artist.id)}#catalog`} aria-label={`Редактировать ${artist.name}`}><rect x={x-12} y={y-39} width="24" height="24" rx="3"/><Pencil x={x-6} y={y-33} width={12} height={12} aria-hidden="true"/></a>}</g>)}
 </g></svg>
 <div className="map-footer">
  <p className="map-caption">Тактическая карта ИИ-сцены: артисты, медиа и проекты по секторам</p>
  <div className="map-controls">
   <button aria-label="Приблизить" onClick={()=>changeZoom(.25)}><Plus size={18}/></button>
   <span>{Math.round(view.zoom*100)}%</span>
   <button aria-label="Отдалить" onClick={()=>changeZoom(-.25)}><Minus size={18}/></button>
   <button aria-label="Сбросить карту" onClick={()=>{drag.current=null;setView(mapHome(layout));}}><RotateCcw size={16}/></button>
  </div>
 </div></div></div>;
}
