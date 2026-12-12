import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../client/brutalist-field-layout.ts', import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}});
const {layoutField, projectField, pickMount, baseScale, zoomAround, limitCamera, overviewCamera, verticalNeighbor, minZoom, maxZoom} =
  await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const still = {x: 0, y: 0};

test('vertical arrows follow geometry, skip same-row cards and stop at an edge', () => {
  const center = {x: 10, y: 50};
  const points = [center, {x: 40, y: 47}, {x: 9, y: 81}, {x: 11, y: 20}, null, center];
  assert.equal(verticalNeighbor(points, 0, center, -1), 3);
  assert.equal(verticalNeighbor(points, 0, center, 1), 2);
  assert.equal(verticalNeighbor(points, 3, center, -1), 3);
  assert.equal(verticalNeighbor(points, 2, center, 1), 2);
  assert.equal(verticalNeighbor(points, -1, center, -1), 3);
  assert.equal(verticalNeighbor([null, center], 0, center, 1), 1);
  assert.equal(verticalNeighbor([], -1, center, 1), -1);
});

test('successive vertical moves favour the starting column on a staggered wall', () => {
  const points = [{x: 0, y: 0}, {x: 15, y: 30}, {x: 25, y: 51}, {x: 2, y: 60}];
  const first = verticalNeighbor(points, 0, points[0], 1);
  assert.equal(first, 1);
  assert.equal(verticalNeighbor(points, first, points[0], 1, points[0].x), 3);
});

test('vertical neighbours remain reachable beyond the zoomed viewport', () => {
  const size = {width: 1280, height: 720};
  for (const [mode, count] of [['artists', catalog.artists.length], ['screenings', catalog.videos.length]]) {
    const wall = layoutField(count, mode, false);
    const origin = wall.mounts[0], camera = {...wall.home, zoom: maxZoom};
    const visible = projectField(wall, camera, size, still, 0, 1);
    for (const direction of [-1, 1]) {
      const index = verticalNeighbor(wall.mounts, 0, camera, direction);
      assert.ok((wall.mounts[index].y - origin.y) * direction > 0);
      assert.ok(!visible.some(face => face.mount.index === index));
    }
  }
});

test('every filtered record occupies one reachable, selectable position on both layouts', () => {
  for (const size of [{width: 1380, height: 800}, {width: 390, height: 702}]) {
    for (const [mode, count] of [['artists', catalog.artists.length], ['screenings', catalog.videos.length]]) {
      const layout = layoutField(count, mode, size.width < 640);
      assert.equal(layout.mounts.length, count);
      assert.equal(new Set(layout.mounts.map(m => [m.x, m.y].join(','))).size, count);
      for (const mount of layout.mounts) {
        const camera = limitCamera({x: mount.x, y: mount.y, zoom: 1.8}, layout);
        assert.equal(camera.x, mount.x);
        assert.equal(camera.y, mount.y);
        const scene = projectField(layout, camera, size, still, mount.index, 1);
        assert.equal(pickMount(scene, {x: size.width / 2, y: size.height / 2}), mount.index);
        assert.ok(scene.length < count);
      }
    }
  }
});

test('both atlases open and reset at 18% on wide and compact screens', () => {
  for (const compact of [false, true]) {
    for (const [mode, count] of [['artists', catalog.artists.length], ['screenings', catalog.videos.length]]) {
      const layout = layoutField(count, mode, compact);
      assert.equal(layout.home.zoom, .18);
      assert.deepEqual(limitCamera(layout.home, layout), layout.home);
    }
  }
});

test('empty and short search results frame the actual matches', () => {
  const size = {width: 1024, height: 720};
  for (const count of [0, 1, 2, 3]) {
    const layout = layoutField(count, 'artists', false);
    assert.ok(Object.values(layout.home).every(Number.isFinite));
    if (count) assert.ok(layout.home.zoom >= 1);
    const scene = projectField(layout, layout.home, size, still, -1, 0);
    assert.equal(scene.length, count);
    assert.equal(pickMount(scene, {x: -800, y: -800}), -1);
    if (count === 1) assert.equal(pickMount(scene, {x: size.width / 2, y: size.height / 2}), 0);
  }
});

test('pinch and wheel preserve the world point under the gesture and respect both zoom limits', () => {
  const layout = layoutField(90, 'screenings', false);
  const size = {width: 1190, height: 720}, anchor = {x: 303, y: 490};
  const worldAt = camera => ({
    x: camera.x + (anchor.x - size.width / 2) / (baseScale(size) * camera.zoom),
    y: camera.y + (anchor.y - size.height / 2) / (baseScale(size) * camera.zoom),
  });
  for (const [factor, expected] of [[1.7, 1.7 * layout.home.zoom], [40, maxZoom], [.01, minZoom]]) {
    const next = zoomAround(layout.home, factor, anchor, size, layout);
    assert.equal(next.zoom, expected);
    assert.ok(Math.hypot(worldAt(next).x - worldAt(layout.home).x, worldAt(next).y - worldAt(layout.home).y) < 1e-8);
  }
  assert.deepEqual(limitCamera({x: -100, y: 1e5, zoom: 99}, layout), {x: 0, y: layout.height, zoom: maxZoom});
});

test('overlapping projected prints pick the front face and release the surrounding field for panning', () => {
  const size = {width: 850, height: 620};
  const layout = layoutField(2, 'artists', false);
  const [back, front] = layout.mounts;
  Object.assign(front, {x: back.x, y: back.y, depth: back.depth + .16});
  const scene = projectField(layout, {x: back.x, y: back.y, zoom: 1}, size, {x: .8, y: -.5}, -1, 0);
  assert.equal(pickMount(scene, {x: 425, y: 310}), front.index);
  assert.equal(pickMount(scene, {x: 30, y: 30}), -1);
});

test('overview fits the corners of every real poster, including the last row, on wide and compact screens', () => {
  for (const size of [{width: 1280, height: 730}, {width: 390, height: 670}, {width: 844, height: 282}]) {
    for (const [mode, count] of [['artists', catalog.artists.length], ['screenings', catalog.videos.length]]) {
      const layout = layoutField(count, mode, size.width < 640);
      const camera = overviewCamera(layout, size);
      assert.ok(camera.zoom < .3 && camera.zoom >= minZoom);
      const scene = projectField(layout, camera, size, still, -1, 0);
      assert.equal(scene.length, count);
      for (const {corners} of scene) {
        for (let i = 0; i < corners.length; i += 2) {
          assert.ok(corners[i] >= 0 && corners[i] <= size.width);
          assert.ok(corners[i + 1] >= 0 && corners[i + 1] <= size.height);
        }
      }
    }
  }
});

test('hover grows the actual projected face, raises its draw order and makes its new edges selectable', () => {
  const layout = layoutField(8, 'artists', false), size = {width: 1240, height: 800};
  const index = 1, mount = layout.mounts[index], camera = {x: mount.x, y: mount.y, zoom: 1};
  const rest = projectField(layout, camera, size, still, -1, 0);
  const raised = projectField(layout, camera, size, still, -1, 0, new Map([[index, 1]]));
  const original = rest.find(p => p.mount.index === index).corners;
  const front = raised.at(-1);
  assert.equal(front.mount.index, index);
  const edgeWidth = c => Math.hypot(c[2] - c[0], c[3] - c[1]);
  assert.ok(edgeWidth(front.corners) > edgeWidth(original) * 1.2);
  const point = {x: size.width / 2 + edgeWidth(original) * .57, y: size.height / 2};
  assert.notEqual(pickMount(rest, point), index);
  assert.equal(pickMount(raised, point), index);
});
