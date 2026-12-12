import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../app/card-name-scroll.ts', import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {connectCardNameScroll} = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

function makeCard(t, nameWidth, apertureWidth, reducedMotion = false) {
 const previousObserver = globalThis.ResizeObserver;
 const callbacks = new Set();
 globalThis.ResizeObserver = class {
  constructor(callback) {this.callback = callback;}
  observe() {callbacks.add(this.callback);}
  disconnect() {callbacks.delete(this.callback);}
 };
 t.after(() => {
  if (previousObserver === undefined) delete globalThis.ResizeObserver;
  else globalThis.ResizeObserver = previousObserver;
 });

 const card = new EventTarget();
 card.matches = () => false;
 const sizes = {nameWidth, apertureWidth};
 const animations = [];
 const track = {
  firstElementChild:{getBoundingClientRect:() => ({left:0,width:sizes.nameWidth})},
  lastElementChild:{getBoundingClientRect:() => ({left:sizes.nameWidth + 9,width:sizes.nameWidth})},
  animate(keyframes, options) {
   const animation = {keyframes,options,canceled:false,cancel(){this.canceled = true;}};
   animations.push(animation);
   return animation;
  },
 };
 const screen = {
  ownerDocument:{defaultView:{matchMedia:query=>({matches:reducedMotion && query==='(prefers-reduced-motion: reduce)'})}},
  closest:selector => selector === '.artist-card' ? card : null,
  querySelector:selector => selector === '.card-name-track' ? track : null,
  getBoundingClientRect:() => ({width:sizes.apertureWidth}),
  dataset:{},
 };
 const disconnect = connectCardNameScroll(screen);
 if (disconnect) t.after(disconnect);
 const dispatch = (type, properties={}) => {
  card.dispatchEvent(Object.assign(new Event(type), properties));
 };
 return {screen,sizes,animations,dispatch,resize:() => callbacks.forEach(callback => callback())};
}

test('hovering the card moves the overflowing name to the right until the pointer leaves', t => {
 const {screen,animations,dispatch} = makeCard(t, 163.5, 108);
 dispatch('pointerenter', {pointerType:'touch'});
 assert.equal(animations.length, 0);
 dispatch('pointerenter', {pointerType:'mouse'});
 assert.equal(screen.dataset.scrolling, 'true');
 assert.deepEqual(animations[0].keyframes, [
  {transform:'translateX(-172.5px)'},
  {transform:'translateX(0px)'},
 ]);
 assert.equal(animations[0].options.iterations, Infinity);
 dispatch('pointerleave');
 assert.equal(animations[0].canceled, true);
 assert.equal(screen.dataset.scrolling, undefined);
});

test('a fitting name only starts moving if it becomes clipped during card focus', t => {
 const {screen,sizes,animations,dispatch,resize} = makeCard(t, 100, 100);
 dispatch('focusin');
 assert.equal(animations.length, 0);
 sizes.apertureWidth = 90;
 resize();
 assert.equal(screen.dataset.scrolling, 'true');
 resize();
 assert.equal(animations.length, 1);
 sizes.apertureWidth = 108;
 resize();
 assert.equal(animations[0].canceled, true);
 assert.equal(screen.dataset.scrolling, undefined);
 dispatch('focusout', {relatedTarget:null});
 sizes.apertureWidth = 90;
 resize();
 assert.equal(animations.length, 1);
});

test('hovering still starts the requested name scroll with reduced motion enabled', t => {
 const {screen,animations,dispatch} = makeCard(t, 160, 96, true);
 dispatch('pointerenter', {pointerType:'mouse'});
 assert.equal(animations.length, 1);
 assert.equal(screen.dataset.scrolling, 'true');
});
