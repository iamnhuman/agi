import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../client/brutalist-sound.ts', import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}});
const {setBrutalistHoverEnabled, playBrutalistHover, primeBrutalistAudio, muteBrutalistSounds} = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

test('hover envelopes use the existing master, respect mute, and never queue during audio unlock', async t => {
  const tones = [], voices = [];
  let now = 500, ctx, finishResume;
  t.mock.method(performance, 'now', () => now);
  const gain = () => ({gain: {value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect(node) {return node;}, disconnect() {this.detached = true;} });
  class Audio {
    state = 'suspended'; currentTime = 1; destination = {};
    constructor() {ctx = this;}
    createGain() {
      const g = gain();
      voices.push(g);
      return g;
    }
    createOscillator() {return {frequency: {setValueAtTime: hz => tones.push(hz), exponentialRampToValueAtTime() {} }, start() {}, stop() {}, connect(node) {return node;} };}
    resume() {
      return new Promise(resolve => {
        finishResume = () => {
          this.state = 'running';
          resolve();
        };
      });
    }
  }
  globalThis.document = {hidden: false};
  globalThis.window = {AudioContext: Audio};
  t.after(() => {
    muteBrutalistSounds();
    delete globalThis.document;
    delete globalThis.window;
  });
  playBrutalistHover();
  assert.equal(ctx, undefined);
  setBrutalistHoverEnabled(true);
  playBrutalistHover();
  assert.equal(ctx.state, 'suspended');
  assert.equal(finishResume, undefined);
  primeBrutalistAudio();
  finishResume();
  await Promise.resolve();
  assert.equal(tones.length, 0);
  playBrutalistHover();
  assert.deepEqual(tones, [790, 1620]);
  now += 45;
  playBrutalistHover();
  assert.equal(tones.length, 2);
  now += 47;
  playBrutalistHover();
  assert.equal(tones.length, 4);
  document.hidden = true;
  now += 120;
  playBrutalistHover();
  assert.equal(tones.length, 4);
  muteBrutalistSounds();
  document.hidden = false;
  now += 150;
  playBrutalistHover();
  assert.equal(tones.length, 4);
  assert.equal(voices[0].detached, true);
  setBrutalistHoverEnabled(true);
  playBrutalistHover();
  assert.equal(tones.length, 6);
});
