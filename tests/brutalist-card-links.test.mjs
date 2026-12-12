import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../client/brutalist-card-link.ts', import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}});
const {cardHash, cardHref, cardFromHash, connectRecordKeys} = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

test('a shared card opens in its own archive and keeps the deployment path and logo choice', () => {
  for (const mode of ['artists','screenings']) {
    const id = 'ИИ/1 #?%';
    const address = new URL(cardHref('https://example.org/archive/brutalist.html?view=index&logo=ribbon#year-2026', mode, id));
    assert.equal(address.pathname, '/archive/brutalist.html');
    assert.equal(address.search, '?logo=ribbon');
    assert.equal(address.hash, cardHash(mode, id));
    assert.deepEqual(cardFromHash(address.hash), {mode, id});
  }
  for (const hash of ['#artists', '#year-2024', '#screenings/', '#artists/x/y', '#artists/%xx']) assert.equal(cardFromHash(hash), null);
});

test('document shortcuts forward each arrow independently to the active scene', t => {
  const doc = new EventTarget();
  doc.body = doc;
  globalThis.document = doc;
  const listeners = new AbortController();
  t.after(() => { listeners.abort(); delete globalThis.document; });
  const received = [];
  let paused = false;
  connectRecordKeys({closest: () => null, focus() {}}, '.record', key => received.push(key), () => paused, {signal: listeners.signal});
  const press = (key, extra = {}) => doc.dispatchEvent(Object.assign(new Event('keydown', {cancelable: true}), {key}, extra));
  const arrows = ['ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight'];
  for (const key of arrows) assert.equal(press(key), false);
  assert.equal(press('Enter'), true);
  assert.equal(press('ArrowDown', {shiftKey: true}), true);
  paused = true;
  assert.equal(press('ArrowUp'), true);
  assert.deepEqual(received, arrows);
});
