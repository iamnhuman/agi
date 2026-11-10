import type {CSSProperties} from 'react';
import {materialHash} from './card-material';

const chassis=['tape','radar','recorder','switchboard'] as const;
export function dossierChassis(id:string){return chassis[materialHash(id,0x5a29c817)%chassis.length];}

function Bolt({x,y}:{x:number;y:number}){
 return <g transform={`translate(${x} ${y})`}><circle r="3" fill="#080c0d"/><circle r="2" fill="#969b89"/><path d="m-1.2 1.2 2.4-2.4" stroke="#242b29" strokeWidth="1.2"/></g>;
}

/** A machined, three-spoke reel. All repeated SVGs are self-contained, without IDs. */
export function ReelWheel({x,y,r,reverse=false}:{x:number;y:number;r:number;reverse?:boolean}){
 return <g transform={`translate(${x} ${y})`}>
  <circle r={r+3} fill="#040808" stroke="#5e675f" strokeWidth="2"/>
  <circle r={r} fill="#292e2a" stroke="#9d9e88" strokeWidth="1.5"/>
  <circle r={r-4} fill="none" stroke="#090d0c" strokeWidth="4"/>
  <g className={`hardware-reel${reverse?' hardware-reel--reverse':''}`}>
   {[0,120,240].map(angle=><g key={angle} transform={`rotate(${angle})`}>
    <path d={`M-3 -4 -${r*.59} -${r*.58} -${r*.29} -${r*.81} 4 -7Z`} fill="#141b19" stroke="#808776" strokeWidth="1"/>
    <path d={`M-3 -4 -${r*.59} -${r*.58}`} fill="none" stroke="#b8bd9e"/>
    <path d={`M2 -${r-1}h4v3H2z`} fill="#e9c879"/>
   </g>)}
  </g>
  <circle r="5" fill="#090e0c" stroke="#b9bda6" strokeWidth="1.5"/><circle r="1.5" fill="#d6d7bb"/>
 </g>;
}

function Lamps({x,y,seed,vertical=false}:{x:number;y:number;seed:number;vertical?:boolean}){
 return <g transform={`translate(${x} ${y})`}>
  {Array.from({length:8},(_,i)=><rect key={i} className="hardware-lamp" data-lit={(seed>>>i)&1}
   style={{'--lamp-phase':`${i*-.13}s`} as CSSProperties}
   x={vertical?0:i*7} y={vertical?i*7:0} width={vertical?5:4} height={vertical?4:3}/>) }
 </g>;
}

function TapeDeck({seed}:{seed:number}){
 return <>
  <path d="M9 14h153v54H9z" fill="#090e0c" stroke="#656b5b"/>
  <path className="hardware-tape" d="M45 20h79l25 40H20Z" fill="none" stroke="#b19a62" strokeWidth="2"/>
  <ReelWheel x={47} y={39} r={24}/><ReelWheel x={123} y={39} r={24} reverse/>
  <path d="M72 55h27v12H72z" fill="#5c6559" stroke="#171d18"/>
  <path d="M76 58h19v4H76z" fill="#161c17"/>
  <path d="M170 14h58v54h-58z" fill="#151a16" stroke="#555d51"/>
  <path d="M177 20h44v25h-44z" fill="#d0c198"/>
  <path d="M181 39a18 18 0 0 1 36 0M182 38h34" fill="none" stroke="#3a382b"/>
  <g transform="translate(199 40)"><path className="hardware-needle" d="M0 0-9-15" stroke="#963b26" strokeWidth="2"/></g>
  <Lamps x={175} y={54} seed={seed}/>
  <path d="M175 62h47" stroke="#53614c" strokeDasharray="2 3"/>
 </>;
}

