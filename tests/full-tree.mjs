import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { directParents, layoutTree, prepareFullTree } from '../dist/lineage.js';

const read = name => JSON.parse(readFileSync(new URL(`../dist/${name}.json`, import.meta.url))).systems;
const base = [...read('data'), ...read('catalog')];
const extra = read('linux-timeline').map(row => ({
  id: row.id, name: row.n, year: row.y,
  parents: row.p.map(([id, type]) => ({ id, type }))
}));

for (const [name, systems] of [['base', base], ['Linux Panorama', base.concat(extra)]]) {
  test(`prepared ${name} tree preserves the full layout and edge order`, () => {
    const tree = prepareFullTree(systems);
    const visible = systems.filter(s => s.year <= 2026);
    const ids = new Set(visible.map(s => s.id));
    const expected = visible.map(s => {
      const active = (s.parents || []).filter(p => ids.has(p.id) && (p.since ?? s.year) <= 2026);
      const parents = active.filter((p, i) => active.findIndex(q => q.id === p.id && q.type === p.type) === i);
      return { id: s.id, name: s.name, year: s.year, parents };
    });
    assert.deepEqual(tree.ids, ids);
    assert.deepEqual(tree.list.map(s => s.id), visible.map(s => s.id));
    assert.deepEqual(tree.nodes.map(n => n.parents), expected.map(n => n.parents));
    assert.deepEqual(tree.layout, layoutTree(expected));
  });
}

test('branch filters do not mutate the full tree or expose future parents', () => {
  const child = { id: 'b', name: 'B', year: 2001, parents: [
    { id: 'a', type: 'kernel' }, { id: 'a', type: 'kernel' }, { id: 'a', type: 'influence' },
    { id: 'a', type: 'lineage', since: 2010 }, { id: 'c', type: 'kernel' }
  ] };
  const systems = [{ id: 'a', name: 'A', year: 2000 }, child, { id: 'c', name: 'C', year: 2020 }];
  const tree = prepareFullTree(systems, 2005);
  assert.deepEqual(directParents(child, tree.ids, 2005, false), [child.parents[0]]);
  assert.deepEqual(tree.nodes[1].parents, [child.parents[0], child.parents[2]]);
  assert.equal(child.parents.length, 5);
  assert.equal(tree.layout.positions.c, undefined);
});
