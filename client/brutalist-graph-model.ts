import {clamp, hashId, seededRandom} from './brutalist-field-layout';
import type {AtlasEntry} from './brutalist-prints';

export type Facet = 'rating' | 'platform' | 'region' | 'label' | 'year';
export type Vec3 = [number, number, number];
export type Form = 0 | 1 | 2;
type Positions = [Vec3, Vec3, Vec3];
export type Hub = {name: string; count: number; poses: Positions; color: string};
export const facetNames: Record<Facet, string> = {rating: 'Рейтинг', platform: 'Площадка', region: 'Регион', label: 'Тип', year: 'Год'};
export const formNames = ['Скопления', 'Обложки', 'Потоки'] as const;
export const formSeconds = 8;
export const samples = 56;
export const vertexStride = 16;
const tau = Math.PI * 2;
const palette = ['#a58aff', '#52e9c5', '#ff9272', '#83c8ff', '#f37ac4', '#dceb86', '#99a6ff', '#ffd59c'];
const ratings: Record<string, string> = {A: '#ff9265', AA: '#a78aff', AAA: '#50edc8', 'AAA+': '#f3dc73'};
const order = new Intl.Collator('ru', {numeric: true});
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => t * t * (3 - 2 * t);

function makeHubs(items: AtlasEntry[], facet: Facet, side: -1 | 1): Hub[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const value = item[facet] || 'Без данных';
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.keys()].sort(order.compare).map((name, i, all) => {
    const rank = all.length > 1 ? i / (all.length - 1) - .5 : 0;
    const a = tau * (i + .12) / all.length + (side < 0 ? 2.31 : .38);
    const cluster: Vec3 = side < 0
      ? [Math.cos(a) * (all.length > 1 ? 1.18 : .53), .88 * Math.sin(a), .42 * Math.sin(2 * a + .3)]
      : [.61 * Math.cos(a), .48 * Math.sin(a), -.78 + .28 * Math.cos(2 * a)];
    const cloud: Vec3 = [side * .96 + rank * .53, rank * 1.30 + side * .13, -.56 + rank * side * .57];
    const flow: Vec3 = [side * (1.38 + .30 * Math.cos(rank * 2.25)), -1.72 * rank + side * .16, side * (.46 * Math.sin(rank * 3.6) - .21)];
    const color = side === 1 ? '#abb8d2' : (facet === 'rating' && ratings[name]) || palette[i % palette.length];
    return {name, count: counts.get(name)!, color, poses: [cluster, cloud, flow]};
  });
}

function branch(from: Vec3, anchor: Vec3, to: Vec3, t: number, at: number, twist: number, seed: number): Vec3 {
  const inbound = t <= at, s = inbound ? t / at : (t - at) / (1 - at);
  const start = inbound ? from : anchor, end = inbound ? anchor : to;
  const bow = Math.sin(Math.PI * s) ** 2 * twist;
  const angle = tau * s + seed + (inbound ? 0 : .87);
  // The two segments meet at the record. Curvature falls away at both category hubs.
  return [lerp(start[0], end[0], s) + bow * Math.sin(angle),
  lerp(start[1], end[1], s) + bow * Math.cos(angle * .77 + seed),
  lerp(start[2], end[2], s) + bow * Math.sin(angle * 1.3 + .4)];
}

