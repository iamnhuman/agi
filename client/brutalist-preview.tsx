import {useEffect, useId, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, ArrowUpRight, Check, Link2, Map as MapIcon, Minus, Pencil, Play, Plus, Scan, X} from 'lucide-react';
import {createArchiveField} from './brutalist-field';
import {initialZoom, maxZoom, minZoom, type FieldMode} from './brutalist-field-layout';
import {cardFromHash, cardHref} from './brutalist-card-link';
import type {AtlasEntry} from './brutalist-prints';
import './brutalist-preview.css';

export function BrutalistAtlas({items, mode, film = false, paused = false, onIndex}: {
  items: AtlasEntry[]; mode: FieldMode; film?: boolean; paused?: boolean; onIndex: () => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const flat = useRef<HTMLCanvasElement>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const sourceLink = useRef<HTMLAnchorElement>(null);
  const synchronizing = useRef(false);
  const returnHash = useRef('');
  const currentId = useRef<string | null>(null);
  const mapId = useId();
  const mapPanel = useRef<HTMLDivElement>(null);
  const field = useRef<ReturnType<typeof createArchiveField> | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [percent, setPercent] = useState(initialZoom * 100);
  const [failed, setFailed] = useState(false);
  const index = selectedId ? items.findIndex(item => item.id === selectedId) : -1;
  const active = items[index];
  const [share, setShare] = useState<{id: string; copied: boolean} | null>(null);
  const copyField = useRef<HTMLInputElement>(null);
  const permalink = active ? cardHref(window.location.href, mode, active.id) : '';

  function reflectSelection(id: string | null) {
    const url = new URL(window.location.href);
    let address = url.href;
    if (id) {
      if (!cardFromHash(url.hash)) returnHash.current = url.hash;
      address = cardHref(url.href, mode, id);
    } else if (cardFromHash(url.hash)?.mode === mode) {
      url.hash = returnHash.current || mode;
      address = url.href;
    }
    if (address === window.location.href) return;
    try { window.history.replaceState(window.history.state, '', address); }
    catch { /* The share link still has the canonical address when history writes are restricted. */ }
  }

  useEffect(() => {
    if (!share || share.id !== selectedId) return;
    if (!share.copied) { copyField.current?.focus(); copyField.current?.select(); return; }
    const timer = window.setTimeout(() => setShare(null), 1800);
    return () => window.clearTimeout(timer);
  }, [share, selectedId]);

  useEffect(() => {
    if (!viewport.current || !canvas.current || !flat.current || !map.current) return;
    const engine = createArchiveField({
      viewport: viewport.current, canvas: canvas.current, flat: flat.current, map: map.current, sourceLink: sourceLink.current,
    }, mode, {select: id => {
      currentId.current = id;
      setSelectedId(id);
      if (!synchronizing.current) reflectSelection(id);
    }, zoom: setPercent, unavailable: () => setFailed(true),
      open: () => actions.current?.querySelector<HTMLElement>('[data-primary]')?.click()});
    field.current = engine;
    const followLocation = () => {
      const card = cardFromHash(window.location.hash);
      synchronizing.current = true;
      if (card?.mode === mode) engine.selectId(card.id);
      else engine.back();
      synchronizing.current = false;
    };
    window.addEventListener('hashchange', followLocation);
    window.addEventListener('popstate', followLocation);
    return () => {
      window.removeEventListener('hashchange', followLocation);
      window.removeEventListener('popstate', followLocation);
      field.current = null;
      engine.dispose();
    };
  }, [mode]);
  useEffect(() => {
    const engine = field.current;
    if (!engine) return;
    const card = cardFromHash(window.location.hash);
    synchronizing.current = true;
    engine.setEntries(items, film);
    if (card?.mode === mode) engine.selectId(card.id);
    synchronizing.current = false;
    reflectSelection(currentId.current);
  }, [items, film, mode]);
  useEffect(() => { field.current?.setPaused(paused); }, [paused, mode]);

  return <div className="br-atlas" data-selected={active ? true : undefined}>
    <div ref={viewport} className="br-atlas__viewport" role="group" tabIndex={0}
      aria-label="Пространственный атлас. Стрелки вверх и вниз выбирают соседнюю карточку по вертикали, влево и вправо листают каталог. Enter открывает запись, плюс и минус меняют масштаб, ноль показывает весь атлас.">
      <canvas ref={canvas} aria-hidden="true"/><canvas ref={flat} hidden aria-hidden="true"/>
      <a ref={sourceLink} className="br-atlas__card-source" hidden={!active} href={active?.href} target="_blank" rel="noopener noreferrer"
        aria-label={active && ('Открыть источник — ' + active.name)} title={active && ('Открыть ' + (active.platform || 'источник') + ' ↗')}>
        <ArrowUpRight size={16} aria-hidden="true"/>
      </a>
    </div>
    {failed && <div className="br-atlas__unavailable">
      <p>Графический просмотр недоступен.</p><button type="button" onClick={onIndex}>Открыть карточки</button>
    </div>}
    <div className="br-atlas__chrome">
      {active && <aside className="br-atlas__record" aria-label="Выбранная запись">
        <span className="br-sr-only" role="status">{[active.name, active.label, active.detail, active.rating].filter(Boolean).join('. ')}</span>
        <div className="br-atlas__actions" ref={actions}>
          {active.onOpen ? <button className="br-atlas__primary" type="button" data-primary onClick={active.onOpen}>
            <Play size={14} fill="currentColor" aria-hidden="true"/>{active.action}
          </button> : <a className="br-atlas__primary" data-primary href={active.href} target="_blank" rel="noopener noreferrer">
            {active.action}<ArrowUpRight size={15} aria-hidden="true"/>
          </a>}
          <a className="br-round" href={permalink} aria-label={'Ссылка на карточку — ' + active.name}
            title={share?.id === active.id && share.copied ? 'Ссылка скопирована' : 'Скопировать ссылку на карточку'}
            onClick={async event => {
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              try { await navigator.clipboard.writeText(permalink); setShare({id: active.id, copied: true}); }
              catch { setShare({id: active.id, copied: false}); }
            }}>
            {share?.id === active.id && share.copied ? <Check size={16}/> : <Link2 size={16}/>}
          </a>
          {active.editHref && <a className="br-round" href={active.editHref} aria-label={'Редактировать ' + active.name} title="Редактировать запись">
            <Pencil size={15} aria-hidden="true"/>
          </a>}
          <div className="br-atlas__steps">
            <button className="br-round" type="button" disabled={index === 0} aria-label="Предыдущая запись" title="Предыдущая запись" onClick={() => field.current?.step(-1)}>
              <ArrowLeft size={16} aria-hidden="true"/>
            </button>
            <span className="br-atlas__position">{index + 1}<i>/</i>{items.length}</span>
            <button className="br-round" type="button" disabled={index === items.length - 1} aria-label="Следующая запись" title="Следующая запись" onClick={() => field.current?.step(1)}>
              <ArrowRight size={16} aria-hidden="true"/>
            </button>
          </div>
          <button className="br-round" type="button" aria-label="Закрыть запись" title="Закрыть запись" onClick={() => {
            field.current?.back(); viewport.current?.focus({preventScroll: true});
          }}><X size={16} aria-hidden="true"/></button>
        </div>
        {share?.id === active.id && (share.copied ? <span className="br-sr-only" role="status">Ссылка скопирована</span> :
          <input className="br-atlas__share-input" ref={copyField} readOnly value={permalink} aria-label="Ссылка на карточку" onFocus={event => event.target.select()}/>)}
      </aside>}
      <div className="br-atlas__dock" role="group" aria-label="Управление масштабом">
        <div className="br-atlas__zoom">
          <button type="button" className="br-round" aria-label="Отдалить" title="Отдалить" disabled={percent <= minZoom * 100}
            onClick={() => field.current?.zoomBy(1 / 1.4)}><Minus size={16}/></button>
          <button type="button" className="br-atlas__percent" aria-label="Вернуть начальный масштаб" title="Вернуть начальный вид" onClick={() => field.current?.home()}>{Math.round(percent)}%</button>
          <button type="button" className="br-round" aria-label="Приблизить" title="Приблизить" disabled={percent >= maxZoom * 100}
            onClick={() => field.current?.zoomBy(1.4)}><Plus size={16}/></button>
        </div>
        <button type="button" className="br-round" aria-label="Показать весь атлас" title="Показать весь атлас (0)" onClick={() => field.current?.overview()}><Scan size={17}/></button>
        <button type="button" className="br-round br-map-toggle" popoverTarget={mapId} aria-label="Мини-карта" title="Мини-карта"><MapIcon size={16}/></button>
        <div ref={mapPanel} popover="auto" id={mapId} className="br-map-popover">
          <button type="button" className="br-atlas__map" aria-label="Перейти к точке на карте. Enter показывает весь атлас" onClick={event => {
            const rect = map.current?.getBoundingClientRect();
            if (!event.detail || !rect?.width || !rect.height) field.current?.overview();
            else field.current?.locate((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
            mapPanel.current?.hidePopover();
          }}><canvas ref={map} width="400" height="220" aria-hidden="true"/></button>
        </div>
      </div>
    </div>
  </div>;
}
