import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../client/vhs-frame.ts', import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}});
const {paintVhsFrame} = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

function frame() {
  const width = 288, height = 288;
  return {width, height, data: new Uint8ClampedArray(width * height * 4)};
}

test('VHS tracking travels over the portrait beyond the first second and keeps the source intact', () => {
  const original = frame(), output = frame();
  original.data.fill(100);
  for (const calm of [false, true]) {
    const strongestLine = seconds => {
      paintVhsFrame(original, output, seconds, calm);
      const rows = Array.from({length: output.height}, (_, y) => {
        let noise = 0;
        for (let x = 0; x < output.width; x++) {
          const index = (y * output.width + x) * 4;
          noise += Math.abs(output.data[index] - 100);
          assert.equal(output.data[index + 3], 100);
        }
        return noise;
      });
      return rows.indexOf(Math.max(...rows.slice(0, 265)));
    };
    const first = strongestLine(3 / (calm ? .55 : 1));
    const second = strongestLine(3.7 / (calm ? .55 : 1));
    assert.ok(first - second > 55);
  }
  assert.ok(original.data.every(value => value === 100));
});
