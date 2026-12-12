import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

async function moduleFor(name) {
  const source = await readFile(new URL('../client/' + name + '.ts', import.meta.url), 'utf8');
  const {outputText} = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}});
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
}
const {indexLayout, connectPosterTitle} = await moduleFor('brutalist-poster-layout');
const {videoFrame} = await moduleFor('brutalist-video-crop');

test('the default grid fits nine desktop cards and fewer on small screens, with room for manual zoom', () => {
  const desktop = indexLayout(1164, 16.85, 112, false);
  assert.equal(desktop.base, 9);
  assert.ok(desktop.max > desktop.base);
  assert.equal(indexLayout(947, 14.35, 92, false).base, 9);
  assert.equal(indexLayout(760, 12, 112, false).base, 6);
  assert.equal(indexLayout(366, 12, 112, true).base, 2);
});

test('the whole card reveals only clipped text, tracks resizing and resets after hover or focus', t => {
  let resize;
  const original = {ResizeObserver: globalThis.ResizeObserver, getComputedStyle: globalThis.getComputedStyle};
  t.after(() => Object.assign(globalThis, original));
  globalThis.ResizeObserver = class {
    constructor(callback) {resize = callback;}
    observe() {}
    disconnect() {}
  };
  globalThis.getComputedStyle = () => ({fontSize: '15px'});
  const card = new EventTarget();
  card.matches = () => false;
  const animations = [];
  const track = {
    parentElement: {clientWidth: 95}, offsetWidth: 95, dataset: {}, closest: () => card,
    animate(frames, options) {
      const animation = {frames, options, cancel() {this.cancelled = true;}};
      animations.push(animation);
      return animation;
    },
  };
  const disconnect = connectPosterTitle(track);
  const hover = () => card.dispatchEvent(Object.assign(new Event('pointerenter'), {pointerType: 'mouse'}));
  hover();
  assert.equal(animations.length, 0);
  track.offsetWidth = 171;
  resize();
  assert.equal(animations[0].frames.at(-1).transform, 'translateX(-76px)');
  assert.equal(animations[0].options.direction, 'alternate');
  card.dispatchEvent(new Event('pointerleave'));
  assert.ok(animations[0].cancelled);
  assert.equal(track.dataset.reading, undefined);
  card.dispatchEvent(new Event('focusin'));
  assert.equal(animations.length, 2);
  track.parentElement.clientWidth = 180;
  resize();
  assert.ok(animations[1].cancelled);
  disconnect();
  hover();
  assert.equal(track.dataset.reading, undefined);
});

test('black bars are trimmed independently of aspect ratio, preserving unpadded and dark frames', () => {
  function sample(x, y, colour = 120) {
    const data = new Uint8ClampedArray(128 * 128 * 4);
    for (let i = 0; i < data.length; i += 4) {
      const col = i / 4 % 128, row = Math.floor(i / 512);
      const inside = col >= x && col < 128 - x && row >= y && row < 128 - y;
      data.set([inside ? colour : 2, 3, 3, 255], i);
    }
    return videoFrame({width: 128, height: 128, data});
  }
  const full = {x: 0, y: 0, width: 1, height: 1};
  assert.deepEqual(sample(0, 0), full);
  assert.deepEqual(sample(0, 0, 5), full);
  const saluki = sample(0, 16);
  assert.equal(saluki.width, 1);
  assert.ok(saluki.y >= .125 && saluki.y + saluki.height <= .875);
  const inset = sample(12, 24);
  assert.ok(inset.x > 0 && inset.y > 0 && inset.width < 1 && inset.height < 1);
});
