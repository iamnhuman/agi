import {clamp} from './brutalist-field-layout';
import {imageFrame} from './brutalist-video-crop';
import type {AtlasEntry} from './brutalist-prints';
import type {GraphModel, GraphPose} from './brutalist-graph-model';
import type {ScreenPoint} from './brutalist-graph-renderer';

export function createGraphArt(redraw: () => void) {
  const tiles = new Map<string, HTMLCanvasElement>(), pending = new Map<string, HTMLImageElement>(), failed = new Set<string>();
  function cancel(url: string, img: HTMLImageElement) {
    img.onload = img.onerror = null;
    img.removeAttribute('src');
    pending.delete(url);
  }
  return {
    get(entry: AtlasEntry) {
      const src = [entry.image, entry.fallbackImage].find(s => s && !failed.has(s));
      if (!src) return;
      const tile = tiles.get(src);
      if (tile) {
        tiles.delete(src);
        tiles.set(src, tile);
        return tile;
      }
      if (pending.has(src) || pending.size >= 5) return;
      const img = new Image();
      if (entry.trimBars && src.startsWith('https://i.ytimg.com/')) img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      pending.set(src, img);
      const settle = (ok: boolean) => {
        pending.delete(src);
        img.onload = img.onerror = null;
        if (ok && img.naturalWidth && img.naturalHeight) {
          const small = document.createElement('canvas');
          small.width = small.height = 80;
          const frame = imageFrame(img, entry.trimBars);
          const width = frame.width * img.naturalWidth, height = frame.height * img.naturalHeight;
          const cut = Math.min(width, height);
          small.getContext('2d')?.drawImage(img, frame.x * img.naturalWidth + (width - cut) / 2,
            frame.y * img.naturalHeight + (height - cut) * .38, cut, cut, 0, 0, 80, 80);
          tiles.set(src, small);
          if (tiles.size > 240) tiles.delete(tiles.keys().next().value!);
        } else failed.add(src);
        redraw();
      };
      img.onload = () => settle(true);
      img.onerror = () => settle(false);
      img.src = src;
    },
    retain(items: AtlasEntry[]) {
      const urls = new Set(items.flatMap(item => [item.image, item.fallbackImage]));
      for (const [url, img] of pending) if (!urls.has(url)) cancel(url, img);
    },
    dispose() {
      for (const [url, img] of pending) cancel(url, img);
      tiles.clear();
      failed.clear();
    },
  };
}
export type GraphArt = ReturnType<typeof createGraphArt>;
export type Tile = {index: number; size: number; depth: number; image: HTMLCanvasElement};
type Bounds = {x: number; y: number; width: number; height: number};
const tau = Math.PI * 2;

function fits(box: Bounds, others: Bounds[]) {
  return !others.some(b => box.x < b.x + b.width + 4 && b.x < box.x + box.width + 4 && box.y < b.y + b.height + 3 && b.y < box.y + box.height + 3);
}

