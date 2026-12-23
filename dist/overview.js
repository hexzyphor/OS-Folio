// One path per visible connection. Interior IDs are actual releases from the
// catalogue, in order. Never contract a mixture of kernel, influence and code edges.
const bsdBase = ['bsd', 'bsd2', 'bsd3', 'bsd4', 'bsd42', 'bsd43'];
const paths = [
  ['unix', 'unixv1', 'unixv6', 'bsd'],
  [...bsdBase, 'bsdnet2', '386bsd', 'freebsd'],
  [...bsdBase, 'nextstep'],
  ['freebsd', 'darwin'],
  ['nextstep', 'openstep', 'rhapsody', 'darwin'],
  ['darwin', 'macos'],
  ['macos', 'ios'],

  ['unix', 'linux'],
  ['linux', 'debian'],
  ['debian', 'ubuntu'],
  ['ubuntu', 'mint'],
  ['linux', 'android'],
  ['android', 'aosp'],
  ['aosp', 'cyanogenmod', 'lineageos'],

  ['msdos', 'windows95'],
  ['windows95', 'windows98'],
  ['windows98', 'windowsme'],
  ['msdos', 'os2'],
  ['os2', 'windowsnt'],
  ['windowsnt', 'windowsnt35', 'windowsnt4', 'windows2000', 'windowsxp'],
  ['windowsme', 'windowsxp'],
  ['windowsxp', 'windowsvista', 'windows7', 'windows8', 'windows10', 'windows11']
];

// Coordinate pairs are column and row, not years. The timeline has its own layout.
const wide = {
  unix:[0,1.7], bsd:[1,.5], freebsd:[2,0], nextstep:[2,1], darwin:[3,.5], macos:[4,0], ios:[4,1],
  linux:[1,2.9], debian:[2,2.4], ubuntu:[3,2.4], mint:[4,2.4],
  android:[2,3.4], aosp:[3,3.4], lineageos:[4,3.4],
  msdos:[0,5.3], windows95:[1,4.8], windows98:[2,4.8], windowsme:[3,4.8],
  os2:[1,5.8], windowsnt:[2,5.8], windowsxp:[3,5.8], windows11:[4,5.8]
};

// On narrow canvases each fork reads top to bottom at the same card size.
const narrow = {
  apple: {unix:[.5,0], bsd:[.5,1], freebsd:[0,2], nextstep:[1,2], darwin:[.5,3], macos:[.5,4], ios:[.5,5]},
  linux: {unix:[.5,0], linux:[.5,1], debian:[0,2], android:[1,2], ubuntu:[0,3], aosp:[1,3], mint:[0,4], lineageos:[1,4]},
  windows: {msdos:[.5,0], windows95:[0,1], os2:[1,1], windows98:[0,2], windowsnt:[1,2],
    windowsme:[0,3], windowsxp:[1,3], windows11:[1,4]}
};

export function makeOverview(byId, group = null, selected = null) {
  // When the canvas narrows, keep the selected lineage in view. UNIX occurs
  // in two groups, so prefer the current one if it already contains the node.
  if (group && selected && !narrow[group][selected]) {
    group = Object.keys(narrow).find(key => narrow[key][selected]) || group;
  }
  const grid = group ? narrow[group] : wide;
  const dx = group ? 188 : 204, dy = group ? 86 : 68;
  const positions = {}, nodes = [], parents = new Map();
  for (const [id, [col, row]] of Object.entries(grid)) {
    if (!byId[id]) continue;
    nodes.push(byId[id]);
    positions[id] = {x:74 + col*dx, y:24 + row*dy};
    parents.set(id, []);
  }
  for (const path of paths) {
    const from = path[0], to = path.at(-1);
    if (!parents.has(from) || !parents.has(to)) continue;
    const links = path.slice(1).map((id,i) => byId[id]?.parents?.find(p => p.id === path[i]));
    if (!links.every(link => link && link.type === links[0].type)) continue;
    parents.get(to).push(links.length === 1 ? links[0] : {
      id:from, type:links[0].type, via:path.slice(1,-1)
    });
  }
  return {group, nodes, parents, positions, width:148 + dx*(group ? 1 : 4),
    height:48 + dy*Math.max(...Object.values(grid).map(([,row]) => row))};
}

// Route from card edge to card edge. The same midpoint anchors the control
// for inspecting a condensed path, even when a fork runs vertically.
export function overviewLink(a, b, compact) {
  const vertical = compact ? a.y !== b.y : a.x === b.x;
  const x1 = a.x + (vertical ? 0 : 74), x2 = b.x - (vertical ? 0 : 74);
  const y1 = a.y + (vertical ? 24 : 0), y2 = b.y - (vertical ? 24 : 0);
  const x = (x1+x2)/2, y = (y1+y2)/2;
  const d = vertical
    ? `M${x1},${y1} C${x1},${y} ${x2},${y} ${x2},${y2}`
    : `M${x1},${y1} C${x},${y1} ${x},${y2} ${x2},${y2}`;
  return {x, y, d};
}
