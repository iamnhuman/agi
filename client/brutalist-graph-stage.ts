import {clamp, verticalNeighbor} from './brutalist-field-layout';
import {
  blendedFrame, ease, formSeconds, frameGraph, graphCamera, graphPose, hubAt, projectNode, tourAt, vertexAt,
  type Form, type GraphModel, type Vec3
} from './brutalist-graph-model';
import {drawFlatFibres, fibreRenderer, type ScreenPoint} from './brutalist-graph-renderer';
import {createGraphArt, drawGraphDetail, type Tile} from './brutalist-graph-detail';
import {playBrutalistHover} from './brutalist-sound';
import {connectRecordKeys, isRecordArrow, type RecordArrow} from './brutalist-card-link';
import type {AtlasEntry} from './brutalist-prints';

type Point = {x: number; y: number};
type Actions = {select: (id: string | null) => void; group: (name: string) => void; open: () => void; toggleMotion: () => void; form: (form: Form) => void};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function mountGraph(stage: HTMLDivElement, surface: HTMLCanvasElement, overlay: HTMLCanvasElement, events: Actions) {
  const ink = overlay.getContext('2d'), reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController(), opt = {signal: listeners.signal};
  let gpu: ReturnType<typeof fibreRenderer> | null = null, model: GraphModel | undefined, entries: AtlasEntry[] = [];
  let width = 1, height = 1, density = 1, raf = 0, lastFrame = 0, clock = 0, tour = 0;
  let playing = true, paused = false, visible = true, disposed = false, film = false;
  let yaw = -.13, pitch = .21, zoom = 1, targetZoom = 1, lastForm: Form = 0;
  let selected = -1, hovered = -1, group = -1, sounded = '', weights: Vec3 = [1, 0, 0];
  let jump: {from: Vec3; elapsed: number} | null = null;
  let pointer: Point | null = null, origin: Point | null = null, dragged = false;
  const touches = new Map<number, Point>();
  let framing: ReturnType<typeof frameGraph> = [];
  let nodes: ScreenPoint[] = [], sources: ScreenPoint[] = [], tiles: Tile[] = [];
  const art = createGraphArt(request);

  function request() {
    if (!disposed && !raf && visible && !paused && !document.hidden) raf = requestAnimationFrame(draw);
  }
  function visibility() {
    if (!visible || paused || document.hidden) {
      cancelAnimationFrame(raf);
      raf = lastFrame = 0;
    }
    else request();
  }
  function initGPU() {
    try {
      const gl = surface.getContext('webgl2', {alpha: true, antialias: true, depth: false, stencil: false, premultipliedAlpha: true});
      if (gl && !gl.isContextLost()) {
        gpu = fibreRenderer(gl);
        if (model) gpu.upload(model);
      }
    } catch {
      gpu?.dispose();
      gpu = null;
    }
    surface.hidden = !gpu;
    request();
  }
  function resize() {
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    width = rect.width;
    height = rect.height;
    if (model) framing = frameGraph(model, width, height);
    density = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3100000 / (width * height)));
    for (const c of [surface, overlay]) {
      c.width = Math.max(1, Math.round(width * density));
      c.height = Math.max(1, Math.round(height * density));
    }
    request();
  }
  function pick(point: Point, radius: number) {
    if (!model) return -1;
    // Broad thumbnail faces are interactive across their entire displayed area.
    for (let k = tiles.length - 1; k >= 0; k--) {
      const tile = tiles[k], p = nodes[tile.index], half = tile.size / 2 + 1;
      if (p && (group < 0 || model.nodes[tile.index].group === group) && Math.abs(p.x - point.x) <= half && Math.abs(p.y - point.y) <= half) return tile.index;
    }
    let best = radius, index = -1;
    for (const [i, p] of nodes.entries()) {
      if (group >= 0 && model.nodes[i].group !== group) continue;
      const d = distance(point, p) - p.depth * .33;
      if (d < best) {
        best = d;
        index = i;
      }
    }
    return index;
  }
  const pickHub = (p: Point, r: number) => sources.findIndex(s => distance(p, s) < r);
  function hoverSound(point: Point) {
    const h = pickHub(point, 9), i = h >= 0 ? -1 : pick(point, 11);
    const target = h >= 0 ? 'hub' + h : i >= 0 ? 'item' + i : '';
    if (target && target !== sounded) playBrutalistHover();
    sounded = target;
  }

  function draw(now: number) {
    raf = 0;
    if (!model || disposed || !visible || paused || document.hidden) return;
    const moving = playing && !touches.size;
    if (moving && lastFrame && now - lastFrame < (gpu ? 15 : 39)) {
      request();
      return;
    }
    const dt = lastFrame ? Math.min(.080, (now - lastFrame) / 1000) : 0;
    lastFrame = now;
    if (moving) {
      clock += dt;
      tour = (tour + dt) % (formSeconds * 3);
    }
    const phase = tourAt(tour);
    if (phase.form !== lastForm) {
      lastForm = phase.form;
      events.form(lastForm);
    }
    weights = phase.weights;
    if (jump) {
      if (moving) jump.elapsed += dt;
      const blend = ease(Math.min(1, jump.elapsed / .90));
      weights = weights.map((w, i) => jump!.from[i] + (w - jump!.from[i]) * blend) as Vec3;
      if (blend === 1) jump = null;
    }
    const pose = graphPose(weights, clock);
    zoom += (targetZoom - zoom) * (reduced.matches ? 1 : 1 - Math.exp(-Math.max(dt, .016) * 12));
    const yawDrift = .42 * Math.sin(clock * .23) + .085 * Math.sin(clock * .67);
    const pitchDrift = .17 * Math.sin(clock * .29);
    const dolly = 1 + .06 * Math.sin(clock * .44) * (.5 + .5 * weights[1]);
    const camera = graphCamera(width, height, yaw + yawDrift, pitch + pitchDrift, zoom * dolly, blendedFrame(framing, weights));
    nodes = model.nodes.map(n => projectNode(...vertexAt(model!.vertices, n.vertex, pose), camera));
    sources = model.groups.map(h => projectNode(...hubAt(h, pose), camera));
    const destinations = model.targets.map(h => projectNode(...hubAt(h, pose), camera));
    const overHub = pointer ? pickHub(pointer, 9) : -1;
    hovered = pointer && !touches.size && overHub < 0 ? pick(pointer, 11) : -1;
    stage.style.cursor = dragged && touches.size ? 'grabbing' : hovered >= 0 || overHub >= 0 ? 'pointer' : 'grab';
    const active = hovered >= 0 ? hovered : selected;
    if (gpu) {
      try {gpu.draw(camera, pose, density, active, group, clock, playing ? Math.min(1, .44 + clock * .65) : 1);}
      catch {
        gpu.dispose();
        gpu = null;
        surface.hidden = true;
      }
    }
    if (ink) {
      ink.setTransform(density, 0, 0, density, 0, 0);
      ink.clearRect(0, 0, width, height);
      if (!gpu) drawFlatFibres(ink, model, camera, pose, nodes, active, group, clock);
      tiles = drawGraphDetail(ink, model, entries, art, nodes, sources, destinations, pose, width, height, zoom, active, group, clock, film);
    }
    if (moving || Math.abs(zoom - targetZoom) > .0005) request();
  }
  function showForm(form: Form) {
    jump = playing && !reduced.matches ? {from: [...weights], elapsed: 0} : null;
    tour = form * formSeconds;
    lastForm = form;
    events.form(form);
    request();
  }
  function zoomBy(factor: number) {
    targetZoom = clamp(targetZoom * factor, .34, 3.4);
    request();
  }
  function reset() {
    yaw = -.13;
    pitch = .21;
    targetZoom = 1;
    clock = 0;
    showForm(0);
  }
  function local(e: PointerEvent) {
    const r = stage.getBoundingClientRect();
    return {x: e.clientX - r.left, y: e.clientY - r.top};
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || touches.size >= 2) return;
    stage.focus({preventScroll: true});
    const p = local(e);
    pointer = null;
    sounded = '';
    if (!touches.size) {
      origin = p;
      dragged = false;
    } else dragged = true;
    touches.set(e.pointerId, p);
    stage.setPointerCapture(e.pointerId);
    request();
  }
  function move(e: PointerEvent) {
    const p = local(e), last = touches.get(e.pointerId);
    if (!last) {
      if (e.pointerType !== 'touch' && !e.buttons && !touches.size) {
        pointer = p;
        hoverSound(p);
      }
      request();
      return;
    }
    const other = [...touches].find(([id]) => id !== e.pointerId)?.[1];
    if (!dragged && origin && distance(p, origin) > 4) dragged = true;
    if (other && distance(last, other) > 3) zoomBy(distance(p, other) / distance(last, other));
    else if (dragged) {
      yaw += (p.x - last.x) * .007;
      pitch = clamp(pitch + (p.y - last.y) * .006, -1.38, 1.38);
    }
    touches.set(e.pointerId, p);
    request();
  }
  function release(e: PointerEvent) {
    if (!touches.has(e.pointerId)) return;
    const p = local(e);
    touches.delete(e.pointerId);
    if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
    if (touches.size) return;
    if (e.type === 'pointerup' && !dragged && origin && distance(p, origin) < 6 && model) {
      const radius = e.pointerType === 'touch' ? 17 : 10;
      const hub = pickHub(p, radius);
      if (hub >= 0) events.group(model.groups[hub].name); else events.select(entries[pick(p, radius)]?.id ?? null);
    }
    dragged = false;
    origin = null;
    pointer = e.pointerType === 'mouse' ? p : null;
    request();
  }
  function focusRecord(index: number) {
    pointer = null;
    hovered = -1;
    if (index !== selected) {
      selected = index;
      events.select(entries[index].id);
    }
    request();
  }
  function step(direction: number) {
    if (!model) return;
    const ids = model.nodes.flatMap((n, i) => group < 0 || n.group === group ? [i] : []);
    if (!ids.length) return;
    const previous = ids.indexOf(selected);
    const i = previous < 0 ? (direction > 0 ? 0 : ids.length - 1) : (previous + direction + ids.length) % ids.length;
    focusRecord(ids[i]);
  }
  function navigate(arrow: RecordArrow) {
    if (arrow === 'ArrowLeft' || arrow === 'ArrowRight') {
      step(arrow === 'ArrowLeft' ? -1 : 1);
      return;
    }
    if (!model) return;
    const records = model.nodes;
    const positions = nodes.map((point, i) => {
      if (group >= 0 && records[i].group !== group) return null;
      // After a zoom the pinned node can be offscreen and still sets the direction.
      if (i === selected) return point;
      return point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height ? point : null;
    });
    const origin = positions[selected] ? selected : hovered;
    const next = verticalNeighbor(positions, origin, {x: width / 2, y: height / 2}, arrow === 'ArrowUp' ? -1 : 1);
    if (next >= 0) focusRecord(next);
  }
  const observer = new ResizeObserver(resize), intersection = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    visibility();
  });
  observer.observe(stage);
  intersection.observe(stage);
  stage.addEventListener('pointerdown', down, opt);
  stage.addEventListener('pointermove', move, opt);
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) stage.addEventListener(k, release, opt);
  stage.addEventListener('pointerleave', () => {
    pointer = null;
    sounded = '';
    request();
  }, opt);
  stage.addEventListener('wheel', e => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1;
    zoomBy(Math.exp(clamp(-e.deltaY * unit * .0025, -.6, .6)));
  }, {...opt, passive: false});
  stage.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (isRecordArrow(e.key) && !e.shiftKey) { navigate(e.key); e.preventDefault(); return; }
    switch (e.key) {
      case 'ArrowUp':
        pitch = clamp(pitch - .14, -1.38, 1.38);
        break;
      case 'ArrowDown':
        pitch = clamp(pitch + .14, -1.38, 1.38);
        break;
      case '+': case '=':
        zoomBy(1.25);
        break;
      case '-':
        zoomBy(.8);
        break;
      case 'Home': case '0':
        reset();
        break;
      case 'Escape':
        events.select(null);
        break;
      case 'Enter':
        if (selected >= 0) events.open(); else step(1);
        break;
      case ' ':
        events.toggleMotion();
        break;
      default:
        return;
    }
    e.preventDefault();
    request();
  }, opt);
  connectRecordKeys(stage, '.br-graph-record', navigate, () => paused || !visible, opt);
  surface.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    gpu?.dispose();
    gpu = null;
    surface.hidden = true;
    request();
  }, opt);
  surface.addEventListener('webglcontextrestored', initGPU, opt);
  document.addEventListener('visibilitychange', visibility, opt);
  resize();
  initGPU();
  return {
    setModel(next: GraphModel, items: AtlasEntry[]) {
      model = next;
      entries = items;
      art.retain(items);
      framing = frameGraph(next, width, height);
      hovered = -1;
      sounded = '';
      pointer = null;
      nodes = [];
      sources = [];
      tiles = [];
      gpu?.upload(next);
      request();
    },
    setSelection(index: number, cluster: number) {
      selected = index;
      group = cluster;
      request();
    },
    setMotion(value: boolean, suspended: boolean) {
      playing = value;
      paused = suspended;
      lastFrame = 0;
      visibility();
    },
    setFilm(value: boolean) {
      film = value;
      request();
    },
    reset, zoomBy, step, showForm,
    dispose() {
      disposed = true;
      listeners.abort();
      observer.disconnect();
      intersection.disconnect();
      cancelAnimationFrame(raf);
      art.dispose();
      gpu?.dispose();
      if (!surface.isConnected && gpu) surface.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
