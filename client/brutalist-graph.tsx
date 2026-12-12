import {useEffect, useMemo, useRef, useState, type CSSProperties} from 'react';
import {ArrowRight, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Minus, Pause, Pencil, Play, Plus, Scan, X} from 'lucide-react';
import type {FieldMode} from './brutalist-field-layout';
import type {AtlasEntry} from './brutalist-prints';
import {buildGraph, facetNames, formNames, type Facet, type Form} from './brutalist-graph-model';
import {mountGraph} from './brutalist-graph-stage';
import {CardPermalink, PosterTitle} from './brutalist-poster';
import {fitVideoCover} from './brutalist-video-crop';
import './brutalist-graph.css';

const facets: Record<FieldMode, Facet[]> = {artists: ['rating','platform','label','region'], screenings:['platform','year','region']};

function GraphPortrait({item, film}: {item: AtlasEntry; film: boolean}) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = [item.image,item.fallbackImage].find(url => url && !failed.includes(url));
  return <span className="br-graph-record__image" data-film={film || undefined} aria-hidden="true">
    {src ? <img key={src} src={src} alt="" referrerPolicy="no-referrer"
      crossOrigin={item.trimBars && src.startsWith('https://i.ytimg.com/') ? 'anonymous' : undefined}
      onLoad={event => {if (item.trimBars) fitVideoCover(event.currentTarget);}}
      onError={() => setFailed(list => [...list,src])}/> : Array.from(item.name)[0]}
  </span>;
}

