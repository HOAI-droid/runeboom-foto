// Backt die Craftpix-Tiere ("Free Wild Animal 3D Low Poly Models") zu festen Teilen für die Spielgrafik.
//   node tools/tiere_backen.mjs <Ordner mit fbx (unity)> <wild_animals_map.png> [Vorschau.json]
// Je Tier: Rumpf (mit Kopf), vier Beine in Ober- und Unterteil (Diagonalgang), Schwanz, beim Vogel Flügel. Blick nach +z (die Quelldaten blicken nach -x).
// Farben aus der Palettentextur je Dreieck (UV-Mittelpunkt), flache Facetten. Ausgabe: apps/web/public/tiere/tiere.bin und tiere.json.
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {} }), createElement: () => ({ getContext: () => null }) };
const THREE = await import('three');
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
const fs = (await import('fs')).default, zlib = (await import('zlib')).default, path = (await import('path')).default;
const [dir, pngPfad, vorschau] = process.argv.slice(2);
if (!dir || !pngPfad) { console.error('Aufruf: node tools/tiere_backen.mjs <fbx-Ordner> <textur.png> [vorschau.json]'); process.exit(1); }
// ---- PNG lesen (8 Bit, alle üblichen Farbtypen, ohne Interlace) ----
function pngLesen(pfad) {
  const b = fs.readFileSync(pfad); let p = 8, w = 0, h = 0, typ = 0, plte = null; const idat = [];
  while (p < b.length) { const len = b.readUInt32BE(p), t = b.toString('ascii', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + len); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); typ = d[9]; } else if (t === 'PLTE') plte = d; else if (t === 'IDAT') idat.push(d); p += 12 + len; }
  const roh = zlib.inflateSync(Buffer.concat(idat)), kan = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[typ], bpp = kan, zeile = w * kan, out = Buffer.alloc(w * h * 3);
  let prev = Buffer.alloc(zeile);
  for (let y = 0; y < h; y++) {
    const f = roh[y * (zeile + 1)], cur = Buffer.from(roh.subarray(y * (zeile + 1) + 1, (y + 1) * (zeile + 1)));
    for (let i = 0; i < zeile; i++) { const a = i >= bpp ? cur[i - bpp] : 0, bb = prev[i], c = i >= bpp ? prev[i - bpp] : 0; let v = cur[i];
      if (f === 1) v += a; else if (f === 2) v += bb; else if (f === 3) v += (a + bb) >> 1; else if (f === 4) { const pa = Math.abs(bb - c), pb = Math.abs(a - c), pc = Math.abs(a + bb - 2 * c); v += pa <= pb && pa <= pc ? a : pb <= pc ? bb : c; } cur[i] = v & 255; }
    for (let x = 0; x < w; x++) { let r, g, bl; if (typ === 3) { const i = cur[x]; r = plte[i * 3]; g = plte[i * 3 + 1]; bl = plte[i * 3 + 2]; } else if (typ === 0 || typ === 4) r = g = bl = cur[x * kan]; else { r = cur[x * kan]; g = cur[x * kan + 1]; bl = cur[x * kan + 2]; } out.set([r, g, bl], (y * w + x) * 3); }
    prev = cur;
  }
  return { w, h, px: out };
}
const tex = pngLesen(pngPfad);
const farbe = (u, v) => { const x = Math.min(tex.w - 1, Math.max(0, Math.floor(u * tex.w))), y = Math.min(tex.h - 1, Math.max(0, Math.floor((1 - v) * tex.h))), i = (y * tex.w + x) * 3; return [tex.px[i], tex.px[i + 1], tex.px[i + 2]]; };
// Quelle: Blick nach -x, links bei +z. Ziel: Blick nach +z, links bei +x  ->  x' = z, z' = -x
const dreh = (v) => new THREE.Vector3(v.z, v.y, -v.x);
// Knochenklassen: Beinknochen (nach Name), Seite nach Lage (x' > 0 = links), vorn/hinten nach Name
const istBein = (n) => /(front|hind|leg_0|foot|hoof|knee|shoulder)/i.test(n) && !/(spine|neck|head|tail|wing|ear)/i.test(n);
const dateien = fs.readdirSync(dir).filter((f) => f.endsWith('.fbx')).sort();
const meta = [], bins = []; let off = 0; const vorsch = {};
for (const f of dateien) {
  const buf = fs.readFileSync(path.join(dir, f)), o = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  o.updateMatrixWorld(true); let sm = null; o.traverse((m) => { if (m.isSkinnedMesh) sm = m; });
  const geo = sm.geometry, P = geo.attributes.position, UV = geo.attributes.uv, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight, idx = geo.index, bones = sm.skeleton.bones;
  const wp = bones.map((b) => dreh(b.getWorldPosition(new THREE.Vector3())));
  // Knieposition je Bein (höchster Knieknochen) bestimmt die Grenze Oberteil/Unterteil
  const beinInfo = bones.map((b, i) => {
    if (!istBein(b.name)) return null;
    const seite = wp[i].x > 0 ? 1 : -1, hinten = /hind/i.test(b.name) ? 1 : 0; return { seite, hinten, y: wp[i].y, knie: /knee/i.test(b.name) };
  });
  const kniehoehe = {}; bones.forEach((b, i) => { const bi = beinInfo[i]; if (bi && bi.knie) { const k = bi.seite + '|' + bi.hinten; kniehoehe[k] = Math.max(kniehoehe[k] ?? -1, bi.y); } });
  const gruppeVon = (i) => {
    const n = bones[i].name, bi = beinInfo[i];
    if (bi) { const k = bi.seite + '|' + bi.hinten, kh = kniehoehe[k]; const unten = kh !== undefined ? bi.y <= kh + 1e-3 : true; const diag = (bi.seite > 0) === (bi.hinten === 0) ? 1 : -1; return (/leg_0/i.test(n) && !/knee/i.test(n) && kh === undefined ? 'koerper|0' : (unten ? 'knie' : 'bein') + '|' + diag + '|' + bi.seite + '|' + bi.hinten); }
    if (/^tail|^joint9/i.test(n)) return 'schwanz|0';
    if (/^wing/i.test(n)) return 'fluegel|' + (wp[i].x > 0 ? 1 : -1);
    return 'koerper|0';
  };
  const bg = bones.map((_, i) => gruppeVon(i));
  const vi = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k), tri = idx ? idx.count / 3 : P.count / 3;
  const pos = (i) => dreh(new THREE.Vector3(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(sm.matrixWorld));
  const teile = new Map();
  for (let t = 0; t < tri; t++) {
    const w = {}; for (const k0 of [0, 1, 2]) { const v = vi(t, k0); for (let k = 0; k < 4; k++) { const wt = SW.getComponent(v, k); if (!wt) continue; const key = bg[SI.getComponent(v, k)]; w[key] = (w[key] || 0) + wt; } }
    const key = Object.entries(w).sort((a, b) => b[1] - a[1])[0][0]; if (!teile.has(key)) teile.set(key, []); teile.get(key).push(t);
  }
  const aus = { name: f.replace(/\.fbx$/, '').replace('hedhog', 'hedgehog'), hoehe: 0, laenge: 0, teile: [] }; const vor = []; let maxY = 0, minZ = 9, maxZ = -9;
  for (const [key, liste] of teile) {
    const [g, ...rest] = key.split('|'), n = liste.length, pa = new Int16Array(n * 9), ca = new Uint8Array(n * 9);
    liste.forEach((t, i) => {
      const vs = [0, 1, 2].map((k) => vi(t, k)), q = vs.map((v) => pos(v)), u = (UV.getX(vs[0]) + UV.getX(vs[1]) + UV.getX(vs[2])) / 3, v = (UV.getY(vs[0]) + UV.getY(vs[1]) + UV.getY(vs[2])) / 3, c = farbe(u, v);
      for (let k = 0; k < 3; k++) { pa[i * 9 + k * 3] = Math.round(q[k].x * 10000); pa[i * 9 + k * 3 + 1] = Math.round(q[k].y * 10000); pa[i * 9 + k * 3 + 2] = Math.round(q[k].z * 10000); ca.set(c, i * 9 + k * 3); maxY = Math.max(maxY, q[k].y); minZ = Math.min(minZ, q[k].z); maxZ = Math.max(maxZ, q[k].z); }
      vor.push([q.map((p) => [p.x, p.y, p.z]), c]);
    });
    // Gelenkpunkt: oberster Knochen der Gruppe (Bein: Hüfte/Schulter; Knie: höchster Knieknochen; Schwanz: erster; Flügel: erster)
    const ids = bones.map((_, i) => i).filter((i) => bg[i] === key); let p = [0, 0, 0];
    if (g !== 'koerper' && ids.length) { const knieIds = ids.filter((i) => /knee/i.test(bones[i].name)), pick = g === 'knie' && knieIds.length ? knieIds : ids; const top = pick.sort((a, b) => wp[b].y - wp[a].y)[0]; p = wp[top].toArray(); }
    let hueft;
    if (g === 'knie') { const parts = key.split('|'); const oberKey = 'bein|' + parts.slice(1).join('|'); const oi = bones.map((_, i) => i).filter((i) => bg[i] === oberKey); if (oi.length) hueft = wp[oi.sort((a, b) => wp[b].y - wp[a].y)[0]].toArray(); }
    aus.teile.push({ glied: g, seite: g === 'fluegel' ? +rest[0] : g === 'bein' || g === 'knie' ? +rest[0] : 0, key, p: p.map((x) => +x.toFixed(4)), hueft: hueft?.map((x) => +x.toFixed(4)), off, n: n * 3 });
    bins.push([Buffer.from(pa.buffer), Buffer.from(ca.buffer)]); off += n * 3;
  }
  aus.hoehe = +maxY.toFixed(3); aus.laenge = +(maxZ - minZ).toFixed(3); meta.push(aus); vorsch[aus.name] = vor;
  console.log(aus.name, 'Dreiecke', tri, 'Höhe', aus.hoehe, 'Länge', aus.laenge, aus.teile.map((t) => t.key + ':' + t.n / 3).join(' '));
}
const ausDir = path.join(process.cwd(), 'apps/web/public/tiere'); fs.mkdirSync(ausDir, { recursive: true });
fs.writeFileSync(path.join(ausDir, 'tiere.bin'), Buffer.concat([...bins.map((b) => b[0]), ...bins.map((b) => b[1])]));
fs.writeFileSync(path.join(ausDir, 'tiere.json'), JSON.stringify({ punkte: off, skala: 10000, tiere: meta }));
console.log('geschrieben:', off, 'Punkte,', (fs.statSync(path.join(ausDir, 'tiere.bin')).size / 1024).toFixed(0), 'KB');
if (vorschau) fs.writeFileSync(vorschau, JSON.stringify(vorsch));
