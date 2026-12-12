export type Point = {x: number; y: number};
export type Camera = Point & {zoom: number};
export type Size = {width: number; height: number};
export type FieldMode = 'artists' | 'screenings';
export type Mount = Point & Size & {index: number; angle: number; depth: number};
export type FieldLayout = Size & {mounts: Mount[]; home: Camera};
export type Projection = {mount: Mount; corners: Float32Array; layer: number};

export const minZoom = .04;
export const initialZoom = .18;
export const maxZoom = 3.4;
export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

// A null position excludes a hidden record while preserving its catalogue index.
export function verticalNeighbor(positions: readonly (Point | null)[], current: number, center: Point, direction: -1 | 1, columnX?: number) {
  if (!positions[current]) {
    let nearest = Infinity;
    for (const [index, point] of positions.entries()) {
      if (!point) continue;
      const distance = (point.x - center.x) ** 2 + (point.y - center.y) ** 2;
      if (distance < nearest) {
        nearest = distance;
        current = index;
      }
    }
  }
  const origin = positions[current];
  if (!origin) return -1;
  const column = columnX ?? origin.x;
  let best = current, bestScore = Infinity;
  for (const [index, point] of positions.entries()) {
    if (!point) continue;
    const advance = (point.y - origin.y) * direction;
    const sideways = Math.abs(point.x - origin.x);
    // A near-horizontal neighbour belongs to the row, even if its Y differs slightly.
    if (advance <= 0 || sideways > advance) continue;
    const score = advance + sideways + Math.abs(point.x - column);
    if (score < bestScore) {
      bestScore = score;
      best = index;
    }
  }
  return best;
}

// A seeded layout keeps the hanging stable when returning from another view.
export function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function hashId(id: string) {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return hash >>> 0;
}

export function layoutField(count: number, mode: FieldMode, compact: boolean): FieldLayout {
  const mounts: Mount[] = [];
  const random = seededRandom((compact ? 7203 : 3909) + (mode === 'screenings' ? 79 : 0));
  const bounds: {x: number; y: number; w: number; h: number}[] = [];
  const step = compact ? 142 : 174;
  const stretch = compact ? .87 : 1.18;
  let left = 0, right = 0, top = 0, bottom = 0;

  for (let index = 0; index < count; index++) {
    const width = (index === 0 ? (compact ? 202 : 254) : (compact ? 100 : 117) + random() ** 1.3 * (compact ? 87 : 122));
    const height = width * (mode === 'artists' ? 1.37 : 1.46);
    const angle = (random() - .5) * .34;
    const w = (width * Math.cos(angle) + height * Math.abs(Math.sin(angle))) / 2;
    const h = (height * Math.cos(angle) + width * Math.abs(Math.sin(angle))) / 2;
    const depth = index === 0 ? 1.06 : .87 + random() * .21;
    let x = 0, y = 0;
    if (index) {
      // Look for a free patch near the growing perimeter. Irregular gaps and scale break up rows in overview.
      const bearing = index * 2.39996323 + (random() - .5) * 1.8;
      const gap = (compact ? 7 : 12) + random() * 24;
      for (let attempt = 0; ; attempt++) {
        const a = bearing + (random() - .5) * (attempt ? 5.1 : .7);
        const reach = step * Math.sqrt(index) * (.79 + .39 * random() + .11 * Math.sin(3 * a + .6))
          + Math.floor(attempt / 12) * step * .55;
        x = reach * Math.cos(a) * stretch;
        y = reach * Math.sin(a) / stretch;
        if (!bounds.some(b => Math.abs(x - b.x) < w + b.w + gap && Math.abs(y - b.y) < h + b.h + gap)) break;
      }
    }
    bounds.push({x, y, w, h});
    mounts.push({index, x, y, width, height, angle, depth});
    left = Math.min(left, x - w); right = Math.max(right, x + w);
    top = Math.min(top, y - h); bottom = Math.max(bottom, y + h);
  }
  const pad = 36;
  for (const mount of mounts) { mount.x += pad - left; mount.y += pad - top; }
  const home = {x: pad - left, y: pad - top, zoom: initialZoom};
  if (count > 0 && count < 4) {
    home.x = mounts.reduce((sum, mount) => sum + mount.x, 0) / count;
    home.y = mounts.reduce((sum, mount) => sum + mount.y, 0) / count;
    home.zoom = count === 1 ? 1.65 : 1;
  }
  return {mounts, width: right - left + pad * 2, height: bottom - top + pad * 2, home};
}

export function baseScale(size: Size) {
  const compact = size.width < 640;
  return clamp(Math.min(size.width / (compact ? 565 : 1150), size.height / (compact ? 870 : 705)), .38, 1.8);
}

