import type {FieldMode} from './brutalist-field-layout';

export function cardHash(mode: FieldMode, id: string) {
  return '#' + mode + '/' + encodeURIComponent(id);
}

export function cardFromHash(hash: string) {
  const match = /^#(artists|screenings)\/([^/]+)$/.exec(hash);
  if (!match) return null;
  try { return {mode: match[1] as FieldMode, id: decodeURIComponent(match[2])}; }
  catch { return null; }
}

export function cardHref(href: string, mode: FieldMode, id: string) {
  const url = new URL(href);
  url.searchParams.delete('view');
  url.hash = cardHash(mode, id);
  return url.href;
}

export type RecordArrow = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

export function isRecordArrow(key: string): key is RecordArrow {
  return key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight';
}

// When the scene or its record controls are in use, arrows select a record.
// Other controls keep their native keys (search, filters and the video player).
export function connectRecordKeys(stage: HTMLElement, recordSelector: string, navigate: (arrow: RecordArrow) => void, suspended: () => boolean, options: AddEventListenerOptions) {
  document.addEventListener('keydown', event => {
    if (!isRecordArrow(event.key) || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || suspended()) return;
    const target = event.target;
    const room = stage.closest('.br-room');
    if (target !== document.body && target !== document.documentElement &&
      !(target instanceof Element && room?.contains(target) && target.closest(recordSelector + ', .br-views button[aria-pressed="true"]'))) return;
    event.preventDefault();
    stage.focus({preventScroll: true});
    navigate(event.key);
  }, options);
}
