// Run with node --test tests/overview.mjs (Node 22+).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {makeOverview, overviewLink} from '../dist/overview.js';

const systems = ['data', 'catalog'].flatMap(name =>
  JSON.parse(readFileSync(new URL(`../dist/${name}.json`, import.meta.url))).systems);
const byId = Object.fromEntries(systems.map(node => [node.id, node]));
const routes = {
  apple: ['unix unixv1 unixv6 bsd', 'bsd bsd2 bsd3 bsd4 bsd42 bsd43 bsdnet2 386bsd freebsd',
    'bsd bsd2 bsd3 bsd4 bsd42 bsd43 nextstep', 'freebsd darwin', 'nextstep openstep rhapsody darwin',
    'darwin macos', 'macos ios'],
  linux: ['unix linux', 'linux debian', 'debian ubuntu', 'ubuntu mint', 'linux android',
    'android aosp', 'aosp cyanogenmod lineageos'],
  windows: ['msdos windows95', 'windows95 windows98', 'windows98 windowsme', 'msdos os2', 'os2 windowsnt',
    'windowsnt windowsnt35 windowsnt4 windows2000 windowsxp', 'windowsme windowsxp',
    'windowsxp windowsvista windows7 windows8 windows10 windows11']
};
const halfW = 74, halfH = 24, hitRadius = 16;

test('narrowing the canvas preserves the selected lineage', () => {
  assert.equal(makeOverview(byId, 'apple', 'windowsxp').group, 'windows');
  assert.equal(makeOverview(byId, 'linux', 'unix').group, 'linux');
  assert.equal(makeOverview(byId, null, 'android').group, null);
});

// Sample the emitted SVG cubic itself, including both endpoints and the midpoint.
function sample(d) {
  assert.match(d, /^M[^A-Za-z]+C[^A-Za-z]+$/);
  const coords = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  assert.equal(coords.length, 8);
  return Array.from({length: 65}, (_, i) => {
    const t = i/64, u = 1-t;
    const axis = k => u**3*coords[k] + 3*u*u*t*coords[k+2] + 3*u*t*t*coords[k+4] + t**3*coords[k+6];
    return [axis(0), axis(1)];
  });
}

function segments(points) {
  return points.slice(1).map((p, i) => [points[i], p]);
}
const equal = (p, q) => p[0] === q[0] && p[1] === q[1];
const turn = (a, b, p) => (b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0]);
const onSegment = (a, b, p) => Math.abs(turn(a, b, p)) < 1e-8 &&
  [0, 1].every(k => p[k] >= Math.min(a[k], b[k]) && p[k] <= Math.max(a[k], b[k]));

// Disallow both proper crossings and collinear overlap. Two forks may share a port.
function intersects([a, b], [c, d], ports) {
  if (turn(a,b,c)*turn(a,b,d) < 0 && turn(c,d,a)*turn(c,d,b) < 0) return true;
  return [[a,b,c], [a,b,d], [c,d,a], [c,d,b]].some(([start,end,p]) =>
    onSegment(start,end,p) && !ports.some(port => equal(port,p)));
}

for (const group of [null, ...Object.keys(routes)]) test(group || 'whole overview', () => {
  const expected = group ? routes[group] : Object.values(routes).flat();
  const ids = new Set(expected.flatMap(route => {
    const path = route.split(' ');
    return [path[0], path.at(-1)];
  }));
  const {nodes, parents, positions, width, height} = makeOverview(byId, group);
  assert.deepEqual(nodes.map(n => n.id).sort(), [...ids].sort());
  assert.deepEqual(new Set(Object.keys(positions)), ids);
  assert.deepEqual(new Set(parents.keys()), ids);
  const cards = nodes.map(({id}) => {
    const {x,y} = positions[id], l = x-halfW, r = x+halfW, t = y-halfH, b = y+halfH;
    assert.ok(l >= 0 && t >= 0 && r <= width && b <= height, `${id} outside graph`);
    return {id,x,y, sides:segments([[l,t],[r,t],[r,b],[l,b],[l,t]])};
  });
  for (const [i,a] of cards.entries()) for (const b of cards.slice(i+1))
    assert.ok(Math.abs(a.x-b.x) > 2*halfW || Math.abs(a.y-b.y) > 2*halfH, `cards ${a.id}/${b.id} touch`);

  const paths = [], edges = [];
  for (const [to, links] of parents) for (const {id:from,type,via=[]} of links) {
    const path = [from, ...via, to], label = path.join(' ');
    paths.push(label);
    path.slice(1).forEach((id,i) => assert.ok(byId[id].parents.some(p => p.id === path[i] && p.type === type),
      `missing catalogue hop ${path[i]} → ${id} (${type})`));
    const {x,y,d} = overviewLink(positions[from], positions[to], Boolean(group));
    const points = sample(d), ports = [points[0], points.at(-1)], lines = segments(points);
    for (const [i,id] of [from,to].entries())
      assert.ok(cards.find(c => c.id === id).sides.some(([a,b]) => onSegment(a,b,ports[i])), `${label} misses ${id}`);
    for (const card of cards) {
      assert.ok(!lines.some(line => card.sides.some(side => intersects(line,side,ports))), `${label} touches ${card.id}`);
      if (via.length) {
        const gap = Math.hypot(Math.max(0, Math.abs(x-card.x)-halfW), Math.max(0, Math.abs(y-card.y)-halfH));
        assert.ok(gap > hitRadius, `${label} marker hits ${card.id}`);
      }
    }
    if (via.length) assert.ok(Math.hypot(x-points[32][0], y-points[32][1]) < 1e-8, `${label} marker off path`);
    for (const prev of edges) {
      const shared = ports.filter(p => prev.ports.some(q => equal(p,q)));
      assert.ok(!lines.some(line => prev.lines.some(other => intersects(line,other,shared))),
        `edges cross or overlap: ${label} / ${prev.label}`);
    }
    edges.push({label, ports, lines});
  }
  assert.deepEqual(paths.sort(), [...expected].sort());
});
