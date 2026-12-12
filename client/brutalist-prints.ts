import type {ArtistRating} from '@/lib/types';
import type {Mount} from './brutalist-field-layout';
import {imageFrame} from './brutalist-video-crop';

export type AtlasEntry = {
  id: string; name: string; image: string; fallbackImage?: string; trimBars?: boolean;
  label: string; detail: string; rating?: ArtistRating; platform?: string; region?: string; year?: string; contain?: boolean;
  href: string; action: string; onOpen?: () => void; editHref?: string;
};
export type FieldPrint = {
  paper: HTMLCanvasElement; revision: number; baseRevision: number;
  titlePatch?: {y: number; pixels: HTMLCanvasElement};
};
const ratingColor = {A: '#ffb29c', AA: '#d2bbff', AAA: '#f8d688', 'AAA+': '#ace7bc'};
const grounds = [['#444d65', '#181a29'], ['#735b51', '#2a2025'], ['#49635f', '#182626'], ['#635771', '#251e31']];
const units = 240;
const margin = 17;
const textWidth = units - 2 * margin;

function fittingPrefix(ctx: CanvasRenderingContext2D, letters: string[], suffix = '') {
  let low = 0, high = letters.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (ctx.measureText(letters.slice(0, mid).join('') + suffix).width <= textWidth) low = mid;
    else high = mid - 1;
  }
  return letters.slice(0, low).join('');
}

function singleLine(ctx: CanvasRenderingContext2D, text: string) {
  return ctx.measureText(text).width <= textWidth ? text : fittingPrefix(ctx, Array.from(text), '…') + '…';
}

function makePrint(entry: AtlasEntry, mount: Mount, film: boolean, invalidate: () => void) {
  const paper = document.createElement('canvas');
  const ctx = paper.getContext('2d');
  const print: FieldPrint = {paper, revision: 0, baseRevision: 0};
  const aspect = mount.height / mount.width, height = units * aspect;
  const sources = [...new Set([entry.image, entry.fallbackImage].filter((src): src is string => !!src))];
  const initial = Array.from(entry.name.trim()).slice(0, 2).join('').toLocaleUpperCase('ru');
  const colors = grounds[Array.from(entry.id).reduce((sum, c) => sum + c.charCodeAt(0), 0) % grounds.length];
  let artwork: HTMLCanvasElement | null = null;
  let loadedWidth = 0, sourceIndex = 0;
  let finishLoad: (() => void) | null = null;

  const headingSize = 30;
  const baseline = height - margin - (entry.detail ? 20 : 0);
  let active = false, overflow = 0, lastOffset = -1;
  let cleanBand: HTMLCanvasElement | undefined;

  function heading(ink: CanvasRenderingContext2D) {
    ink.font = '820 ' + headingSize + 'px Inter, sans-serif';
    ink.letterSpacing = '-1.2px'; ink.textAlign = 'left'; ink.fillStyle = '#fffdf8';
  }

  // Only the title band is repainted and uploaded while a long name is moving.
  function writeBand(offset: number) {
    const patch = print.titlePatch;
    const ink = patch?.pixels.getContext('2d');
    if (!patch || !ink || !cleanBand || !ctx) return;
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.drawImage(cleanBand, 0, 0);
    ink.setTransform(paper.width / units, 0, 0, paper.height / height, 0, -patch.y);
    ink.save();
    ink.beginPath(); ink.rect(margin, 0, textWidth, height); ink.clip();
    heading(ink); ink.fillText(entry.name, margin - offset, baseline); ink.restore();
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(patch.pixels, 0, patch.y); ctx.restore();
    lastOffset = offset;
    print.revision++;
  }

  function paint() {
    if (!ctx) return;
    ctx.setTransform(paper.width / units, 0, 0, paper.height / height, 0, 0);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = '0px';
    if (artwork) {
      ctx.drawImage(artwork, 0, 0, units, height);
    } else {
      const ink = ctx.createLinearGradient(0, 0, units, height);
      ink.addColorStop(0, colors[0]); ink.addColorStop(1, colors[1]);
      ctx.fillStyle = ink; ctx.fillRect(0, 0, units, height);
      ctx.fillStyle = '#f1eeec'; ctx.textAlign = 'center';
      ctx.font = '800 92px Inter, sans-serif';
      ctx.fillText(initial, units / 2, height * .46, units * .88);
      ctx.textAlign = 'left';
    }

    const shade = ctx.createLinearGradient(0, height * .30, 0, height);
    shade.addColorStop(0, 'rgba(6,7,13,0)'); shade.addColorStop(.32, 'rgba(6,7,13,.19)');
    shade.addColorStop(.68, 'rgba(6,7,13,.77)'); shade.addColorStop(1, 'rgba(5,6,12,.97)');
    ctx.fillStyle = shade; ctx.fillRect(0, height * .30, units, height * .70);

    // The smaller credit and the accent line frame the title on the same photograph.
    const detailY = height - margin;
    ctx.fillStyle = '#dedee2'; ctx.font = '480 12px Inter, sans-serif';
    if (entry.detail) ctx.fillText(singleLine(ctx, entry.detail), margin, detailY);
    heading(ctx);
    overflow = Math.max(0, ctx.measureText(entry.name).width - textWidth);
    ctx.letterSpacing = '1.25px'; ctx.font = '700 9px Inter, sans-serif';
    ctx.fillStyle = entry.rating ? ratingColor[entry.rating] : '#ffb29c';
    const label = [entry.label, entry.rating].filter(Boolean).join('  ·  ').toLocaleUpperCase('ru');
    ctx.fillText(singleLine(ctx, label), margin, baseline - headingSize * .89 - 5);
    print.titlePatch = undefined; cleanBand = undefined; lastOffset = -1;
    print.baseRevision++; print.revision++;
    if (active && overflow > 0) {
      const y = Math.floor((baseline - headingSize * 1.1) * paper.height / height);
      const bottom = Math.ceil((baseline + headingSize * .35) * paper.height / height);
      cleanBand = document.createElement('canvas');
      cleanBand.width = paper.width; cleanBand.height = bottom - y;
      cleanBand.getContext('2d')?.drawImage(paper, 0, y, paper.width, bottom - y, 0, 0, paper.width, bottom - y);
      const pixels = document.createElement('canvas');
      pixels.width = paper.width; pixels.height = bottom - y;
      print.titlePatch = {y, pixels};
      writeBand(0);
    } else {
      heading(ctx); ctx.fillText(singleLine(ctx, entry.name), margin, baseline);
    }
    ctx.letterSpacing = '0px';
  }

  function marquee(seconds: number) {
    if (active !== (seconds >= 0)) {
      active = seconds >= 0;
      if (overflow > 0) paint();
    }
    if (!active || !print.titlePatch || !overflow) return;
    const travel = overflow / 36, hold = .65;
    const phase = seconds % (2 * (travel + hold));
    const position = Math.min(travel, Math.max(0, Math.min(phase - hold, 2 * (travel + hold) - phase)));
    const offset = Math.min(overflow, Math.round(position * 36 * 2) / 2);
    if (offset !== lastOffset) writeBand(offset);
  }

  function resize(width: number) {
    if (paper.width === width && print.revision) return;
    paper.width = width; paper.height = Math.round(width * aspect);
    if (artwork && width < artwork.width) {
      const small = document.createElement('canvas');
      small.width = paper.width; small.height = paper.height;
      small.getContext('2d')?.drawImage(artwork, 0, 0, small.width, small.height);
      artwork = small; loadedWidth = width;
    }
    paint();
  }

  function develop(image: HTMLImageElement) {
    artwork ??= document.createElement('canvas');
    const w = artwork.width = paper.width, h = artwork.height = paper.height;
    const ink = artwork.getContext('2d');
    if (!ink) return;
    ink.fillStyle = colors[1]; ink.fillRect(0, 0, w, h);
    ink.save();
    if (film) ink.filter = 'sepia(.19) saturate(.84) contrast(.95)';
    const iw = image.naturalWidth, ih = image.naturalHeight;
    if (entry.contain) {
      const artHeight = w * ih / iw;
      // Continue the actual last row, including its horizontal variation, behind the caption.
      if (artHeight < h) ink.drawImage(image, 0, ih - 1, iw, 1, 0, Math.max(0, artHeight - 1), w, h - artHeight + 1);
      ink.drawImage(image, 0, 0, w, artHeight);
    } else {
      const frame = imageFrame(image, entry.trimBars);
      const sw = frame.width * iw, sh = frame.height * ih;
      const fit = Math.max(w / sw, h / sh);
      ink.drawImage(image, frame.x * iw, frame.y * ih, sw, sh, (w - sw * fit) / 2, (h - sh * fit) * .36, sw * fit, sh * fit);
    }
    ink.restore(); loadedWidth = w; paint();
  }

  function load(done: () => void) {
    const image = new Image();
    image.crossOrigin = 'anonymous'; image.decoding = 'async'; image.referrerPolicy = 'no-referrer';
    const finish = () => {
      image.onload = image.onerror = null;
      finishLoad = null; done(); invalidate();
    };
    finishLoad = () => { image.onload = image.onerror = null; image.removeAttribute('src'); finish(); };
    image.onload = () => { if (image.naturalWidth && image.naturalHeight) develop(image); else sourceIndex++; finish(); };
    image.onerror = () => { sourceIndex++; finish(); };
    image.src = sources[sourceIndex];
  }

  return {print, paint, resize, load, marquee, lastSeen: 0, priority: 0,
    needsImage: () => !finishLoad && !!sources[sourceIndex] && loadedWidth < paper.width,
    dispose() { finishLoad?.(); artwork = null; paper.width = paper.height = 1; },
  };
}

