import {
  baseScale, clamp, layoutField, limitCamera, maxZoom, overviewCamera, pickMount, projectField, verticalNeighbor, zoomAround,
  type Camera, type FieldLayout, type FieldMode, type Point, type Projection, type Size,
} from './brutalist-field-layout';
import {createFieldRenderer, drawFlatField, type FieldFrame} from './brutalist-field-renderer';
import {createPrintCache, type AtlasEntry} from './brutalist-prints';
import {playBrutalistHover} from './brutalist-sound';
import {connectRecordKeys, isRecordArrow, type RecordArrow} from './brutalist-card-link';

type Surfaces = {
  viewport: HTMLDivElement; canvas: HTMLCanvasElement; flat: HTMLCanvasElement; map: HTMLCanvasElement;
  sourceLink?: HTMLAnchorElement | null;
};
type FieldEvents = {
  select: (id: string | null) => void; zoom: (value: number) => void;
  open: () => void; unavailable: () => void;
};

export function createArchiveField({viewport, canvas, flat, map, sourceLink}: Surfaces, mode: FieldMode, events: FieldEvents) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mapContext = map.getContext('2d');
  let renderer: ReturnType<typeof createFieldRenderer> | null = null;
  let flatContext: CanvasRenderingContext2D | null = null;
  let items: AtlasEntry[] = [], film = false;
  let size = {width: 1, height: 1};
  let compact = false, layout = layoutField(0, mode, compact);
  let camera = {...layout.home}, target = {...camera}, beforeFocus = {...camera};
  let atOverview = false, returnToOverview = false, canHover = false;
  const hoverLifts = new Map<number, number>();
  let selected = -1, hover = -1, lift = 0, pulse = 0;
  let verticalColumn: number | undefined;
  let reading = -1, readingSince = 0, soundedMount = -1;
  let pointer = {x: 0, y: 0}, pointerTarget = {...pointer}, inside = false, strength = 0;
  let impact = {...pointer};
  let flow = {x: 0, y: 0}, projected: Projection[] = [];
  let mapScale = 1, mapLeft = 0, mapTop = 0;
  let mapLayout: FieldLayout | null = null, mapCamera: Camera | null = null, mapSize: Size | null = null;
  let mapStamps: Path2D | null = null;
  let raf = 0, previousTime = 0, elapsed = 0, ribbonPhase = 0, frameNumber = 0, lastInteraction = 0;
  let visible = true, paused = false, disposed = false;
  const pointers = new Map<number, Point>();
  let start: Point = {x: 0, y: 0}, pressed = -1, moved = false, lastDragAt = 0;
  let inertia = {x: 0, y: 0};
  const prints = createPrintCache(request, print => renderer?.forget(print));

  function request() {
    if (!raf && !disposed && visible && !paused && !document.hidden) raf = window.requestAnimationFrame(draw);
  }
  function visibility() {
    if (!visible || paused || document.hidden) {
      window.cancelAnimationFrame(raf);
      raf = previousTime = 0;
    } else request();
  }
  function useFlat() {
    renderer?.dispose();
    renderer = null;
    canvas.hidden = true; flat.hidden = false;
    flatContext = flat.getContext('2d');
    if (!flatContext) events.unavailable();
    request();
  }
  function prepare() {
    try {
      const gl = canvas.getContext('webgl2', {alpha: false, antialias: false, depth: false, stencil: false});
      if (!gl || gl.isContextLost()) { useFlat(); return; }
      renderer = createFieldRenderer(gl);
      canvas.hidden = false; flat.hidden = true;
    } catch { useFlat(); }
    request();
  }

  function moveTo(next: Camera, fitted = false) {
    lastInteraction = performance.now();
    atOverview = fitted;
    target = limitCamera(next, layout, size);
    // Skip the empty flight and image loads between far-apart search results.
    const distance = Math.hypot(camera.x - target.x, camera.y - target.y) * baseScale(size) * target.zoom;
    if (distance > 2.5 * Math.max(size.width, size.height)) camera = {...target};
    events.zoom(target.zoom * 100);
    request();
  }
  function clearFocus(restore = false) {
    verticalColumn = undefined;
    if (selected < 0) return;
    selected = -1;
    events.select(null);
    if (restore) moveTo(returnToOverview ? overviewCamera(layout, size) : beforeFocus, returnToOverview);
    request();
  }
  function home() {
    clearFocus();
    moveTo(layout.home);
  }
  function overview() {
    clearFocus();
    moveTo(overviewCamera(layout, size), true);
  }
  function frameSelection() {
    const mount = layout.mounts[selected];
    const scale = baseScale(size) * (mount.depth + .12);
    const zoom = clamp(Math.min(size.width * .71 / (mount.width * scale),
      size.height * .64 / (mount.height * scale)), .8, maxZoom);
    moveTo({x: mount.x, y: mount.y + size.height * .055 / (scale * zoom), zoom});
  }
  function choose(index: number, point?: Point) {
    if (!layout.mounts[index]) return;
    verticalColumn = undefined;
    if (selected < 0) { beforeFocus = {...target}; returnToOverview = atOverview; }
    selected = index;
    impact = point ?? {x: size.width / 2, y: size.height * .445};
    pulse = reduce.matches ? 0 : 1;
    frameSelection();
    events.select(items[index].id);
  }
  function zoomBy(factor: number, anchor = {x: size.width / 2, y: size.height / 2}) {
    if (selected >= 0 && factor < 1) clearFocus();
    moveTo(zoomAround(target, factor, anchor, size, layout));
  }
  function setEntries(next: AtlasEntry[], useFilm: boolean) {
    if (items === next && film === useFilm) return;
    prints.clear();
    if (items !== next) {
      const oldId = items[selected]?.id;
      items = next;
      layout = layoutField(items.length, mode, compact);
      verticalColumn = undefined;
      selected = reading = soundedMount = -1; projected = []; hover = -1; lift = 0; hoverLifts.clear();
      camera = {...layout.home}; target = {...camera}; beforeFocus = {...camera};
      const keep = oldId ? items.findIndex(item => item.id === oldId) : -1;
      if (keep >= 0 || items.length === 1) choose(Math.max(0, keep));
      else if (atOverview) { overview(); events.select(null); }
      else { events.select(null); events.zoom(Math.round(target.zoom * 100)); }
    }
    film = useFilm;
    request();
  }
  function resize() {
    const bounds = viewport.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const changed = size.width !== bounds.width || size.height !== bounds.height;
    if (!changed) return;
    size = {width: bounds.width, height: bounds.height};
    if (compact !== (size.width < 640)) {
      compact = size.width < 640;
      prints.clear();
      layout = layoutField(items.length, mode, compact);
      verticalColumn = undefined;
      beforeFocus = {...layout.home};
      if (atOverview) overview();
      else if (selected >= 0) frameSelection();
      else moveTo(layout.home);
      camera = {...target};
    } else if (atOverview) overview();
    else if (selected >= 0) frameSelection();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.7, Math.sqrt(2600000 / (size.width * size.height)));
    for (const surface of [canvas, flat]) {
      const width = Math.max(1, Math.round(size.width * dpr)), height = Math.max(1, Math.round(size.height * dpr));
      if (surface.width !== width) surface.width = width;
      if (surface.height !== height) surface.height = height;
    }
    if (!inside) pointer = pointerTarget = {x: size.width * .60, y: size.height * .39};
    request();
  }

  function drawMap() {
    if (!mapContext || (mapLayout === layout && mapCamera?.x === camera.x && mapCamera.y === camera.y &&
      mapCamera.zoom === camera.zoom && mapSize === size)) return;
    const w = map.width, h = map.height;
    if (mapLayout !== layout || !mapStamps) {
      mapScale = Math.min((w - 10) / layout.width, (h - 10) / layout.height);
      mapLeft = (w - layout.width * mapScale) / 2;
      mapTop = (h - layout.height * mapScale) / 2;
      mapStamps = new Path2D();
      for (const mount of layout.mounts) {
        const sw = Math.max(1.6, mount.width * mapScale * .78), sh = Math.max(1.6, mount.height * mapScale * .78);
        mapStamps.rect(mapLeft + mount.x * mapScale - sw / 2, mapTop + mount.y * mapScale - sh / 2, sw, sh);
      }
      mapLayout = layout;
    }
    mapCamera = camera; mapSize = size;
    mapContext.clearRect(0, 0, w, h);
    mapContext.fillStyle = '#818590';
    mapContext.fill(mapStamps);
    const scale = mapScale / (baseScale(size) * camera.zoom);
    mapContext.lineWidth = 2;
    mapContext.strokeStyle = '#ff7353';
    const left = clamp(mapLeft + camera.x * mapScale - size.width * scale / 2, 1, w - 1);
    const top = clamp(mapTop + camera.y * mapScale - size.height * scale / 2, 1, h - 1);
    const right = clamp(mapLeft + camera.x * mapScale + size.width * scale / 2, 1, w - 1);
    const bottom = clamp(mapTop + camera.y * mapScale + size.height * scale / 2, 1, h - 1);
    mapContext.fillStyle = '#ff937716'; mapContext.fillRect(left, top, right - left, bottom - top);
    mapContext.strokeRect(left, top, right - left, bottom - top);
  }
  function locate(x: number, y: number) {
    if (!layout.mounts.length) return;
    const worldX = (x * map.width - mapLeft) / mapScale, worldY = (y * map.height - mapTop) / mapScale;
    let nearest = layout.mounts[0], best = Infinity;
    for (const mount of layout.mounts) {
      const distance = Math.hypot(worldX - mount.x, worldY - mount.y);
      if (distance < best) { nearest = mount; best = distance; }
    }
    clearFocus();
    moveTo({x: nearest.x, y: nearest.y, zoom: target.zoom});
  }

  function hit(point: Point) {
    const dx = point.x - pointer.x, dy = point.y - pointer.y;
    const radius = lensRadius();
    const d = clamp(Math.hypot(dx, dy) / radius, 0, 1);
    if (!renderer) return pickMount(projected, point);
    const warp = (1 - d * d * (3 - 2 * d)) * strength * .41;
    const ix = point.x - impact.x, iy = point.y - impact.y, distance = Math.hypot(ix, iy);
    const front = (distance / radius - (.3 + 2.5 * (1 - pulse))) * 14;
    const ripple = 7 * Math.exp(-front * front) * pulse / Math.max(.001, distance);
    return pickMount(projected, {x: point.x - dx * warp + ix * ripple, y: point.y - dy * warp + iy * ripple});
  }
  function lensRadius() { return clamp(Math.min(size.width, size.height) * .168, 52, 148); }
  function placeSourceLink() {
    if (!sourceLink) return;
    const face = selected < 0 ? undefined : projected.find(item => item.mount.index === selected);
    sourceLink.style.visibility = face ? 'visible' : 'hidden';
    if (!face) return;
    // Map the DOM link to the credit band using the very same projected corners as the canvas.
    const c = face.corners, top = .878, band = .11;
    const x = c[0] + (c[6] - c[0]) * top, y = c[1] + (c[7] - c[1]) * top;
    const right = c[2] + (c[4] - c[2]) * top, rightY = c[3] + (c[5] - c[3]) * top;
    sourceLink.style.transform = `matrix(${(right - x) / 240},${(rightY - y) / 240},${(c[6] - c[0]) * band / 32},${(c[7] - c[1]) * band / 32},${x},${y})`;
  }
  function draw(now: number) {
    raf = 0;
    if (disposed || paused || !visible || document.hidden) return;
    const idleWideView = camera.zoom < .40 && !pointers.size && now - lastInteraction > 700;
    const interval = renderer ? (idleWideView ? 31 : 0) : (idleWideView ? 49 : 36);
    if (previousTime && now - previousTime < interval) { request(); return; }
    const dt = previousTime ? Math.min(96, now - previousTime) : 16;
    previousTime = now;
    elapsed += dt / 1000;
    // The ambient ribbon can slow down independently of user-triggered title scrolling.
    ribbonPhase += dt / 1000 * (reduce.matches ? .10 : .46);
    const ease = reduce.matches ? 1 : 1 - Math.exp(-dt / (pointers.size ? 42 : 112));
    const dx = target.x - camera.x, dy = target.y - camera.y;
    const dz = target.zoom - camera.zoom;
    const moving = Math.abs(dx) + Math.abs(dy) + Math.abs(dz) * 100 > .025;
    camera = moving ? {x: camera.x + dx * ease, y: camera.y + dy * ease, zoom: camera.zoom + dz * ease} : target;
    const lensEase = reduce.matches ? 1 : 1 - Math.exp(-dt / 59);
    pointer = {x: pointer.x + (pointerTarget.x - pointer.x) * lensEase, y: pointer.y + (pointerTarget.y - pointer.y) * lensEase};
    const scale = baseScale(size) * camera.zoom;
    flow = {x: reduce.matches ? 0 : clamp(dx * scale * .012, -1, 1), y: reduce.matches ? 0 : clamp(dy * scale * .012, -1, 1)};
    lift += ((selected >= 0 ? 1 : 0) - lift) * ease;
    strength += ((inside && !reduce.matches ? 1 : 0) - strength) * lensEase;
    pulse = Math.max(0, pulse - dt / 640);
    // Pick the last displayed surface, including its grown silhouette, before producing the next frame.
    hover = -1;
    if (canHover && inside && !moved) hover = pointers.size === 1 ? pressed : hit(pointerTarget);
    if (hover >= 0 && !hoverLifts.has(hover)) hoverLifts.set(hover, 0);
    const hoverEase = reduce.matches ? 1 : 1 - Math.exp(-dt / 78);
    for (const [index, value] of hoverLifts) {
      const goal = index === hover ? 1 : 0;
      const next = value + (goal - value) * hoverEase;
      if (Math.abs(next - goal) > .003) { hoverLifts.set(index, next); }
      else if (goal) hoverLifts.set(index, 1);
      else hoverLifts.delete(index);
    }
    projected = projectField(layout, camera, size, flow, selected, lift, hoverLifts);
    placeSourceLink();
    viewport.style.cursor = pointers.size && moved ? 'grabbing' : hover >= 0 ? 'pointer' : 'grab';
    const nextReading = hover >= 0 ? hover : selected;
    if (reading !== nextReading) { reading = nextReading; readingSince = elapsed; }
    frameNumber++;
    const frame: FieldFrame = {
      size, camera, pointer, impact, flow, selected, hover, lift, strength, pulse, radius: lensRadius(), ribbonPhase,
      plates: projected.map(projection => ({projection,
        print: prints.get(items[projection.mount.index], projection.mount, film, frameNumber,
          projection.mount.width * scale * projection.mount.depth * (canvas.width / size.width) *
          (1 + .25 * (hoverLifts.get(projection.mount.index) ?? 0)),
          projection.mount.index === reading ? elapsed - readingSince : -1)})),
    };
    if (renderer) {
      try { renderer.draw(frame); } catch { useFlat(); }
    }
    if (!renderer && flatContext) drawFlatField(flatContext, frame);
    drawMap();
    prints.trim(frameNumber);
    if (renderer || flatContext) request();
  }

  function local(event: {clientX: number; clientY: number}) {
    const rect = viewport.getBoundingClientRect();
    return {x: event.clientX - rect.left, y: event.clientY - rect.top};
  }
  function pan(x: number, y: number) {
    atOverview = false;
    const scale = baseScale(size) * target.zoom;
    target = limitCamera({...target, x: target.x - x / scale, y: target.y - y / scale}, layout, size);
    request();
  }
  function wheel(event: WheelEvent) {
    event.preventDefault();
    const point = local(event);
    pointerTarget = point; inside = true;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? size.height : 1;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) && !event.ctrlKey) {
      clearFocus(); pan(-event.deltaX * unit, -event.deltaY * unit);
    } else zoomBy(Math.exp(clamp(-event.deltaY * unit * (event.ctrlKey ? .008 : .0018), -.65, .65)), point);
  }
  function down(event: PointerEvent) {
    if (sourceLink?.contains(event.target as Node)) return;
    if (event.button !== 0 || pointers.size >= 2) return;
    const point = local(event);
    canHover = event.pointerType !== 'touch';
    viewport.focus({preventScroll: true});
    viewport.setPointerCapture(event.pointerId);
    if (!pointers.size) { start = point; pressed = hit(point); moved = false; inertia = {x: 0, y: 0}; }
    else { moved = true; clearFocus(); }
    pointers.set(event.pointerId, point);
    pointerTarget = point; inside = true; lastDragAt = performance.now();
    request();
  }
  function move(event: PointerEvent) {
    const point = local(event), old = pointers.get(event.pointerId);
    canHover = event.pointerType !== 'touch';
    lastInteraction = performance.now();
    pointerTarget = point; inside = true;
    if (!old) {
      const next = canHover && !event.buttons ? hit(point) : -1;
      if (next >= 0 && next !== soundedMount) playBrutalistHover();
      soundedMount = next;
      request(); return;
    }
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    pointers.set(event.pointerId, point);
    if (other) {
      const distance = Math.hypot(old.x - other.x, old.y - other.y);
      if (distance > 4) zoomBy(Math.hypot(point.x - other.x, point.y - other.y) / distance,
        {x: (old.x + other.x) / 2, y: (old.y + other.y) / 2});
      pan((point.x - old.x) / 2, (point.y - old.y) / 2);
      inertia = {x: 0, y: 0};
    } else {
      if (!moved && Math.hypot(point.x - start.x, point.y - start.y) <= 5) return;
      const previous = moved ? old : start;
      moved = true; clearFocus();
      const dx = point.x - previous.x, dy = point.y - previous.y;
      const dt = Math.max(8, performance.now() - lastDragAt);
      inertia = {x: clamp(dx / dt * 58, -115, 115), y: clamp(dy / dt * 58, -115, 115)};
      pan(dx, dy);
    }
    lastDragAt = performance.now();
  }
  function finish(event: PointerEvent, cancelled: boolean) {
    if (!pointers.has(event.pointerId)) return;
    const point = local(event);
    pointers.delete(event.pointerId);
    if (viewport.hasPointerCapture(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
    if (pointers.size) return;
    if (!cancelled && !moved && Math.hypot(point.x - start.x, point.y - start.y) <= 5) {
      const index = hit(point);
      if (index >= 0 && index === pressed) {
        if (index === selected) events.open(); else choose(index, point);
      }
      else if (index < 0) clearFocus(true);
    } else if (!cancelled && moved && !reduce.matches && performance.now() - lastDragAt < 75) pan(inertia.x, inertia.y);
    moved = false; inside = event.pointerType === 'mouse' && point.x >= 0 && point.x <= size.width && point.y >= 0 && point.y <= size.height;
    request();
  }
  const up = (event: PointerEvent) => finish(event, false);
  const cancel = (event: PointerEvent) => finish(event, true);
  const leave = () => { soundedMount = -1; if (!pointers.size) inside = false; request(); };
  function step(direction: number) {
    if (items.length) choose(clamp(selected < 0 ? (direction < 0 ? items.length - 1 : 0) : selected + direction, 0, items.length - 1));
  }
  function navigate(arrow: RecordArrow) {
    if (arrow === 'ArrowLeft' || arrow === 'ArrowRight') {
      step(arrow === 'ArrowLeft' ? -1 : 1);
      return;
    }
    const origin = selected >= 0 ? selected : hover;
    const column = verticalColumn ?? layout.mounts[origin]?.x ?? camera.x;
    // Use the whole wall so the next card can be reached even at close zoom.
    const next = verticalNeighbor(layout.mounts, origin, camera, arrow === 'ArrowUp' ? -1 : 1, column);
    if (next >= 0 && next !== selected) {
      inside = false;
      choose(next);
      verticalColumn = column;
    }
  }
  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target !== viewport) return;
    if (isRecordArrow(event.key) && !event.shiftKey) { navigate(event.key); event.preventDefault(); return; }
    switch (event.key) {
      case 'ArrowDown': clearFocus(); pan(0, -size.height * .38); break;
      case 'ArrowUp': clearFocus(); pan(0, size.height * .38); break;
      case 'Home': choose(0); break;
      case 'End': choose(items.length - 1); break;
      case '+': case '=': zoomBy(1.25); break;
      case '-': zoomBy(.8); break;
      case '0': overview(); break;
      case 'Escape': selected < 0 ? home() : clearFocus(true); break;
      case 'Enter': selected < 0 ? choose(0) : events.open(); break;
      default: return;
    }
    event.preventDefault();
  }

  const observer = new ResizeObserver(resize);
  const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; visibility(); });
  const lost = (event: Event) => { event.preventDefault(); useFlat(); };
  const motion = () => { pulse = 0; request(); };
  const listeners = new AbortController();
  const options = {signal: listeners.signal};
  viewport.addEventListener('pointerdown', down, options);
  viewport.addEventListener('pointermove', move, options);
  viewport.addEventListener('pointerup', up, options);
  viewport.addEventListener('pointercancel', cancel, options);
  viewport.addEventListener('lostpointercapture', cancel, options);
  viewport.addEventListener('pointerleave', leave, options);
  viewport.addEventListener('keydown', key, options);
  connectRecordKeys(viewport, '.br-atlas__actions, .br-atlas__card-source', navigate, () => paused || !visible, options);
  viewport.addEventListener('wheel', wheel, {...options, passive: false});
  canvas.addEventListener('webglcontextlost', lost, options);
  canvas.addEventListener('webglcontextrestored', prepare, options);
  document.addEventListener('visibilitychange', visibility, options);
  reduce.addEventListener('change', motion, options);
  observer.observe(viewport); intersection.observe(viewport);
  resize(); prepare();
  Promise.allSettled([
    document.fonts.load('820 24px Inter', 'ИИ-сцена Artist'),
    document.fonts.load('480 12px Inter', 'Рунет Video'),
  ]).then(() => { if (!disposed) prints.refresh(); });
  return {
    setEntries, zoomBy, home, overview, step, locate, back: () => clearFocus(true),
    selectId(id: string) {
      const index = items.findIndex(item => item.id === id);
      if (index >= 0 && index !== selected) choose(index);
      return index >= 0;
    },
    setPaused(value: boolean) { paused = value; visibility(); },
    dispose() {
      disposed = true;
      listeners.abort(); observer.disconnect(); intersection.disconnect();
      window.cancelAnimationFrame(raf);
      prints.clear(); renderer?.dispose(!canvas.isConnected);
    },
  };
}
