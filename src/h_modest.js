// ===================== hiding genitals and nipples (the default) =====================
// The skin stays one mesh. Hiding moves only the points that make up the genitals and nipples onto the body
// underneath, so painted marks stay on the same points when the switch changes.
const PRIVATE_PARTS = ['nipple', 'penis', 'glans', 'testis', 'scrotum', 'labia_maj', 'labia_min', 'clitoris', 'vagina'];
const PRIVATE_TINTS = ['nipple', 'glans', 'vagina', 'labia_min', 'clitoris'];
const PRIVATE_SOFT = ['penile_shaft', 'glans', 'testis', 'scrotum', 'labia_maj', 'labia_min', 'clitoris', 'vagina_open'];
const PRIVATE_LAYER_NAMES = /penis|testis|epididymis|glans/i; // atlas parts that are wholly outside the body

// the only places these parts can be, in normalized body space
const inGroin = (x, y, z) => Math.abs(x) < 0.08 && y > 0.74 && y < 0.93 && z > -0.015;
const nearNipple = (F, x, y, z) => Math.hypot(Math.abs(x) - (F ? 0.086 : 0.082), y - (F ? 1.255 : 1.305), z - (F ? 0.1325 : 0.1)) < 0.024;

// the body as it is without those parts
function plainBodySDF(sex) {
  const P = makeParams(sex), prims = buildPrims(P);
  addGenitals(P, prims);
  return makeSDF(prims.filter(prim => !PRIVATE_PARTS.includes(prim.tag.part)));
}

function plainSkin(body, sdf) {
  const { n, npos, idx } = body, F = body.P.F;
  const move = new Uint8Array(n);
  for (let v = 0; v < n; v++) {
    const x = npos[v * 3], y = npos[v * 3 + 1], z = npos[v * 3 + 2];
    if ((inGroin(x, y, z) || nearNipple(F, x, y, z)) && Math.abs(sdf(x, y, z)) > 0.0008) move[v] = 1;
  }
  for (let ring = 0; ring < 2; ring++) { // widen the patch so the join is smooth
    const grown = move.slice();
    for (let i = 0; i < idx.length; i += 3) if (move[idx[i]] || move[idx[i + 1]] || move[idx[i + 2]]) grown[idx[i]] = grown[idx[i + 1]] = grown[idx[i + 2]] = 1;
    move.set(grown);
  }
  const verts = []; for (let v = 0; v < n; v++) if (move[v]) verts.push(v);
  const around = new Map(verts.map(v => [v, new Set()]));
  for (let i = 0; i < idx.length; i += 3) for (let corner = 0; corner < 3; corner++) {
    const a = idx[i + corner], b = idx[i + (corner + 1) % 3];
    if (around.has(a)) around.get(a).add(b);
    if (around.has(b)) around.get(b).add(a);
  }
  const lists = verts.map(v => [...around.get(v)]);
  const at = Float64Array.from(npos), mean = [0, 0, 0];
  const average = i => {
    mean[0] = mean[1] = mean[2] = 0;
    for (const u of lists[i]) for (let axis = 0; axis < 3; axis++) mean[axis] += at[u * 3 + axis];
    for (let axis = 0; axis < 3; axis++) mean[axis] /= lists[i].length;
  };
  const e = 0.0012;
  const slope = (x, y, z) => { // distance and outward direction at a point
    const a = sdf(x + e, y - e, z - e), b = sdf(x - e, y - e, z + e), c = sdf(x - e, y + e, z - e), d = sdf(x + e, y + e, z + e);
    const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d, len3 = Math.hypot(gx, gy, gz) || 1;
    return [(a + b + c + d) / 4, gx / len3, gy / len3, gz / len3];
  };
  const settle = v => { // drop a point onto the plain body
    for (let step = 0; step < 30; step++) {
      const [dist, gx, gy, gz] = slope(at[v * 3], at[v * 3 + 1], at[v * 3 + 2]);
      if (Math.abs(dist) < 0.00008) break;
      at[v * 3] -= gx * dist * 0.9; at[v * 3 + 1] -= gy * dist * 0.9; at[v * 3 + 2] -= gz * dist * 0.9;
    }
  };
  // stretch a smooth sheet across the patch, lay it on the body, then even the points out
  for (let pass = 0; pass < 200; pass++) verts.forEach((v, i) => { average(i); for (let axis = 0; axis < 3; axis++) at[v * 3 + axis] += 1.7 * (mean[axis] - at[v * 3 + axis]); });
  verts.forEach(settle);
  for (let pass = 0; pass < 25; pass++) verts.forEach((v, i) => { average(i); for (let axis = 0; axis < 3; axis++) at[v * 3 + axis] = mean[axis]; settle(v); });
  const pos = Float32Array.from(body.pos), nor = Float32Array.from(body.nor);
  for (const v of verts) {
    const [, gx, gy, gz] = slope(at[v * 3], at[v * 3 + 1], at[v * 3 + 2]);
    pos.set([at[v * 3] * body.P.s, at[v * 3 + 1] * body.P.s, at[v * 3 + 2] * body.P.s], v * 3);
    nor.set([gx, gy, gz], v * 3);
  }
  return { verts, pos, nor };
}

