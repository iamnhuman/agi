import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

async function moduleURL(name, dependencies = {}) {
  const source = await readFile(new URL('../client/' + name + '.ts', import.meta.url), 'utf8');
  const {outputText} = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}});
  let code = outputText;
  for (const [path, url] of Object.entries(dependencies)) code = code.replace(path, url);
  return 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
}
const layoutURL = await moduleURL('brutalist-field-layout');
const {verticalNeighbor} = await import(layoutURL);
const modelURL = await moduleURL('brutalist-graph-model', {'./brutalist-field-layout': layoutURL});
const {buildGraph, samples, vertexStride, frameGraph, blendedFrame, graphCamera, projectNode, tourAt, graphPose, vertexAt, hubAt} = await import(modelURL);
const data = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const entries = data.artists.map(a => ({...a, label: a.kind || 'artist', rating: a.rating || 'A', region: a.section}));
const separation = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

test('vertical graph neighbours follow the projected direction inside the selected group as the camera rotates', () => {
  const model = buildGraph(entries, 'rating'), group = model.nodes[0].group;
  const frame = frameGraph(model, 1280, 720)[0], pose = graphPose([1, 0, 0], 0);
  function neighboursAt(yaw, pitch) {
    const camera = graphCamera(1280, 720, yaw, pitch, 1, frame);
    const positions = model.nodes.map(node => node.group === group ? projectNode(...vertexAt(model.vertices, node.vertex, pose), camera) : null);
    return positions.map((origin, i) => {
      if (!origin) return null;
      return [-1, 1].map(direction => {
        const ahead = point => {
          if (!point) return false;
          const dy = (point.y - origin.y) * direction;
          return dy > 0 && dy >= Math.abs(point.x - origin.x);
        };
        const index = verticalNeighbor(positions, i, origin, direction);
        if (i === index) assert.ok(!positions.some(ahead));
        else assert.ok(ahead(positions[index]));
        return index;
      });
    });
  }
  assert.notDeepEqual(neighboursAt(-.13, .21), neighboursAt(1.375, .63));
});

test('each fibre stays attached to its two real categories through every pose and transition', () => {
  for (const facet of ['rating', 'region', 'platform', 'label']) {
    const m = buildGraph(entries, facet);
    assert.equal(m.nodes.length, entries.length);
    assert.equal(m.wires.length, entries.length * samples * 2);
    assert.equal(m.anchors.length, entries.length);
    assert.equal(m.vertices.length, (samples + 1) * entries.length * vertexStride);
    for (const [hubs, key] of [[m.groups, facet], [m.targets, m.targetFacet]]) {
      assert.equal(hubs.reduce((total, h) => total + h.count, 0), entries.length);
      for (const h of hubs) assert.equal(h.count, entries.filter(e => (e[key] || 'Без данных') === h.name).length);
    }
    for (const t of [0, 6.5, 9, 15, 17, 23.2]) {
      const p = graphPose(tourAt(t).weights, t);
      m.nodes.forEach((n, i) => {
        assert.equal(m.groups[n.group].name, entries[i][facet] || 'Без данных');
        assert.equal(m.targets[n.target].name, entries[i][m.targetFacet] || 'Без данных');
        assert.equal(m.anchors[i], n.vertex);
        assert.equal(m.vertices[n.vertex * vertexStride + 12], i);
        assert.ok(separation(vertexAt(m.vertices, i * (samples + 1), p), hubAt(m.groups[n.group], p)) < .00001);
        assert.ok(separation(vertexAt(m.vertices, i * (samples + 1) + samples, p), hubAt(m.targets[n.target], p)) < .00001);
      });
    }
    for (let k = 0; k < m.mesh.length; k += 2) {
      const [a, b] = [m.mesh[k], m.mesh[k + 1]].map(vertex => m.nodes[Math.floor(vertex / (samples + 1))]);
      assert.equal(a.group, b.group);
      assert.equal(a.target, b.target);
    }
    assert.deepEqual(m.groups.map(g => g.count), m.counts.map(row => row.reduce((sum, n) => sum + n, 0)));
  }
});
test('all three 3D shapes move between distinct positions and join continuously at loop boundaries', () => {
  const m = buildGraph(entries, 'rating'), which = new Set();
  for (const t of [0, 8, 16]) {
    const a = tourAt(t), b = tourAt(t + 8);
    which.add(a.form);
    const positions = m.nodes.map(n => vertexAt(m.vertices, n.vertex, graphPose(a.weights, 0)));
    const shifted = m.nodes.map(n => vertexAt(m.vertices, n.vertex, graphPose(b.weights, 0)));
    const moved = m.nodes.filter((_, i) => separation(positions[i], shifted[i]) > .27).length;
    assert.ok(moved > entries.length * .8);
    const breathing = graphPose(a.weights, t + 1);
    assert.ok(m.nodes.some((n, i) => separation(vertexAt(m.vertices, n.vertex, breathing), positions[i]) > .04));
  }
  assert.equal(which.size, 3);
  for (const t of [4.72, 8, 12.72, 16, 20.72, 24]) assert.ok(separation(tourAt(t - .001).weights, tourAt(t + .001).weights) < .002);
});
test('filters, ordering, missing dates and both orientations keep the real records navigable', () => {
  const subset = data.videos.slice(0, 13).map(v => ({...v, year: v.publishedAt?.slice(0, 4), region: v.section}));
  subset[0].year = undefined;
  subset[0].region = undefined;
  assert.equal(buildGraph([], 'year').nodes.length, 0);
  assert.equal(buildGraph([subset[0]], 'year').groups[0].name, 'Без данных');
  const a = buildGraph(subset, 'year'), b = buildGraph([...subset].reverse(), 'year');
  for (const [width, height] of [[1260, 800], [390, 700], [820, 380]]) {
    const frames = frameGraph(a, width, height);
    for (const t of [0, 6, 8, 14, 16, 23.5]) {
      const {weights} = tourAt(t), pose = graphPose(weights, 0);
      assert.deepEqual(vertexAt(a.vertices, a.anchors[0], pose), vertexAt(b.vertices, b.anchors.at(-1), pose));
      const c = graphCamera(width, height, -.13, .21, 1, blendedFrame(frames, weights));
      for (const xyz of [...a.nodes.map(n => vertexAt(a.vertices, n.vertex, pose)), ...[...a.groups, ...a.targets].map(h => hubAt(h, pose))]) {
        const p = projectNode(...xyz, c);
        assert.ok(p.x > 0 && p.x < width && p.y > 0 && p.y < height);
      }
    }
  }
});