type RecordNode = {group: number; target: number; vertex: number; seed: number; priority: number};
export function buildGraph(items: AtlasEntry[], facet: Facet) {
  const targetFacet: Facet = facet === 'region' ? 'platform' : 'region';
  const groups = makeHubs(items, facet, -1), targets = makeHubs(items, targetFacet, 1);
  const colors = groups.map(g => [1, 3, 5].map(i => parseInt(g.color.slice(i, i + 2), 16) / 255));
  const vertices = new Float32Array(items.length * (samples + 1) * vertexStride);
  const wires = new Uint32Array(items.length * samples * 2), anchors = new Uint32Array(items.length);
  const nodes: RecordNode[] = [];
  const counts = groups.map(() => targets.map(() => 0));
  const buckets = new Map<string, number[]>();
  for (const [index, item] of items.entries()) {
    const group = groups.findIndex(g => g.name === (item[facet] || 'Без данных'));
    const target = targets.findIndex(g => g.name === (item[targetFacet] || 'Без данных'));
    counts[group][target]++;
    const g = groups[group], h = targets[target], rng = seededRandom(hashId(item.id));
    const seed = rng(), az = rng() * tau, latitude = rng() * 2 - 1;
    const radial = Math.sqrt(1 - latitude * latitude), volume = Math.cbrt(rng());
    const dx = radial * Math.cos(az), dz = radial * Math.sin(az);
    const size = (.29 + .60 * Math.sqrt(g.count / items.length)) * (.20 + .80 * volume);
    const cluster: Vec3 = [g.poses[0][0] + dx * size, g.poses[0][1] + latitude * size * .89,
    g.poses[0][2] + dz * size * 1.14];
    const groupOffset = groups.length > 1 ? group / (groups.length - 1) - .5 : 0;
    const targetOffset = targets.length > 1 ? target / (targets.length - 1) - .5 : 0;
    const cloud: Vec3 = [dx * volume * 1.34 + groupOffset * .90, latitude * volume * .95 + targetOffset * .67 + dx * .19,
    dz * volume + groupOffset * .36 - targetOffset * .40];
    const marker = Math.round(samples * (.44 + .29 * rng())), at = marker / samples;
    const first = index * (samples + 1), vertex = first + marker;
    anchors[index] = vertex;
    nodes.push({group, target, vertex, seed, priority: hashId(item.id + '·art')});
    const bucketKey = group + '/' + target;
    if (!buckets.has(bucketKey)) buckets.set(bucketKey, []);
    buckets.get(bucketKey)!.push(index);
    const angle = (group + .19) / groups.length * tau + target * .87 + (rng() - .5) * 1.85;
    const turns = 3.8 + rng() * 2.1, radius = .39 + rng() * .51;
    for (let k = 0; k <= samples; k++) {
      const t = k / samples, envelope = Math.sin(Math.PI * t), phi = angle + turns * t;
      const a = branch(g.poses[0], cluster, h.poses[0], t, at, t <= at ? .16 + size * .23 : .19, az);
      const b = branch(g.poses[1], cloud, h.poses[1], t, at, .12, az);
      const start = g.poses[2], end = h.poses[2];
      const c: Vec3 = [lerp(start[0], end[0], t) + envelope * .18 * Math.sin(phi),
      lerp(start[1], end[1], t) + envelope * (radius * Math.cos(phi) + .14) + .20 * Math.sin(tau * t),
      lerp(start[2], end[2], t) + envelope * radius * 1.35 * Math.sin(phi)];
      vertices.set([...a, ...b, ...c, ...colors[group], index, t, seed, group], (first + k) * vertexStride);
      if (k) wires.set([first + k - 1, first + k], (index * samples + k - 1) * 2);
    }
  }
  // Local mesh edges connect nearby records only inside their real pair of categories.
  const pairs = new Set<number>(), neighbors: number[] = [];
  for (const bucket of buckets.values()) {
    for (const i of bucket) {
      const p = anchors[i] * vertexStride;
      const nearest = bucket.filter(j => j !== i).map(j => {
        const q = anchors[j] * vertexStride;
        return {j, d: (vertices[p] - vertices[q]) ** 2 + (vertices[p + 1] - vertices[q + 1]) ** 2 + (vertices[p + 2] - vertices[q + 2]) ** 2};
      }).sort((a, b) => a.d - b.d).slice(0, 3);
      for (const {j} of nearest) {
        const key = Math.min(i, j) * items.length + Math.max(i, j);
        if (!pairs.has(key)) {
          pairs.add(key);
          neighbors.push(anchors[i], anchors[j]);
        }
      }
    }
  }
  return {
    nodes, groups, targets, targetFacet, counts, vertices, wires, anchors, mesh: new Uint32Array(neighbors),
    detailOrder: nodes.map((_, i) => i).sort((a, b) => nodes[a].priority - nodes[b].priority)
  };
}
export type GraphModel = ReturnType<typeof buildGraph>;

export function tourAt(seconds: number) {
  const span = formSeconds * 3, local = (seconds % span + span) % span;
  const current = Math.floor(local / formSeconds) as Form;
  const next = ((current + 1) % 3) as Form;
  const progress = local / formSeconds - current;
  const blend = ease(clamp((progress - .59) / .41, 0, 1));
  const weights: Vec3 = [0, 0, 0];
  weights[current] = 1 - blend;
  weights[next] = blend;
  return {weights, form: blend > .5 ? next : current};
}