export function createPrintCache(invalidate: () => void, forget: (print: FieldPrint) => void) {
  const entries = new Map<number, ReturnType<typeof makePrint>>();
  let loading = 0;
  function remove(index: number, record: ReturnType<typeof makePrint>) {
    forget(record.print); record.dispose(); entries.delete(index);
  }
  return {
    get(entry: AtlasEntry, mount: Mount, film: boolean, frame: number, pixels: number, titleSeconds = -1) {
      let record = entries.get(mount.index);
      const width = pixels <= 78 ? 72 : pixels <= 205 ? 192 : pixels <= 475 ? 448 : 896;
      if (!record) {
        record = makePrint(entry, mount, film, invalidate);
        entries.set(mount.index, record); record.resize(width);
      } else if (width > record.print.paper.width || (width < record.print.paper.width && pixels < record.print.paper.width * .33)) {
        record.resize(width);
      }
      record.marquee(titleSeconds);
      record.lastSeen = frame; record.priority = pixels;
      return record.print;
    },
    trim(frame: number) {
      const waiting = [];
      for (const [index, record] of entries) {
        if (record.lastSeen === frame && record.needsImage()) waiting.push(record);
        else if (entries.size > 40 && record.lastSeen < frame - 2) remove(index, record);
      }
      if (loading >= 6 || !waiting.length) return;
      waiting.sort((a, b) => b.priority - a.priority);
      for (const record of waiting.slice(0, 6 - loading)) {
        loading++; record.load(() => { loading--; });
      }
    },
    refresh() { for (const record of entries.values()) record.paint(); invalidate(); },
    clear() { for (const [index, record] of entries) remove(index, record); },
  };
}