// everything that differs when the parts are hidden: shape, colours and the names of the covered points
function plainState(body) {
  const sdf = plainBodySDF(body.P.sex), F = body.P.F;
  const full = { pos: body.pos.slice(), nor: body.nor.slice(), skinBase: body.skinBase, dermBase: body.dermBase, musBase: body.musBase, alias: null };
  const skin = plainSkin(body, sdf);
  const skinBase = full.skinBase.slice(), dermBase = full.dermBase.slice(), musBase = full.musBase.slice();
  for (let v = 0; v < body.n; v++) if (PRIVATE_TINTS.includes(body.tintNames[body.tint[v]])) skinBase.set(SKIN, v * 3);
  // a covered point is named only "genital area": the smooth surface cannot show which part was meant
  const names = {}, alias = new Map();
  const general = side => names[side] ||= { seg: 'pelvic floor & genitals', zone: 'genital area', side, asp: '', m: ['bulbospongiosus'], b: [], s: [], nv: ['pudendal_n', 'genitofemoral_n', 'iliohypo_n'], derm: 'L1 / S2–S4', visc: [], lvl: -1 };
  for (const v of skin.verts) {
    const R = body.list[body.clsId[v]];
    if (!R.s.some(id => PRIVATE_SOFT.includes(id))) continue;
    const x = skin.pos[v * 3], name = general(Math.abs(x) < 0.012 ? 'midline' : x > 0 ? 'left' : 'right');
    alias.set(v, name);
    skinBase.set(SKIN, v * 3); dermBase.set(dermColor(name.derm), v * 3); musBase.set(muscleColor(name.m[0]), v * 3);
  }
  const hidden = { pos: skin.pos, nor: skin.nor, skinBase, dermBase, musBase, alias };
  // anatomy layers: leave out whatever would stick out of the plain body
  const layers = [...body.atlasMeshes, ...body.structures.meshes].map(mesh => {
    const whole = mesh.geometry.index.array.slice(), at = mesh.geometry.attributes.position.array, kept = [];
    const outside = v => inGroin(at[v * 3], at[v * 3 + 1], at[v * 3 + 2]) && sdf(at[v * 3], at[v * 3 + 1], at[v * 3 + 2]) > 0.0015;
    for (let i = 0; i < whole.length; i += 3) {
      const a = whole[i], b = whole[i + 1], c = whole[i + 2];
      if (mesh.userData.atlas && PRIVATE_LAYER_NAMES.test(body.atlasParts[mesh.userData.pid[a]].name)) continue;
      if (!outside(a) && !outside(b) && !outside(c)) kept.push(a, b, c);
    }
    return kept.length === whole.length ? null : { mesh, whole, kept: new whole.constructor(kept) };
  }).filter(Boolean);
  return { full, hidden, layers };
}

function shapeBody(body, shown) {
  if (body.shown === shown) return false;
  body.plain ||= plainState(body);
  const use = shown ? body.plain.full : body.plain.hidden;
  body.shown = shown;
  body.pos.set(use.pos); body.nor.set(use.nor);
  body.skinBase = use.skinBase; body.dermBase = use.dermBase; body.musBase = use.musBase; body.alias = use.alias;
  const under = body.muscle.geometry.attributes.position.array;
  for (let i = 0; i < under.length; i++) under[i] = body.pos[i] - body.nor[i] * 0.0028;
  for (const mesh of [body.skin, body.muscle]) {
    mesh.geometry.attributes.position.needsUpdate = true; mesh.geometry.attributes.normal.needsUpdate = true;
    mesh.geometry.computeBoundingBox(); mesh.geometry.computeBoundingSphere();
  }
  for (const { mesh, whole, kept } of body.plain.layers) mesh.geometry.setIndex(new THREE.BufferAttribute((shown ? whole : kept).slice(), 1));
  body.hash = spatialHash(body.pos, body.n, body.cell);
  body.varea = vertexAreas(body.pos, body.idx, body.n);
  return true;
}