export function limitCamera(camera: Camera, layout: FieldLayout, size?: Size): Camera {
  const zoom = clamp(camera.zoom, minZoom, maxZoom);
  // A distant wall can sit off-centre and still be visible. Allow that space so
  // an off-centre wheel or pinch keeps its anchor even at the smallest scale.
  const margin = size ? .48 * Math.max(0, 1 / zoom - 1 / .45) / baseScale(size) : 0;
  const dx = (size?.width ?? 0) * margin, dy = (size?.height ?? 0) * margin;
  return {x: clamp(camera.x, 0 - dx, layout.width + dx), y: clamp(camera.y, 0 - dy, layout.height + dy), zoom};
}

export function overviewCamera(layout: FieldLayout, size: Size): Camera {
  if (!layout.mounts.length) return layout.home;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const mount of layout.mounts) {
    const halfWidth = (mount.width + Math.abs(Math.sin(mount.angle)) * mount.height) / 2;
    const halfHeight = (mount.height + Math.abs(Math.sin(mount.angle)) * mount.width) / 2;
    left = Math.min(left, mount.x - halfWidth); right = Math.max(right, mount.x + halfWidth);
    top = Math.min(top, mount.y - halfHeight); bottom = Math.max(bottom, mount.y + halfHeight);
  }
  const headroom = size.width < 640 ? 18 : Math.min(92, size.height * .16);
  const footroom = Math.min(74, size.height * .13);
  const scale = baseScale(size);
  const zoom = clamp(.90 * Math.min(size.width * .95 / (right - left),
    (size.height - headroom - footroom) / (bottom - top)) / scale, minZoom, 1);
  return limitCamera({x: (left + right) / 2,
    y: (top + bottom) / 2 + (footroom - headroom) / (2 * scale * zoom), zoom}, layout);
}

export function zoomAround(camera: Camera, factor: number, point: Point, size: Size, layout: FieldLayout): Camera {
  const zoom = clamp(camera.zoom * factor, minZoom, maxZoom);
  const change = (1 / camera.zoom - 1 / zoom) / baseScale(size);
  return limitCamera({zoom, x: camera.x + (point.x - size.width / 2) * change,
    y: camera.y + (point.y - size.height / 2) * change}, layout, size);
}

export function projectField(layout: FieldLayout, camera: Camera, size: Size, velocity: Point,
  selected: number, lift: number, hoverLifts?: ReadonlyMap<number, number>): Projection[] {
  const scale = baseScale(size) * camera.zoom;
  const parallax = clamp((camera.zoom - .24) / .66, 0, 1);
  const projections: Projection[] = [];
  const perspective = Math.max(620, size.width * .87);
  for (const mount of layout.mounts) {
    const emphasis = mount.index === selected ? lift : 0;
    const hover = (hoverLifts?.get(mount.index) ?? 0) * (1 - emphasis);
    const depth = 1 + (mount.depth - 1 + emphasis * .12) * parallax;
    const layer = mount.depth + emphasis + hover * .48;
    const cx = size.width / 2 + (mount.x - camera.x) * scale * depth;
    const cy = size.height / 2 + (mount.y - camera.y) * scale * depth - hover * Math.min(8, mount.height * scale * .035);
    const faceScale = scale * depth * (1 + .25 * hover);
    const w = mount.width * faceScale, h = mount.height * faceScale;
    if (cx + w < 0 || cy + h < 0 || cx - w > size.width || cy - h > size.height) continue;
    const tilt = (1 - emphasis) * (1 - .55 * hover);
    const yaw = tilt * clamp((cx / size.width - .5) * .84 + velocity.x * .23, -.68, .68);
    const pitch = tilt * clamp((cy / size.height - .5) * -.36 - velocity.y * .16, -.42, .42);
    const roll = mount.angle * tilt;
    const ax = Math.cos(yaw), bx = Math.sin(yaw), ay = Math.cos(pitch), by = Math.sin(pitch);
    const ar = Math.cos(roll), br = Math.sin(roll);
    const corners = new Float32Array(8);
    for (let k = 0; k < 4; k++) {
      const x = k === 1 || k === 2 ? w / 2 : -w / 2;
      const y = k < 2 ? -h / 2 : h / 2;
      const px = x * ax, py = y * ay + x * bx * by;
      const depth = y * by - x * bx * ay;
      const p = perspective / Math.max(perspective * .5, perspective - depth);
      corners[k * 2] = cx + (px * ar - py * br) * p;
      corners[k * 2 + 1] = cy + (px * br + py * ar) * p;
    }
    projections.push({mount, corners, layer});
  }
  return projections.sort((a, b) => a.layer - b.layer);
}

export function pickMount(projections: Projection[], point: Point) {
  for (let i = projections.length - 1; i >= 0; i--) {
    const corners = projections[i].corners;
    let inside = true;
    for (let j = 0; j < 8; j += 2) {
      const k = (j + 2) % 8;
      if ((corners[k] - corners[j]) * (point.y - corners[j + 1]) -
          (corners[k + 1] - corners[j + 1]) * (point.x - corners[j]) < 0) { inside = false; break; }
    }
    if (inside) return projections[i].mount.index;
  }
  return -1;
}
