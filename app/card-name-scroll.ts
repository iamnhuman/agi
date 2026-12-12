export function connectCardNameScroll(screen: HTMLElement) {
 const card = screen.closest<HTMLElement>('.artist-card');
 const track = screen.querySelector<HTMLElement>('.card-name-track');
 const first = track?.firstElementChild;
 const second = track?.lastElementChild;
 if (!card || !track || !first || !second || first === second) return;

 const view = screen.ownerDocument.defaultView;
 let hovering = card.matches(':hover') && view?.matchMedia('(any-hover: hover)').matches === true;
 let focused = card.matches(':focus-within');
 let animation: Animation | undefined;
 let distance = 0;
 let observer: ResizeObserver | undefined;

 const stop = () => {
  animation?.cancel();
  animation = undefined;
  distance = 0;
  delete screen.dataset.scrolling;
 };

 const measure = () => {
  if (!hovering && !focused) return;
  const name = first.getBoundingClientRect();
  const aperture = screen.getBoundingClientRect().width;
  if (aperture <= 0 || name.width <= aperture) {
   stop();
   return;
  }
  // The second copy starts at the left edge. Its predecessor enters from the left.
  const advance = second.getBoundingClientRect().left - name.left;
  if (advance <= 0 || (animation && Math.abs(distance - advance) < .25)) return;

  animation?.cancel();
  animation = track.animate(
   [{transform:`translateX(${-advance}px)`},{transform:'translateX(0px)'}],
   {duration:advance * 1000 / 52, easing:'linear', iterations:Infinity, fill:'both'},
  );
  distance = advance;
  screen.dataset.scrolling = 'true';
 };

 const sync = () => {
  if (hovering || focused) {
   if (!observer) {
    observer = new ResizeObserver(measure);
    observer.observe(screen);
    observer.observe(first);
   }
   measure();
  } else {
   observer?.disconnect();
   observer = undefined;
   stop();
  }
 };

 const enter = (event: PointerEvent) => {
  if (event.pointerType === 'touch') return;
  hovering = true;
  sync();
 };

 const leave = () => {
  hovering = false;
  sync();
 };

 const focusIn = () => {
  focused = true;
  sync();
 };

 const focusOut = (event: FocusEvent) => {
  const next = event.relatedTarget;
  focused = next != null && next instanceof Node && card.contains(next);
  sync();
 };

 card.addEventListener('pointerenter', enter);
 card.addEventListener('pointerleave', leave);
 card.addEventListener('focusin', focusIn);
 card.addEventListener('focusout', focusOut);
 sync();
 return () => {
  card.removeEventListener('pointerenter', enter);
  card.removeEventListener('pointerleave', leave);
  card.removeEventListener('focusin', focusIn);
  card.removeEventListener('focusout', focusOut);
  hovering = false;
  focused = false;
  sync();
 };
}