function RadarDeck({seed}:{seed:number}){
 return <>
  <path d="M10 10h78v62H10z" fill="#303b31" stroke="#909680"/>
  <circle cx="49" cy="41" r="29" fill="#020b08" stroke="#a9b398" strokeWidth="2"/>
  <g stroke="#344d35" fill="none"><circle cx="49" cy="41" r="22"/><circle cx="49" cy="41" r="12"/><path d="M22 41h54M49 14v54"/></g>
  <g transform="translate(49 41)"><g className="hardware-radar-sweep"><path d="M0 0V-25A25 25 0 0 1 19-16Z" fill="#96b767" opacity=".22"/><path d="M0 0V-25" stroke="#bacb85"/></g></g>
  <path className="hardware-target" d="M38 26h4v4h-4zM60 48h3v3h-3z"/>
  <path d="M97 14h131v31H97z" fill="#080e0d" stroke="#5e7063"/>
  <path d="M101 30h123M111 18v23M136 18v23M161 18v23M186 18v23M211 18v23" stroke="#24392b"/>
  <path className="hardware-trace" d="M101 31h14v-6h7v11h9v-17h5v11h18v6h11V23h7v9h13v-8h12v10h14v-6h13" fill="none" stroke="#c1cc8e" strokeWidth="1.5"/>
  <Lamps x={99} y={54} seed={seed}/>
  <path d="M99 63h56" stroke="#626c52" strokeDasharray="3 3"/>
  {[176,207].map((x,i)=><g key={x} transform={`translate(${x} 59)`}><circle r="11" fill="#111b14" stroke="#8b9476"/><circle r="7" fill="#424b38" stroke="#080e09"/><path className="hardware-needle" d={`M0 0 ${i?4:-4} -6`} stroke="#f0d48d" strokeWidth="2"/></g>)}
 </>;
}

function RecorderDeck({seed}:{seed:number}){
 return <>
  <path d="M9 12h148v58H9z" fill="#131916" stroke="#6d7864"/>
  <svg x="17" y="20" width="132" height="42" viewBox="0 0 132 42" overflow="hidden">
   <path d="M0 0h132v42H0z" fill="#b1ad88"/>
   <g className="hardware-paper">
    {Array.from({length:15},(_,i)=><path key={i} d={`M${i*12} 0v42`} stroke="#787c5d" strokeWidth=".6"/>)}
    <path d="M0 8h180M0 21h180M0 34h180" stroke="#787c5d" strokeWidth=".6"/>
    <path d="M0 22h6l3-4 3 9 3-6h12l3-13 3 27 3-13h18l3-8 3 15 3-7h15l3-15 3 28 3-13h18l3-4 3 9 3-6h12l3-13 3 27 3-13h18l3-8 3 15 3-7h15l3-15 3 28 3-13" fill="none" stroke="#672b1d" strokeWidth="1.5"/>
   </g>
  </svg>
  <path d="M13 16h140M13 66h140" stroke="#c0c5ac" strokeWidth="3"/>
  <g className="hardware-stylus"><path d="M116 13v22l-10 7" stroke="#121912" strokeWidth="5" fill="none"/><path d="M115 13v22l-9 7" stroke="#d2d0ac" strokeWidth="2" fill="none"/><circle cx="116" cy="15" r="3" fill="#4a5143"/></g>
  <path d="M165 12h63v58h-63z" fill="#282c25" stroke="#626a58"/>
  <Lamps x={170} y={19} seed={seed}/>
  {[178,199,220].map((x,i)=><g key={x}><rect x={x-4} y="29" width="8" height="32" fill="#090e0a" stroke="#4c5743"/><g className="hardware-fader" style={{'--fader-step':`${i*-.4}s`} as CSSProperties}><path d={`M${x-6} ${39+i*4}h12v7h-12z`} fill="#80886d" stroke="#171e13"/><path d={`M${x-5} ${42+i*4}h10`} stroke="#d6d4a6"/></g></g>)}
 </>;
}

function SwitchDeck({seed}:{seed:number}){
 return <>
  <path d="M10 13h92v55H10z" fill="#090e0c" stroke="#7e8066"/>
  {Array.from({length:3},(_,row)=><g key={row} transform={`translate(16 ${19+row*15})`}>
   <path d="M0 0h79v9H0z" fill="#151d14"/>
   {Array.from({length:11},(_,i)=><rect className="hardware-lamp" data-lit={i<4+((seed>>>(row*4))%7)?1:0} style={{'--lamp-phase':`${(i+row)*-.12}s`} as CSSProperties} key={i} x={3+i*7} y="2" width="4" height="5"/>)}
  </g>)}
  {[120,144,168,192,216].map((x,i)=><g key={x} transform={`translate(${x} 0)`}>
   <path d="M-7 15h14v34H-7z" fill="#101713" stroke="#59604e"/>
   <circle cy="37" r="4" fill="#777d68"/>
   <g className="hardware-switch" style={{'--switch-phase':`${i*65}ms`} as CSSProperties}>
    <path d="M-2 37v-14h4v14" fill="#aeb49c" stroke="#1b231b"/>
    <path d="M-5 17h10v8H-5z" fill={i%2?'#7a3024':'#777c65'} stroke="#11180f"/><path d="M-4 18h8" stroke="#c8c6a5"/>
   </g>
   <rect className="hardware-lamp" data-lit={(seed>>>i)&1} x="-3" y="55" width="6" height="4"/>
   <path d="M-5 63H5" stroke="#646a52"/>
  </g>)}
 </>;
}

