import {ChevronDown,ChevronLeft,ChevronRight} from 'lucide-react';
import {DropdownMenu} from 'radix-ui';
import {getCatalogPage,type CatalogPage,type CatalogPageSelection} from '@/lib/catalog-pagination';

export function CabinetShell({recessed=false,cornerPlates=false}:{recessed?:boolean;cornerPlates?:boolean}={}){
 return <div className={recessed?'cabinet-shell cabinet-shell--recessed':'cabinet-shell'} aria-hidden="true">
  {cornerPlates&&<>
   <span className="cabinet-corner"/>
   <span className="cabinet-corner cabinet-corner--right"/>
   <span className="cabinet-corner cabinet-corner--bottom"/>
   <span className="cabinet-corner cabinet-corner--right cabinet-corner--bottom"/>
  </>}
 </div>;
}

function ReadoutSlot({value,measure,className=''}:{value:string|number;measure:string;className?:string}){
 return <span className={className?`catalog-readout-slot ${className}`:'catalog-readout-slot'} data-measure={measure}><span>{value}</span></span>;
}

export function CatalogMarquee({pagination,catalogSize,onPageChange,lockPages=false}:{pagination:CatalogPage;catalogSize:number;onPageChange:(page:CatalogPageSelection)=>void;lockPages?:boolean}){
 const {page,pageCount,start,end,total}=pagination;
 const fill=total?end/total*100:0;
 const range=end-start>1?`${start+1}–${end}`:String(end);
 const lastPage=getCatalogPage(catalogSize,Number.MAX_SAFE_INTEGER);
 const rangeMeasure=catalogSize>1?`${lastPage.start+1}–${catalogSize}`:String(catalogSize);
 const pageMeasure=String(lastPage.pageCount);
 const paginationEnabled=page!=='all';
 const pageNumber=page==='all'?1:page;
 return <div className="catalog-marquee">
  <div className="catalog-marquee-title">
   <svg className="catalog-plaque-emblem" aria-hidden="true" viewBox="0 0 32 32" fill="none">
    <path d="M4 7h17l7 7v14H4Z" fill="#26343b" stroke="#97a4a8"/>
    <path d="M6 3h15v7h7v14" stroke="#d1d8d2" strokeWidth="2"/>
    <path d="M8 16h16M8 21h16" stroke="#6b7d85"/>
    <path d="M8 11v13" stroke="#c66a46" strokeWidth="3"/>
   </svg><h2>КАТАЛОГ</h2>
  </div>
  <div className="catalog-marquee-cooling" aria-hidden="true"><i/><i/><i/><i/><i/></div>
  <div className="catalog-marquee-actions">
   <nav className="catalog-pagination" aria-label="Страницы каталога" inert={!paginationEnabled}>
    <button type="button" className="catalog-page-step" aria-label="Предыдущая страница" disabled={pageNumber===1} onClick={()=>onPageChange(pageNumber-1)}><ChevronLeft size={16} aria-hidden="true"/></button>
    <DropdownMenu.Root modal={false}>
     <DropdownMenu.Trigger className="catalog-page-trigger" disabled={pageCount===1} aria-label={`Выбрать страницу каталога, ${pageNumber} из ${pageCount}`}>
      <span><span className="catalog-page-prefix">Стр. </span><ReadoutSlot value={pageNumber} measure={pageMeasure}/><span className="catalog-page-divider">/</span><ReadoutSlot value={pageCount} measure={pageMeasure}/></span><ChevronDown size={13} aria-hidden="true"/>
     </DropdownMenu.Trigger>
     {paginationEnabled&&<DropdownMenu.Portal>
      <DropdownMenu.Content className="catalog-page-menu" align="center" sideOffset={8} collisionPadding={10}>
       <DropdownMenu.RadioGroup value={String(pageNumber)} onValueChange={value=>onPageChange(Number(value))}>
        {Array.from({length:pageCount},(_,index)=><DropdownMenu.RadioItem key={index+1} className="catalog-page-option" value={String(index+1)}>Стр. {index+1}</DropdownMenu.RadioItem>)}
       </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
     </DropdownMenu.Portal>}
    </DropdownMenu.Root>
    <button type="button" className="catalog-page-step" aria-label="Следующая страница" disabled={pageNumber===pageCount} onClick={()=>onPageChange(pageNumber+1)}><ChevronRight size={16} aria-hidden="true"/></button>
   </nav>
   <div className="catalog-marquee-count">
    <div className="catalog-count-readout" role="status" aria-atomic="true">
     <svg className="catalog-capacity" aria-hidden="true" viewBox="0 0 50 32" fill="none">
      <path d="M5 26a20 20 0 0 1 40 0" stroke="#02070b" strokeWidth="7"/>
      <path d="M5 26a20 20 0 0 1 40 0" stroke="#3c4e55" strokeWidth="4" pathLength="100"/>
      <path d="M5 26a20 20 0 0 1 40 0" stroke="#d2b474" strokeWidth="4" pathLength="100" strokeDasharray={`${fill} 100`}/>
      <path d="M25 26 10 26" stroke="#d06b4b" strokeWidth="2" transform={`rotate(${fill*1.8} 25 26)`}/>
      <circle cx="25" cy="26" r="3" fill="#adb8b8"/>
     </svg>
     <span>ПОКАЗАНО</span><strong>
      <ReadoutSlot value={range} measure={rangeMeasure}/>
      <ReadoutSlot className="catalog-count-total" value={total?` / ${total}`:''} measure={catalogSize?` / ${catalogSize}`:''}/>
     </strong>
    </div>
    <button type="button" className="catalog-pagination-toggle" role="switch" aria-checked={paginationEnabled} disabled={lockPages}
     onClick={()=>onPageChange(paginationEnabled?'all':1)}>
     Страницы <span className="catalog-pagination-track" aria-hidden="true"/>
    </button>
   </div>
  </div>
 </div>;
}
