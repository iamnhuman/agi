export function indexLayout(width: number, gap: number, baseWidth: number, compact: boolean) {
  const count = (min: number) => Math.max(1, Math.floor((width + gap) / (min + gap)));
  const base = compact ? 2 : Math.min(9, count(baseWidth));
  return {base, max: Math.max(base, Math.min(24, count(70)))};
}

// Only observe an active card. Both the font and the grid zoom can change the overflow.
export function connectPosterTitle(track: HTMLSpanElement) {
  const title = track.parentElement;
  const card = track.closest<HTMLElement>('.br-dir-frame, .programme-entry, .br-graph-record');
  if (!title || !card) return;
  let hovered = card.matches(':hover') && matchMedia('(any-hover: hover)').matches;
  let focused = card.matches(':focus-within');
  let observer: ResizeObserver | undefined;
  let animation: Animation | undefined;
  let distance = 0;

  function measure() {
    if (!observer || !title) return;
    const overflow = Math.max(0, track.offsetWidth - title.clientWidth);
    if (overflow === distance) return;
    distance = overflow;
    animation?.cancel();
    if (!distance) return;
    const speed = Math.max(30, parseFloat(getComputedStyle(track).fontSize) * 2);
    const duration = Math.max(600, distance * 1000 / speed) + 1100;
    const hold = 550 / duration;
    animation = track.animate([
      {transform: 'translateX(0)', offset: 0},
      {transform: 'translateX(0)', offset: hold},
      {transform: `translateX(-${distance}px)`, offset: 1 - hold},
      {transform: `translateX(-${distance}px)`, offset: 1},
    ], {duration, iterations: Infinity, direction: 'alternate', easing: 'linear'});
  }

  function stop() {
    observer?.disconnect();
    observer = undefined;
    animation?.cancel();
    animation = undefined;
    distance = 0;
    delete track.dataset.reading;
  }
  function sync() {
    if (!hovered && !focused) return stop();
    if (observer) return;
    track.dataset.reading = 'true';
    observer = new ResizeObserver(measure);
    observer.observe(title!);
    observer.observe(track);
    measure();
  }
  const events = new AbortController();
  const options = {signal: events.signal};
  card.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'touch') {hovered = true; sync();}
  }, options);
  card.addEventListener('pointerleave', () => {hovered = false; sync();}, options);
  card.addEventListener('focusin', () => {focused = true; sync();}, options);
  card.addEventListener('focusout', event => {
    focused = event.relatedTarget instanceof Node && card.contains(event.relatedTarget);
    sync();
  }, options);
  sync();
  return () => {events.abort(); stop();};
}
