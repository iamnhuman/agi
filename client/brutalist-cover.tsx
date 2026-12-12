import {useEffect, useRef, useState, type ReactNode, type RefObject} from 'react';
import {Orbit, LayoutGrid, Network, Search, SlidersHorizontal, X} from 'lucide-react';
import sigilUrl from './art/brutalist-sigil.webp?inline';
import ribbonUrl from './art/brutalist-sigil-ribbon.webp?inline';
import {BrutalistGraph} from './brutalist-graph';
import {BrutalistIndex} from './brutalist-index';
import {BrutalistAtlas} from './brutalist-preview';
import type {FieldMode} from './brutalist-field-layout';
import type {AtlasEntry} from './brutalist-prints';

export type ArchiveView = 'atlas' | 'index' | 'graph';
export type ViewControls = {view: ArchiveView; onView: (view: ArchiveView) => void};

const marks = {
  sigil: {url: sigilUrl, width: 816, height: 215},
  ribbon: {url: ribbonUrl, width: 816, height: 185},
};

export function ArchiveMark({variant}: {variant: string | null}) {
  const mark = marks[variant === 'ribbon' ? 'ribbon' : 'sigil'];
  return <span className="br-mark" aria-hidden="true"><img src={mark.url} width={mark.width} height={mark.height} alt=""/></span>;
}

type RoomProps = ViewControls & {
  mode: FieldMode; items: AtlasEntry[]; query: string; onQueryChange: (query: string) => void;
  searchRef: RefObject<HTMLInputElement | null>; filters: ReactNode; filterCount: number;
  empty: ReactNode; children: (zoom: ReactNode) => ReactNode; film?: boolean; paused?: boolean; onReset?: () => void;
};

export function BrutalistCover({mode, items, query, onQueryChange, searchRef, view, onView, filters,
  filterCount, empty, film, paused, onReset, children}: RoomProps) {
  const directory = mode === 'artists';
  const room = useRef<HTMLElement>(null);
  const tools = useRef<HTMLElement>(null);
  const filterToggle = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const resultsId = directory ? 'catalog' : 'video-archive';

  useEffect(() => {
    if (!expanded) return;
    const stop = new AbortController();
    document.addEventListener('pointerdown', event => {
      if (!tools.current?.contains(event.target as Node)) setExpanded(false);
    }, {capture: true, signal: stop.signal});
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setExpanded(false);
        filterToggle.current?.focus();
      }
    }, {signal: stop.signal});
    return () => stop.abort();
  }, [expanded]);

  return <section ref={room} id={resultsId} className="br-room" data-view={view} aria-labelledby="br-room-title">
    <header className="br-tools" ref={tools}>
      <div className="br-tools__title">
        <h1 id="br-room-title">{directory ? 'ИИ-сцена' : 'Видеохроника'}</h1>
        <span role="status" aria-label={'Записей в выборке ' + items.length}>{items.length}</span>
      </div>
      <div className="br-tools__controls">
        <div className="br-search-group"><form className="br-search" role="search" aria-label={directory ? 'Поиск по каталогу' : 'Поиск по видеохронике'}
          onSubmit={event => {
            event.preventDefault(); setExpanded(false);
            room.current?.querySelector<HTMLElement>('.br-atlas__viewport, .br-graph__stage, .br-dir-entry, .programme-entry__work')?.focus();
          }}>
          <Search size={17} aria-hidden="true"/>
          <input type="search" ref={searchRef} value={query} aria-controls={resultsId}
            onChange={event => onQueryChange(event.target.value)}
            placeholder={directory ? 'Имя, ссылка или тег' : 'Название или площадка'}
            aria-label={directory ? 'Имя, ссылка или тег' : 'Название работы или площадка'}/>
          {query && <button type="button" aria-label="Очистить поиск" onClick={() => {
            onQueryChange(''); searchRef.current?.focus();
          }}><X size={15} aria-hidden="true"/></button>}
        </form>
        <button type="button" ref={filterToggle} className="br-tools__filter" title="Фильтры" aria-controls="br-room-filters"
          aria-label={'Фильтры' + (filterCount ? ', выбрано ' + filterCount : '')} aria-expanded={expanded}
          onClick={() => setExpanded(value => !value)}>
          <SlidersHorizontal size={17} aria-hidden="true"/>{filterCount > 0 && <b>{filterCount}</b>}
        </button>
        </div>
        <div className="br-views" role="group" aria-label="Вид архива">
          <button type="button" aria-label="Атлас" title="Атлас" aria-pressed={view === 'atlas'} onClick={() => {setExpanded(false); onView('atlas');}}>
            <Orbit size={17} aria-hidden="true"/><span>Атлас</span>
          </button>
          <button type="button" aria-label="Карточки" title="Карточки" aria-pressed={view === 'index'} onClick={() => {setExpanded(false); onView('index');}}>
            <LayoutGrid size={16} aria-hidden="true"/><span>Карточки</span>
          </button>
          <button type="button" aria-label="Граф" title="Граф" aria-pressed={view === 'graph'} onClick={() => {setExpanded(false); onView('graph');}}>
            <Network size={16} aria-hidden="true"/><span>Граф</span>
          </button>
        </div>
      </div>
      <div className="br-filters" id="br-room-filters" hidden={!expanded}>
        {filters}
        {onReset && <button className="br-filter-reset" type="button" onClick={() => {
          setExpanded(false); onReset();
        }}><X size={14}/>Сбросить</button>}
      </div>
    </header>
    {!items.length ? <div className="br-room__empty">{empty}</div> : view === 'atlas'
      ? <BrutalistAtlas mode={mode} items={items} film={film} paused={paused} onIndex={() => onView('index')}/>
      : view === 'graph' ? <BrutalistGraph mode={mode} items={items} film={film} paused={paused}/>
      : <BrutalistIndex mode={mode}>{children}</BrutalistIndex>}
  </section>;
}
