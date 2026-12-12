import {useRef} from 'react';
import {RotateCcw,Search,X} from 'lucide-react';

type Props={
 value:string;
 onChange:(value:string)=>void;
 label?:string;
 placeholder?:string;
 disabled?:boolean;
 onReset?:()=>void;
 resetDisabled?:boolean;
 resetLabel?:string;
};

/** Shared search hardware; only the editable screen lights up on focus. */
export default function ArchiveSearch({value,onChange,label='Поиск записи',placeholder='Поиск',disabled=false,onReset,resetDisabled,resetLabel='Очистить поиск'}:Props){
 const input=useRef<HTMLInputElement>(null);
 const clear=()=>{onChange('');input.current?.focus();};
 return <div className="input-search archive-search" data-disabled={disabled}>
  {value?<button type="button" className="archive-search-icon" aria-label="Очистить поиск" title="Очистить поиск" disabled={disabled} onClick={clear}><X size={18} aria-hidden="true"/></button>:<span className="archive-search-icon" aria-hidden="true"><Search size={18}/></span>}
  <label className="archive-search-field">
   <span className="sr-only">{label}</span>
   <input ref={input} type="search" placeholder={placeholder} value={value} disabled={disabled} onChange={event=>onChange(event.target.value)}/>
  </label>
  <button type="button" className="archive-search-reset" aria-label={resetLabel} title={resetLabel} disabled={disabled||(resetDisabled??!value)} onClick={onReset??clear}><RotateCcw size={18} aria-hidden="true"/></button>
 </div>;
}