export function BrutalistGraph({items, mode, paused = false, film = false}: {
  items: AtlasEntry[]; mode: FieldMode; paused?: boolean; film?: boolean;
}) {
  const [facet,setFacet] = useState<Facet>(facets[mode][0]);
  const [activeGroup,setGroup] = useState<string | null>(null);
  const [id,setId] = useState<string | null>(null);
  const [playing,setPlaying] = useState(true);
  const [form,setForm] = useState<Form>(0);
  const stage = useRef<HTMLDivElement>(null), surface = useRef<HTMLCanvasElement>(null), overlay = useRef<HTMLCanvasElement>(null);
  const record = useRef<HTMLElement>(null);
  const engine = useRef<ReturnType<typeof mountGraph> | null>(null);
  const graph = useMemo(() => buildGraph(items,facet),[items,facet]);
  const group = graph.groups.findIndex(g => g.name === activeGroup);
  const index = items.findIndex(item => item.id === id);
  const entry = items[index];

  function toggleGroup(name: string) {
    setGroup(value => value === name ? null : name); setId(null);
  }
  useEffect(() => {
    if (!stage.current || !surface.current || !overlay.current) return;
    const e = mountGraph(stage.current,surface.current,overlay.current,{
      select:setId, group:toggleGroup, form:setForm, toggleMotion:() => setPlaying(v => !v),
      open:() => record.current?.querySelector<HTMLElement>('[data-primary]')?.click(),
    });
    engine.current=e;
    return () => {e.dispose();engine.current=null;};
  },[]);
  useEffect(() => {
    setId(current => items.length === 1 ? items[0].id : items.some(item => item.id === current) ? current : null);
  },[items]);
  useEffect(() => {engine.current?.setModel(graph,items);},[graph,items]);
  useEffect(() => {engine.current?.setFilm(film);},[film]);
  useEffect(() => {engine.current?.setSelection(index,group);},[graph,index,group]);
  useEffect(() => {engine.current?.setMotion(playing,paused);},[playing,paused]);

  return <div className="br-graph" data-pinned={entry ? true : undefined}>
    <div className="br-graph__stage" ref={stage} tabIndex={0} role="group"
      aria-label="Граф записей архива. Перетаскивание вращает граф, колесо меняет масштаб. Стрелки вверх и вниз выбирают соседний узел по вертикали, влево и вправо листают записи. Enter открывает запись.">
      <canvas ref={surface} aria-hidden="true"/><canvas ref={overlay} aria-hidden="true"/>
    </div>
    <div className="br-graph__facets">
      <div className="br-graph__axes">
        <label className="br-graph__select"><select aria-label="Группировать записи по" value={facet}
          onChange={e => {setFacet(e.target.value as Facet);setGroup(null);}}>
          {facets[mode].map(f => <option key={f} value={f}>{facetNames[f]}</option>)}
        </select><ChevronDown size={13} aria-hidden="true"/></label>
        <ArrowRight size={14} aria-hidden="true"/><span>{facetNames[graph.targetFacet]}</span>
      </div>
      <div className="br-graph__legend" role="group" aria-label="Выделить группу">
        {graph.groups.map((g,i) => <button key={g.name} type="button" aria-pressed={i===group}
          style={{'--br-hub':g.color} as CSSProperties} onClick={() => toggleGroup(g.name)}>
          <i aria-hidden="true"/>{g.name}<small>{g.count}</small>
        </button>)}
      </div>
    </div>
    <div className="br-graph__bottom">
      <div className="br-graph__explore">
      {entry && <aside ref={record} className="br-graph-record" aria-label="Выбранная запись">
        <GraphPortrait key={entry.id + entry.image} item={entry} film={film}/>
        <div className="br-graph-record__body">
          <span className="br-graph-record__meta">{[entry.label, entry.rating,entry.region].filter(Boolean).join(' · ')}</span>
          <PosterTitle name={entry.name}/>
          <div className="br-graph-record__links">
            {entry.onOpen ? <button data-primary type="button" onClick={entry.onOpen}><Play size={12}/>{entry.action}</button> :
              <a data-primary href={entry.href} target="_blank" rel="noopener noreferrer">{entry.action}<ArrowUpRight size={13}/></a>}
            {entry.onOpen && <a href={entry.href} target="_blank" rel="noopener noreferrer" aria-label={'Источник — '+entry.name}><ArrowUpRight size={14}/></a>}
            <CardPermalink mode={mode} id={entry.id} name={entry.name}/>
            {entry.editHref && <a href={entry.editHref} aria-label={'Редактировать '+entry.name}><Pencil size={12}/></a>}
          </div>
        </div>
        <div className="br-graph-record__nav">
          <button type="button" aria-label="Закрыть запись" title="Закрыть запись" onClick={() => {setId(null);stage.current?.focus();}}><X size={14}/></button>
          <span><button type="button" aria-label="Предыдущая запись" title="Предыдущая запись" onClick={() => engine.current?.step(-1)}><ChevronLeft size={15}/></button>
          <button type="button" aria-label="Следующая запись" title="Следующая запись" onClick={() => engine.current?.step(1)}><ChevronRight size={15}/></button></span>
        </div>
      </aside>}
        <div className="br-graph__forms" role="group" aria-label="Форма графа">
          {formNames.map((name,i) => <button key={name} type="button" aria-pressed={form===i}
            onClick={() => engine.current?.showForm(i as Form)}>{name}</button>)}
        </div>
      </div>
      <div className="br-graph__dock br-atlas__dock" role="group" aria-label="Управление графом">
        <button type="button" className="br-round" aria-label={playing ? 'Приостановить движение' : 'Возобновить движение'}
          title={playing ? 'Приостановить движение' : 'Возобновить движение'} onClick={() => setPlaying(v => !v)}>
          {playing ? <Pause size={15}/> : <Play size={15}/>}</button>
        <button type="button" className="br-round" aria-label="Отдалить граф" title="Отдалить" onClick={() => engine.current?.zoomBy(.78)}><Minus size={16}/></button>
        <button type="button" className="br-round" aria-label="Приблизить граф" title="Приблизить" onClick={() => engine.current?.zoomBy(1.28)}><Plus size={16}/></button>
        <button type="button" className="br-round" aria-label="Вернуть начальный ракурс" title="Вернуть начальный ракурс" onClick={() => engine.current?.reset()}><Scan size={16}/></button>
      </div>
    </div>
    <span className="br-sr-only" role="status">{entry ? [entry.name,entry.label,entry.detail].join('. ') : ''}</span>
  </div>;
}
