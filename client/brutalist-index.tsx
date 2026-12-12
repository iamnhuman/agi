import {useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode} from 'react';
import {Minus, Plus} from 'lucide-react';
import {clamp, type FieldMode} from './brutalist-field-layout';
import {indexLayout} from './brutalist-poster-layout';
import './brutalist-index.css';

const grids = '.br-dir-index, .programme-month__works';
const cards = '.br-dir-entry, .programme-entry__work';
const storageKey = 'iizm.brutalist.index.column-offset.v2';

function readOffset() {
  try {
    const stored = Number(localStorage.getItem(storageKey));
    return Number.isInteger(stored) ? clamp(stored, -24, 24) : 0;
  } catch { return 0; }
}

type Pivot = {element: Element; fraction: number; y: number};
type Coords = {x: number; y: number};

export function BrutalistIndex({mode, children}: {mode: FieldMode; children: (zoom: ReactNode) => ReactNode}) {
  const root = useRef<HTMLDivElement>(null);
  const pivot = useRef<Pivot | null>(null);
  const [layout, setLayout] = useState<{base: number; max: number} | null>(null);
  const [offset, setOffset] = useState(readOffset);
  const columns = layout ? clamp(layout.base + offset, 1, layout.max) : 0;
  const current = useRef(columns);
  useLayoutEffect(() => { current.current = columns; }, [columns]);

  useLayoutEffect(() => {
    const host = root.current!;
    const measure = () => {
      const grid = host.querySelector(grids);
      if (!grid) return;
      const width = grid.getBoundingClientRect().width;
      if (!width) return;
      const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const artist = mode === 'artists';
      const next = indexLayout(width, gap, rem * (artist ? 7 : 5.75), matchMedia('(max-width:580px)').matches);
      setLayout(old => old?.base === next.base && old.max === next.max ? old : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [mode]);

  const resize = useCallback((desired: number, point?: Coords) => {
    if (!layout) return;
    const next = clamp(desired, 1, layout.max);
    if (current.current === next) return;
    if (point) {
      const element = document.elementFromPoint(point.x, point.y)?.closest('.br-dir-frame, .programme-entry');
      if (element && root.current?.contains(element)) {
        const rect = element.getBoundingClientRect();
        pivot.current = {element, fraction: clamp((point.y - rect.top) / rect.height, 0, 1), y: point.y};
      }
    }
    current.current = next;
    const delta = next - layout.base;
    setOffset(delta);
    try { localStorage.setItem(storageKey, String(delta)); } catch { /* Session state still works. */ }
  }, [layout]);

  useLayoutEffect(() => {
    const anchor = pivot.current;
    pivot.current = null;
    if (!anchor?.element.isConnected) return;
    const rect = anchor.element.getBoundingClientRect();
    window.scrollBy({top: rect.top + rect.height * anchor.fraction - anchor.y, behavior: 'instant'});
  }, [columns]);

  useEffect(() => {
    const host = root.current!;
    const listeners = new AbortController();
    const options = {signal: listeners.signal, passive: false};
    const onGrid = (target: EventTarget | null) => target instanceof Element && !!target.closest(grids);
    let wheelDelta = 0, lastWheel = -Infinity;
    let pinch: {span: number; columns: number} | null = null;
    let gestureColumns = 0;
    function wheel(event: WheelEvent) {
      if (!(event.ctrlKey || event.metaKey) || !onGrid(event.target) || !event.deltaY) return;
      event.preventDefault();
      if (pinch || gestureColumns) return;
      if (event.timeStamp - lastWheel > 180 || Math.sign(event.deltaY) !== Math.sign(wheelDelta)) wheelDelta = 0;
      lastWheel = event.timeStamp;
      wheelDelta += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? host.clientHeight : 1);
      if (Math.abs(wheelDelta) < 22) return;
      resize(current.current + Math.sign(wheelDelta), {x: event.clientX, y: event.clientY});
      wheelDelta = 0;
    }
    const span = (a: Touch, b: Touch) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    function touch(event: TouchEvent) {
      if (event.touches.length !== 2 || !onGrid(event.target)) { pinch = null; return; }
      const [a, b] = event.touches;
      const distance = span(a, b);
      if (!distance || !current.current) return;
      if (event.cancelable) event.preventDefault();
      pinch ??= {span: distance, columns: current.current};
      resize(Math.round(pinch.columns * pinch.span / distance), {x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2});
    }
    // Desktop Safari reports trackpad pinches as gesture events.
    function gesture(event: Event) {
      if (!onGrid(event.target)) return;
      event.preventDefault();
      if (event.type === 'gestureend') { gestureColumns = 0; return; }
      if (pinch) return;
      const e = event as Event & {scale: number; clientX: number; clientY: number};
      if (event.type === 'gesturestart') gestureColumns = current.current;
      if (gestureColumns && e.scale > 0) resize(Math.round(gestureColumns / e.scale), {x: e.clientX, y: e.clientY});
    }
    host.addEventListener('wheel', wheel, options);
    for (const name of ['touchstart','touchmove','touchend','touchcancel'] as const) host.addEventListener(name, touch, options);
    for (const name of ['gesturestart','gesturechange','gestureend']) host.addEventListener(name, gesture, options);
    document.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) return;
      const target = event.target;
      const viewButton = target instanceof Element && host.closest('.br-room')?.contains(target) &&
        target.closest('.br-views button[aria-pressed="true"]');
      if (target !== document.body && target !== document.documentElement && !viewButton) return;
      if (document.querySelector('dialog[open]')) return;
      const pointed = host.querySelector<HTMLElement>('.br-dir-entry:hover, .programme-entry:hover .programme-entry__work');
      const visible = pointed ?? Array.from(host.querySelectorAll<HTMLElement>(cards)).find(card => {
        const rect = card.getBoundingClientRect();
        return rect.bottom > 80 && rect.top < window.innerHeight;
      });
      if (visible) { event.preventDefault(); visible.focus({preventScroll: true}); }
    }, {signal: listeners.signal});
    return () => listeners.abort();
  }, [resize]);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !columns) return;
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.matches(cards)) return;
    const all = Array.from(root.current!.querySelectorAll(grids));
    const grid = target.closest(grids)!;
    const entries = Array.from(grid.querySelectorAll<HTMLElement>(cards));
    const index = entries.indexOf(target);
    const row = Math.floor(index / columns);
    let next: HTMLElement | undefined;
    switch (event.key) {
      case '+': case '=': resize(columns - 1); break;
      case '-': resize(columns + 1); break;
      case 'ArrowLeft': case 'ArrowRight': {
        const ordered = Array.from(root.current!.querySelectorAll<HTMLElement>(cards));
        next = ordered[ordered.indexOf(target) + (event.key === 'ArrowLeft' ? -1 : 1)];
        break;
      }
      case 'ArrowUp': case 'ArrowDown': {
        const direction = event.key === 'ArrowUp' ? -1 : 1;
        if (row + direction >= 0 && (row + direction) * columns < entries.length) {
          next = entries[Math.min(index + direction * columns, entries.length - 1)];
        } else {
          const adjacent = all[all.indexOf(grid) + direction]?.querySelectorAll<HTMLElement>(cards);
          if (adjacent?.length) {
            const start = direction > 0 ? 0 : Math.floor((adjacent.length - 1) / columns) * columns;
            next = adjacent[Math.min(start + index % columns, adjacent.length - 1)];
          }
        }
        break;
      }
      default: return;
    }
    event.preventDefault();
    if (next) { next.focus({preventScroll: true}); next.scrollIntoView({block: 'nearest', inline: 'nearest'}); }
  }

  const zoom = <div className="br-index-zoom" role="group" aria-label="Размер карточек">
    <button type="button" aria-label="Уменьшить карточки" title="Уменьшить карточки" disabled={!layout || columns >= layout.max}
      onClick={() => resize(columns + 1)}><Minus size={16} aria-hidden="true"/></button>
    <button type="button" aria-label="Вернуть исходный размер карточек" title="Вернуть исходный размер"
      onClick={() => layout && resize(layout.base)}><span role="status">{columns ? columns + ' в ряд' : 'Авто'}</span></button>
    <button type="button" aria-label="Увеличить карточки" title="Увеличить карточки" disabled={columns <= 1}
      onClick={() => resize(columns - 1)}><Plus size={16} aria-hidden="true"/></button>
  </div>;
  return <div ref={root} className="br-index" data-sized={columns || undefined} onKeyDown={navigate}
    style={columns ? {'--br-index-columns': columns} as CSSProperties : undefined}>{children(zoom)}</div>;
}
