// Backt die Craftpix-Figuren ("Free Medieval 3D People Low Poly") zu festen Teilen für die Spielgrafik.
//   node tools/leute_backen.mjs <Ordner mit fbx (people_unity)> <people_texture_map.png> [Vorschau.json]
// - Jede Figur wird nach Knochen in Rumpf, Oberschenkel, Unterschenkel+Fuß, Oberarm, Unterarm+Hand zerlegt (Glieder für die Gangbewegung).
// - Arme werden aus der T-Pose nach unten gedreht.
// - Farben: Das Texturbild ist eine Farbpalette; je Dreieck wird die Farbe am Mittelpunkt der UV-Fläche gelesen und als Vertexfarbe gespeichert (flache Facetten).
// - Figuren mit langem Kleid bleiben ein Stück (Beine animieren sich nicht, sonst reißt der Rock).
// Ausgabe: apps/web/public/leute/leute.bin (Int16-Positionen, Uint8-Farben) und leute.json (Teile, Gelenke, Maße).
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {} }), createElement: () => ({ getContext: () => null }) };
const THREE = await import('three');
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
const fs = (await import('fs')).default, zlib = (await import('zlib')).default, path = (await import('path')).default;
const [dir, pngPfad, vorschau] = process.argv.slice(2);
if (!dir || !pngPfad) { console.error('Aufruf: node tools/leute_backen.mjs <fbx-Ordner> <textur.png> [vorschau.json]'); process.exit(1); }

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