export function drawGraphDetail(ctx: CanvasRenderingContext2D, model: GraphModel, entries: AtlasEntry[], art: GraphArt,
  nodes: ScreenPoint[], sources: ScreenPoint[], destinations: ScreenPoint[], pose: GraphPose,
  width: number, height: number, zoom: number, active: number, group: number, time: number, film: boolean) {
  const cloud = pose.weights[1], compact = width < 640, record = entries[active], tiles: Tile[] = [];
  const occupied: Bounds[] = [];
  const onScreen = (p: ScreenPoint) => p.x > 2 && p.y > 2 && p.x < width - 2 && p.y < height - 2;
  const alpha = (color: string, opacity: number) => color + Math.round(clamp(opacity, 0, 1) * 255).toString(16).padStart(2, '0');
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 1;
  for (const [i, h] of model.groups.entries()) {
    const p = sources[i];
    if (!onScreen(p) || group >= 0 && i !== group) continue;
    const radius = (18 + Math.sqrt(h.count / model.nodes.length) * 56) * Math.min(1.7, zoom) * (compact ? .72 : 1);
    const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
    halo.addColorStop(0, alpha(h.color, .19));
    halo.addColorStop(.26, alpha(h.color, .10 * (1 - .65 * cloud)));
    halo.addColorStop(1, alpha(h.color, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(p.x - radius, p.y - radius, 2 * radius, 2 * radius);
  }

  const limit = Math.round((compact ? 11 : 20) + cloud * (compact ? 102 : 171) + clamp(zoom - 1, 0, 2) * 12);
  const candidates = active >= 0 ? [active, ...model.detailOrder] : model.detailOrder;
  let admitted = 0;
  for (const i of candidates) {
    if (admitted >= limit) break;
    if (i === active && admitted > 0) continue;
    const n = model.nodes[i], p = nodes[i];
    if (!onScreen(p) || (group >= 0 && n.group !== group) || !(entries[i].image || entries[i].fallbackImage)) continue;
    admitted++;
    const image = art.get(entries[i]);
    if (!image) continue;
    const perspective = 6 / (6 - p.depth);
    const size = i === active ? (compact ? 36 : 48) : clamp((8 + 9 * n.seed + 12 * cloud) * perspective * Math.sqrt(zoom) * (compact ? .80 : 1), 5, 51);
    tiles.push({index: i, size, image, depth: p.depth});
  }
  tiles.sort((a, b) => Number(a.index === active) - Number(b.index === active) || a.depth - b.depth);
  if (film) ctx.filter = 'sepia(.19) saturate(.84) contrast(.95)';
  for (const tile of tiles) {
    const i = tile.index, p = nodes[i], color = model.groups[model.nodes[i].group].color, s = tile.size;
    ctx.globalAlpha = i === active ? 1 : clamp(.63 + .18 * cloud + .10 * p.depth, .35, 1);
    ctx.fillStyle = alpha(color, i === active ? .95 : .60);
    ctx.fillRect(p.x - s / 2 - .8, p.y - s / 2 - .8, s + 1.6, s + 1.6);
    ctx.drawImage(tile.image, p.x - s / 2, p.y - s / 2, s, s);
  }
  ctx.filter = 'none';
  ctx.globalAlpha = 1;
  // Preserve space for the selected work before drawing the passive annotations.
  if (record && onScreen(nodes[active])) {
    const p = nodes[active], w = Math.min(compact ? 170 : 248, width * .52);
    const x = clamp(p.x + 24 + w > width ? p.x - 23 - w : p.x + 23, 3, width - w - 3), y = clamp(p.y - 21, 16, height - 14);
    occupied.push({x: x - 3, y: y - 11, width: w + 6, height: 23});
  }
  for (const [side, hubs] of [model.groups, model.targets].entries()) {
    for (const [i, h] of hubs.entries()) {
      const p = (side ? destinations : sources)[i];
      if (!onScreen(p)) continue;
      ctx.globalAlpha = !side && group >= 0 && i !== group ? .28 : .96;
      ctx.strokeStyle = h.color;
      ctx.fillStyle = '#0b0b14';
      ctx.lineWidth = 1.2;
      const radius = (side ? 4.7 : 6.3) + .65 * Math.sin(time * .92 + i);
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, tau);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = h.color;
      ctx.fillRect(p.x - 1.35, p.y - 1.35, 2.7, 2.7);
      const label = h.name + '  ' + h.count;
      ctx.font = '570 ' + (compact ? 10 : 11) + 'px Inter, sans-serif';
      const w = Math.ceil(ctx.measureText(label).width) + 13, left = p.x < width * .5;
      const x = clamp(p.x + (left ? -17 - w : 17), 3, width - 3 - w);
      for (const shift of [left ? -15 : 15, left ? 17 : -17, 33, -34]) {
        const y = clamp(p.y + shift, 10, height - 12);
        const box = {x, y: y - 9, width: w, height: 21};
        if (!fits(box, occupied)) continue;
        occupied.push(box);
        const edge = left ? x + w : x;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(edge + (left ? 4 : -4), y);
        ctx.lineTo(edge, y);
        ctx.stroke();
        ctx.fillStyle = '#101018ec';
        ctx.fillRect(x, y - 9, w, 18);
        ctx.fillStyle = '#eeedf4';
        ctx.fillText(label, x + 6, y);
        if (side) {
          let start = x;
          model.groups.forEach((g, k) => {
            const part = w * model.counts[k][i] / h.count;
            if (part) {
              ctx.fillStyle = g.color;
              ctx.fillRect(start, y + 9, part, 1.7);
              start += part;
            }
          });
        }
        break;
      }
    }
  }
  ctx.globalAlpha = 1;
  let shown = 0;
  const maxLabels = Math.round((compact ? 2 : 5) + Math.max(0, zoom - 1) * 2);
  for (const i of model.detailOrder) {
    if (shown >= maxLabels) break;
    const p = nodes[i], n = model.nodes[i];
    if (i === active || !onScreen(p) || (group >= 0 && n.group !== group)) continue;
    // Keep the small labels away from the search, legend and bottom controls.
    if (p.y < (compact ? 84 : 102) || p.y > height - 61 || (p.x < width * .35 && p.y < (compact ? 110 : 165))) continue;
    ctx.font = '500 ' + (compact ? 9 : 10) + 'px ui-monospace, monospace';
    const name = entries[i].name;
    const w = ctx.measureText(name).width + 8;
    if (w > Math.min(152, width * .33)) continue;
    const left = p.x > width * .65, x = p.x + (left ? -21 - w : 21), y = p.y - 17;
    const box = {x, y: y - 7, width: w, height: 14};
    if (x < 2 || x + w > width - 2 || !fits(box, occupied)) continue;
    occupied.push(box);
    shown++;
    ctx.strokeStyle = alpha(model.groups[n.group].color, .65);
    ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(left ? x + w : x, y);
    ctx.stroke();
    ctx.fillStyle = '#0b0c14d9';
    ctx.fillRect(x, y - 7, w, 14);
    ctx.fillStyle = '#d5d4df';
    ctx.fillText(name, x + 4, y);
  }
  if (record && onScreen(nodes[active])) {
    const p = nodes[active], box = occupied[0], color = model.groups[model.nodes[active].group].color;
    ctx.font = '600 12px Inter, sans-serif';
    let label = record.name;
    if (ctx.measureText(label).width > box.width - 16) {
      while (label && ctx.measureText(label + '…').width > box.width - 16) label = label.slice(0, -1);
      label += '…';
    }
    const w = Math.ceil(ctx.measureText(label).width) + 13, y = box.y + 11;
    const x = p.x > box.x + box.width ? box.x + box.width - w - 3 : box.x + 3;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x > x + w ? x + w : x, y);
    ctx.stroke();
    ctx.fillStyle = '#141320';
    ctx.fillRect(x, y - 11, w, 22);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x + 6, y);
  }
  ctx.restore();
  return tiles;
}