export type GraphPose = {weights: Vec3; sway: Vec3};
export function graphPose(weights: Vec3, time: number): GraphPose {
  return {weights, sway: [.15 * Math.sin(time * .85), .13 * Math.sin(time * .73), .20 * Math.sin(time * .63)]};
}

// Kept in lockstep with the vertex shader for hit tests, portrait tiles and the Canvas 2D renderer.
function deform(x: number, y: number, z: number, pose: GraphPose): Vec3 {
  return [x + pose.sway[0] * Math.sin(1.7 * y + .92 * z),
  y + pose.sway[1] * Math.sin(1.54 * z - 1.22 * x), z + pose.sway[2] * Math.sin(1.38 * x + 1.12 * y)];
}
export function vertexAt(vertices: Float32Array, index: number, pose: GraphPose): Vec3 {
  const p = index * vertexStride, [a, b, c] = pose.weights;
  return deform(vertices[p] * a + vertices[p + 3] * b + vertices[p + 6] * c,
    vertices[p + 1] * a + vertices[p + 4] * b + vertices[p + 7] * c, vertices[p + 2] * a + vertices[p + 5] * b + vertices[p + 8] * c, pose);
}
export function hubAt(hub: Hub, pose: GraphPose): Vec3 {
  const [a, b, c] = hub.poses, [u, v, w] = pose.weights;
  return deform(a[0] * u + b[0] * v + c[0] * w, a[1] * u + b[1] * v + c[1] * w, a[2] * u + b[2] * v + c[2] * w, pose);
}

type Framing = {cx: number; cy: number; scale: number};
export function graphCamera(width: number, height: number, yaw: number, pitch: number, zoom: number, fit?: Framing) {
  const portrait = width < 620 && height > width * 1.08;
  const roll = portrait ? -1.13 : -.10;
  return {
    width, height, scale: (fit?.scale ?? Math.min(width * .25, height * .31)) * zoom,
    cx: fit?.cx ?? width * .50, cy: fit?.cy ?? height * .52,
    yaw: [Math.cos(yaw), Math.sin(yaw)], pitch: [Math.cos(pitch), Math.sin(pitch)], roll: [Math.cos(roll), Math.sin(roll)]
  };
}
export type GraphCamera = ReturnType<typeof graphCamera>;

export function projectNode(x: number, y: number, z: number, c: GraphCamera) {
  const xx = c.yaw[0] * x + c.yaw[1] * z, zz = c.yaw[0] * z - c.yaw[1] * x;
  const yy = c.pitch[0] * y - c.pitch[1] * zz, depth = c.pitch[1] * y + c.pitch[0] * zz;
  const scale = c.scale * 6 / (6 - depth);
  return {x: c.cx + (c.roll[0] * xx - c.roll[1] * yy) * scale, y: c.cy - (c.roll[1] * xx + c.roll[0] * yy) * scale, depth};
}

export function frameGraph(model: GraphModel, width: number, height: number): Framing[] {
  const unit = graphCamera(width, height, -.13, .21, 1, {cx: 0, cy: 0, scale: 1});
  const sides = Math.min(84, Math.max(16, width * .071)), top = Math.min(width < 641 ? 87 : 118, height * .22);
  const bottom = Math.min(width < 641 ? 90 : 71, height * .18);
  return formNames.map((_, form) => {
    if (!model.nodes.length) return {cx: width / 2, cy: height / 2, scale: 1};
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let p = form * 3; p < model.vertices.length; p += vertexStride) {
      const xy = projectNode(model.vertices[p], model.vertices[p + 1], model.vertices[p + 2], unit);
      x0 = Math.min(x0, xy.x);
      x1 = Math.max(x1, xy.x);
      y0 = Math.min(y0, xy.y);
      y1 = Math.max(y1, xy.y);
    }
    const scale = .91 * Math.min((width - sides * 2) / Math.max(.7, x1 - x0), (height - top - bottom) / Math.max(.6, y1 - y0));
    return {scale: Math.max(1, scale), cx: width / 2 - (x0 + x1) * scale / 2, cy: (height + top - bottom) / 2 - (y0 + y1) * scale / 2};
  });
}
export function blendedFrame(frames: Framing[], weights: Vec3): Framing {
  const result = {cx: 0, cy: 0, scale: 0};
  for (let i = 0; i < 3; i++) {
    result.cx += frames[i].cx * weights[i];
    result.cy += frames[i].cy * weights[i];
    result.scale += frames[i].scale * weights[i];
  }
  return result;
}