// ---- Zerlegung nach Knochen ----
const GRUPPE = (name) => {
  if (/^Thigh_/.test(name)) return 'bein'; if (/^(Calf|Foot|Ball)_/.test(name)) return 'knie';
  if (/^Upperarm_/.test(name)) return 'arm'; if (/^(Lowerarm|Hand|Thumb|Index|Ring|Middle|Pinky)/.test(name)) return 'ellbogen';
  return 'koerper';
};
const seiteVon = (name) => (/_L$/.test(name) ? 1 : /_R$/.test(name) ? -1 : 0); // _L liegt bei +x
const Z_ACHSE = new THREE.Vector3(0, 0, 1);
const dateien = fs.readdirSync(dir).filter((f) => f.endsWith('.fbx')).sort();
const meta = [], teileBin = []; let off = 0; const vorsch = {};
for (const f of dateien) {
  const buf = fs.readFileSync(path.join(dir, f)), o = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  o.updateMatrixWorld(true); let sm = null; o.traverse((m) => { if (m.isSkinnedMesh) sm = m; });
  const geo = sm.geometry, P = geo.attributes.position, UV = geo.attributes.uv, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight, idx = geo.index, bones = sm.skeleton.bones;
  const wp = (n) => { const b = bones.find((x) => x.name === n); return b.getWorldPosition(new THREE.Vector3()); };
  const bg = bones.map((b) => GRUPPE(b.name)), bs = bones.map((b) => seiteVon(b.name));
  const tri = idx ? idx.count / 3 : P.count / 3, vp = new THREE.Vector3();
  const pos = (i) => vp.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(sm.matrixWorld).clone();
  // Kleid erkennen: viele Dreiecke unter der Hüfte, die über die Mittellinie reichen
  let unten = 0, quer = 0;
  const vi = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);
  for (let t = 0; t < tri; t++) { const a = pos(vi(t, 0)), b = pos(vi(t, 1)), c = pos(vi(t, 2)); if (Math.max(a.y, b.y, c.y) < 0.8 && Math.min(a.y, b.y, c.y) > 0.12) { unten++; const xs = [a.x, b.x, c.x]; if (Math.min(...xs) < -0.06 && Math.max(...xs) > 0.06) quer++; } }
  const kleid = unten > 0 && quer / unten > 0.12;
  const teile = new Map(); // Schlüssel gruppe|seite
  const hoehe = { y: 0 };
  for (let t = 0; t < tri; t++) {
    const w = {}; const vs = [0, 1, 2].map((k) => vi(t, k));
    for (const v of vs) for (let k = 0; k < 4; k++) { const wt = SW.getComponent(v, k); if (!wt) continue; const bi = SI.getComponent(v, k); let g = bg[bi], s = bs[bi]; if (kleid && (g === 'bein' || g === 'knie')) { g = 'koerper'; s = 0; } const key = g + '|' + (g === 'koerper' ? 0 : s); w[key] = (w[key] || 0) + wt; }
    const key = Object.entries(w).sort((a, b) => b[1] - a[1])[0][0];
    if (!teile.has(key)) teile.set(key, []); teile.get(key).push(t);
  }
  // Pose: Arme nach unten drehen (um den Schulterpunkt)
  const schulter = { 1: wp('Upperarm_L'), '-1': wp('Upperarm_R') }, ell = { 1: wp('Lowerarm_L'), '-1': wp('Lowerarm_R') }, handW = { 1: wp('Hand_L'), '-1': wp('Hand_R') };
  const WINKEL = 76 * Math.PI / 180, dreh = (s) => new THREE.Quaternion().setFromAxisAngle(Z_ACHSE, -s * WINKEL);
  const drehe = (v, s) => v.clone().sub(schulter[s]).applyQuaternion(dreh(s)).add(schulter[s]);
  const gelenk = { 1: drehe(ell[1], 1), '-1': drehe(ell[-1], -1) }, hand = { 1: drehe(handW[1], 1), '-1': drehe(handW[-1], -1) };
  const hueft = { 1: wp('Thigh_L'), '-1': wp('Thigh_R') }, knie = { 1: wp('Calf_L'), '-1': wp('Calf_R') };
  const aus = { name: f.replace(/\.fbx$/, '').replace('citizzens', 'citizens'), kleid, hoehe: 0, hand: [hand[1].x, hand[1].y, hand[1].z], teile: [] };
  const vor = []; let maxY = 0;
  for (const [key, liste] of teile) {
    const [g, ss] = key.split('|'), s = +ss, n = liste.length, pa = new Int16Array(n * 9), ca = new Uint8Array(n * 9);
    liste.forEach((t, i) => {
      const vs = [0, 1, 2].map((k) => vi(t, k)), q = vs.map((v) => pos(v));
      if ((g === 'arm' || g === 'ellbogen') && s) for (let k = 0; k < 3; k++) q[k] = drehe(q[k], s);
      const u = (UV.getX(vs[0]) + UV.getX(vs[1]) + UV.getX(vs[2])) / 3, v = (UV.getY(vs[0]) + UV.getY(vs[1]) + UV.getY(vs[2])) / 3, c = farbe(u, v);
      for (let k = 0; k < 3; k++) { pa[i * 9 + k * 3] = Math.round(q[k].x * 10000); pa[i * 9 + k * 3 + 1] = Math.round(q[k].y * 10000); pa[i * 9 + k * 3 + 2] = Math.round(q[k].z * 10000); ca.set(c, i * 9 + k * 3); maxY = Math.max(maxY, q[k].y); }
      vor.push([q.map((p) => [p.x, p.y, p.z]), c]);
    });
    let p = [0, 0, 0];
    if (g === 'bein') p = hueft[s].toArray(); else if (g === 'knie') p = knie[s].toArray(); else if (g === 'arm') p = schulter[s].toArray(); else if (g === 'ellbogen') p = gelenk[s].toArray();
    aus.teile.push({ glied: g, seite: g === 'bein' || g === 'knie' ? -s : g === 'koerper' ? 0 : s, p: p.map((x) => +x.toFixed(4)), hueft: g === 'knie' ? hueft[s].toArray().map((x) => +x.toFixed(4)) : undefined, schulter: g === 'ellbogen' ? schulter[s].toArray().map((x) => +x.toFixed(4)) : undefined, off, n: n * 3 });
    teileBin.push(Buffer.from(pa.buffer), Buffer.from(ca.buffer)); off += n * 3;
  }
  aus.hoehe = +maxY.toFixed(3); aus.hand = aus.hand.map((x) => +x.toFixed(4)); meta.push(aus); vorsch[aus.name] = vor;
  console.log(aus.name, 'Dreiecke', tri, 'Kleid', kleid, 'Höhe', aus.hoehe, aus.teile.map((t) => t.glied + (t.seite || '') + ':' + t.n / 3).join(' '));
}
// Aufbau der Bin-Datei: je Teil zuerst Positionen (Int16 ×3 je Punkt), dann Farben (Uint8 ×3 je Punkt); `off` zählt Punkte aller vorherigen Teile
const ausDir = path.join(process.cwd(), 'apps/web/public/leute'); fs.mkdirSync(ausDir, { recursive: true });
// Positionen und Farben getrennt ablegen, damit Offsets einfach bleiben
const pos = [], col = []; for (let i = 0; i < teileBin.length; i += 2) { pos.push(teileBin[i]); col.push(teileBin[i + 1]); }
fs.writeFileSync(path.join(ausDir, 'leute.bin'), Buffer.concat([...pos, ...col]));
const punkte = off; fs.writeFileSync(path.join(ausDir, 'leute.json'), JSON.stringify({ punkte, skala: 10000, figuren: meta }));
console.log('geschrieben:', punkte, 'Punkte,', (fs.statSync(path.join(ausDir, 'leute.bin')).size / 1024).toFixed(0), 'KB');
if (vorschau) fs.writeFileSync(vorschau, JSON.stringify(vorsch));