export function DossierMachine({id}:{id:string}){
 const seed=materialHash(id),model=dossierChassis(id);
 return <span className="dossier-machine" data-machine={model} aria-hidden="true">
  <svg viewBox="0 0 240 82" fill="none">
   <path className="hardware-case" d="M8 2h224l6 6v64l-8 8H10l-8-8V8Z"/>
   <path d="M9 4h222l5 5M4 9v61l8 8" stroke="#abb09a"/><path d="M237 11v61l-7 7H12" stroke="#040908" strokeWidth="2"/>
   {model==='tape'?<TapeDeck seed={seed}/>:model==='radar'?<RadarDeck seed={seed}/>:model==='recorder'?<RecorderDeck seed={seed}/>:<SwitchDeck seed={seed}/>}
   {[[7,9],[233,9],[7,73],[233,73]].map(([x,y])=><Bolt key={`${x}-${y}`} x={x} y={y}/>)}
  </svg>
 </span>;
}

export function DossierCasework(){
 return <span className="dossier-casework" aria-hidden="true"><i className="case-crown"/><i className="case-shoulder case-shoulder--left"/><i className="case-shoulder case-shoulder--right"/><i className="case-spine"/><i className="case-foot"/></span>;
}

export function TransportWing({right=false}:{right?:boolean}){
 return <div className={`transport-wing${right?' transport-wing--right':''}`}>
  <svg viewBox="0 0 300 176" fill="none" aria-hidden="true">
   <path d="M10 5h275l10 10v146l-10 10H10l-6-8V13Z" fill="#303632" stroke="#8b9281" strokeWidth="2"/>
   <path d="M18 14h259v114H18z" fill="#080d0c" stroke="#525d52"/>
   <path d="M23 19h249v104H23z" stroke="#202d24"/>
   <path className="hardware-tape" d="M77 28h139l39 80H42Z" stroke="#9c7b40" strokeWidth="3"/>
   <path className="transport-perforation" d="M77 28h139l39 80H42Z" stroke="#e1bc6a" strokeWidth="2" strokeDasharray="2 7"/>
   <ReelWheel x={80} y={68} r={42}/><ReelWheel x={216} y={68} r={37} reverse/>
   <path d="M128 85h39v35h-39z" fill="#485346" stroke="#a8ae91"/>
   <path d="M134 90h27v22h-27z" fill="#111a13"/>
   <path className="transport-head" d="M138 94h19v3h-19zM138 100h19v3h-19zM138 106h19v3h-19z" fill="#d9c07b"/>
   <path d="M19 138h189v21H19z" fill="#080e0c" stroke="#56604e"/>
   <path d="M23 149h181" stroke="#3a4a31"/>
   <path className="transport-wave" d="M24 149h8v-4h5v9h5v-14h4v9h8v-5h4v10h6v-11h4v6h10v-7h5v12h4v-5h9v-10h4v16h5v-6h8v-5h5v9h5v-14h4v9h8v-5h4v10h6v-11h4v6h10v-7h5v12h4v-5h9v-10h4v16h5v-6h8" stroke="#b6c77c" strokeWidth="2"/>
   {Array.from({length:5},(_,i)=><rect key={i} className="transport-level" x={222+i*11} y="142" width="6" height="14" fill={i===4?'#bb4729':'#b19d53'} style={{'--level-phase':`${i*-.27}s`} as CSSProperties}/>)}
   {[[11,12],[287,12],[11,163],[287,163]].map(([x,y])=><Bolt key={`${x}-${y}`} x={x} y={y}/>)}
  </svg>
 </div>;
}
