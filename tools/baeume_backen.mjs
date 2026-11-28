// Bereitet die Baum-Modelle (GLB) fürs Web auf: Maße, abgespeckte Fassungen (Detailstufen), kleine Binärdatei + Texturen.
// Aufruf: node tools/baeume_backen.mjs <Ordner mit den GLB-Dateien> [Ausgabe=apps/web/public/baeume]
// Danach: python3 tools/baeume_texturen.py <Ausgabe> (PNG → WebP verkleinert). Die Quell-GLBs liegen nicht im Repo (je 5–8 MB).
import * as THREE from 'three';
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';

const [, , QUELLE, AUS = 'apps/web/public/baeume'] = process.argv;
if (!QUELLE) { console.error('Quelle fehlt'); process.exit(1); }
/** Auswahl: art = Art in natur.ts (laub, tanne, herbst, busch), hoehe in Blöcken (≈ m) */
const MODELLE = [
  { id: 'tanne0', datei: 'tree.glb', art: 'tanne', hoehe: 11 }, { id: 'tanne1', datei: 'tree_2.glb', art: 'tanne', hoehe: 12.5 }, { id: 'tanne2', datei: 'tree_3.glb', art: 'tanne', hoehe: 11.5 },
  { id: 'laub0', datei: 'tree_4.glb', art: 'laub', hoehe: 8.5 }, { id: 'laub1', datei: 'tree_6.glb', art: 'laub', hoehe: 10 }, { id: 'laub2', datei: 'tree_8.glb', art: 'laub', hoehe: 9 },
  { id: 'laub3', datei: 'tree_19.glb', art: 'laub', hoehe: 9 }, { id: 'laub4', datei: 'tree_22.glb', art: 'laub', hoehe: 8.5 },
  { id: 'herbst0', datei: 'tree_16.glb', art: 'herbst', hoehe: 8.5 }, { id: 'herbst1', datei: 'tree_18.glb', art: 'herbst', hoehe: 8 }, { id: 'herbst2', datei: 'tree_11.glb', art: 'herbst', hoehe: 7 },
  { id: 'leucht0', datei: 'tree_20.glb', art: 'leucht', hoehe: 8, laubFarbe: [0.62, 0.5, 1.0] }, { id: 'leucht1', datei: 'tree_22.glb', art: 'leucht', hoehe: 7.5, laubFarbe: [0.75, 0.55, 1.0] },
  { id: 'busch0', datei: 'tree_9.glb', art: 'busch', hoehe: 2.8 }, { id: 'busch1', datei: 'tree_14.glb', art: 'busch', hoehe: 3.6 }, { id: 'busch2', datei: 'tree_10.glb', art: 'busch', hoehe: 2.6 }
];
const BEHALTEN = { karten: 0.7, holzNah: 0.17, holzMittel: 0.05 }; // Anteil Laubkarten bzw. Holz-Eckpunkte je Stufe
fs.mkdirSync(AUS, { recursive: true }); fs.mkdirSync(path.join(AUS, 'roh'), { recursive: true });
const dateien = fs.readdirSync(QUELLE);
const zufall = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function lies(datei) {
  const d = fs.readFileSync(datei); let off = 12, js, bin;
  while (off < d.length) { const cl = d.readUInt32LE(off), ct = d.toString('latin1', off + 4, off + 8), body = d.subarray(off + 8, off + 8 + cl); if (ct === 'JSON') js = JSON.parse(body.toString()); else if (ct.startsWith('BIN')) bin = body; off += 8 + cl; }
  const acc = (i) => { const a = js.accessors[i], bv = js.bufferViews[a.bufferView], c = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], o = (bv.byteOffset || 0) + (a.byteOffset || 0), T = a.componentType === 5126 ? Float32Array : a.componentType === 5123 ? Uint16Array : Uint32Array; return new T(bin.buffer.slice(bin.byteOffset + o, bin.byteOffset + o + a.count * c * T.BYTES_PER_ELEMENT)); };
  const bild = (i) => { const bv = js.bufferViews[js.images[i].bufferView]; return bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength); };
  return { js, acc, bild };
}
const teile = []; let pos = 0; const schreibe = (arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), o = pos; teile.push(b); pos += b.length; const pad = (4 - (pos % 4)) % 4; if (pad) { teile.push(Buffer.alloc(pad)); pos += pad; } return o; };
function quant(g, hoechst) {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, n = P.count, s = hoechst / 32767;
  const p = new Int16Array(n * 3), nn = new Int8Array(n * 3), u = new Uint16Array(n * 2); let umin = 1e9, vmin = 1e9, umax = -1e9, vmax = -1e9;
  for (let i = 0; i < n; i++) { umin = Math.min(umin, U.getX(i)); umax = Math.max(umax, U.getX(i)); vmin = Math.min(vmin, U.getY(i)); vmax = Math.max(vmax, U.getY(i)); }
  const du = Math.max(1e-6, umax - umin), dv = Math.max(1e-6, vmax - vmin);
  for (let i = 0; i < n; i++) { p[3 * i] = Math.round(P.getX(i) / s); p[3 * i + 1] = Math.round(P.getY(i) / s); p[3 * i + 2] = Math.round(P.getZ(i) / s); nn[3 * i] = Math.round(N.getX(i) * 127); nn[3 * i + 1] = Math.round(N.getY(i) * 127); nn[3 * i + 2] = Math.round(N.getZ(i) * 127); u[2 * i] = Math.round((U.getX(i) - umin) / du * 65535); u[2 * i + 1] = Math.round((U.getY(i) - vmin) / dv * 65535); }
  return { n, pos: schreibe(p), nor: schreibe(nn), uv: schreibe(u), s, uvMin: [umin, vmin], uvMax: [umax, vmax] };
}
const aus = { modelle: [], texturen: {} };
/** Holz vereinfachen, ohne Röhren zu zerquetschen: die kleinsten Dreiecke (dünne Zweige) fallen weg, dicke Äste und Stamm bleiben vollständig */
function nurGroesste(g, anteil) {
  const P = g.attributes.position, I = g.index.array, nt = I.length / 3, a = new Float32Array(nt), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let t = 0; t < nt; t++) { for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, I[3 * t + k]); a[t] = e1.subVectors(v[1], v[0]).cross(e2.subVectors(v[2], v[0])).length(); }
  const sortiert = [...a].sort((x, y) => y - x), grenze = sortiert[Math.max(0, Math.floor(nt * anteil) - 1)], neu = new Map(), idx = [];
  if (!(grenze > 0)) console.log('  Grenze', grenze, nt, sortiert.slice(0, 3));
  for (let t = 0; t < nt; t++) if (a[t] >= grenze) for (let k = 0; k < 3; k++) { const o = I[3 * t + k]; if (!neu.has(o)) neu.set(o, neu.size); idx.push(neu.get(o)); }
  const r = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) { const A = g.attributes[name], n = new Float32Array(neu.size * A.itemSize); for (const [alt, nw] of neu) for (let c = 0; c < A.itemSize; c++) n[nw * A.itemSize + c] = A.getComponent(alt, c); r.setAttribute(name, new THREE.BufferAttribute(n, A.itemSize)); }
  r.setIndex(new THREE.BufferAttribute(Uint32Array.from(idx), 1)); return r;
}
for (const m of MODELLE) {
  const f = dateien.find((x) => x.endsWith('-' + m.datei)); if (!f) { console.error('fehlt', m.datei); continue; }
  const { js, acc, bild } = lies(path.join(QUELLE, f));
  const mat = (name) => js.materials.find((x) => x.name === name), mHolz = mat('branches'), mLaub = mat('leaves');
  const lese = (prim, ts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(acc(prim.attributes.POSITION), 3)); g.setAttribute('normal', new THREE.BufferAttribute(acc(prim.attributes.NORMAL), 3)); const uv = acc(prim.attributes.TEXCOORD_0); if (ts) for (let i = 0; i < uv.length; i += 2) { uv[i] *= ts[0]; uv[i + 1] *= ts[1]; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(acc(prim.indices), 1)); return g; };
  const prims = js.meshes.flatMap((x) => x.primitives), pH = prims.find((p) => p.material === js.materials.indexOf(mHolz)), pL = prims.find((p) => p.material === js.materials.indexOf(mLaub));
  const tsH = mHolz.pbrMetallicRoughness.baseColorTexture?.extensions?.KHR_texture_transform?.scale;
  const holz = lese(pH, tsH), laub = lese(pL, null);
  // Maße: Fuß in den Ursprung (Mitte des Stammfußes), Höhe auf m.hoehe
  const alle = [holz, laub]; let ymin = 1e9, ymax = -1e9; for (const g of alle) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { if (g === holz) ymin = Math.min(ymin, P.getY(i)); ymax = Math.max(ymax, P.getY(i)); } } // Boden = Fuß des Holzes (Laub darf tiefer hängen)
  let fx = 0, fz = 0, fn = 0; { const P = holz.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) < ymin + 0.03 * (ymax - ymin)) { fx += P.getX(i); fz += P.getZ(i); fn++; } fx /= fn; fz /= fn; }
  const sk = m.hoehe / (ymax - ymin), tief = 0.25, breit = 1.3; // niedriger und breiter: Gebäude und Arbeitsplätze bleiben sichtbar
  for (const g of alle) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setXYZ(i, (P.getX(i) - fx) * sk * breit, (P.getY(i) - ymin) * sk - tief, (P.getZ(i) - fz) * sk * breit); }
  let hoechst = 0; for (const g of alle) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) hoechst = Math.max(hoechst, Math.abs(P.getX(i)), Math.abs(P.getY(i)), Math.abs(P.getZ(i))); }
  hoechst *= 1.001;
  // Laub: Karten (4 Eckpunkte, 2 Dreiecke) mischen, nur einen Teil behalten
  const LP = laub.attributes.position, LN = laub.attributes.normal, LU = laub.attributes.uv, nk = LP.count / 4, ord = [...Array(nk).keys()], r = zufall(m.id.length * 977 + nk);
  // Reihenfolge: gemischt, aber äußere Karten bevorzugt (Silhouette bleibt bei Ausdünnung erhalten, Kronenform geht nicht verloren)
  let mx = 0, mz = 0; for (let i = 0; i < nk; i++) { mx += LP.getX(i * 4); mz += LP.getZ(i * 4); } mx /= nk; mz /= nk;
  let rmax = 1e-6; const rad = new Float32Array(nk); for (let i = 0; i < nk; i++) { rad[i] = Math.hypot(LP.getX(i * 4) - mx, LP.getZ(i * 4) - mz); rmax = Math.max(rmax, rad[i]); }
  const schluessel = ord.map((i) => 0.5 * r() + 0.5 * (rad[i] / rmax) + 0.15 * (LP.getY(i * 4) - ymin) / (ymax - ymin)); ord.sort((a, b) => schluessel[b] - schluessel[a]);
  const keep = Math.floor(nk * BEHALTEN.karten), kp = new THREE.BufferGeometry(), P2 = new Float32Array(keep * 12), N2 = new Float32Array(keep * 12), U2 = new Float32Array(keep * 8);
  for (let k = 0; k < keep; k++) for (let v = 0; v < 4; v++) { const i = ord[k] * 4 + v, o = k * 4 + v; P2[3 * o] = LP.getX(i); P2[3 * o + 1] = LP.getY(i); P2[3 * o + 2] = LP.getZ(i); N2[3 * o] = LN.getX(i); N2[3 * o + 1] = LN.getY(i); N2[3 * o + 2] = LN.getZ(i); U2[2 * o] = LU.getX(i); U2[2 * o + 1] = LU.getY(i); }
  kp.setAttribute('position', new THREE.BufferAttribute(P2, 3)); kp.setAttribute('normal', new THREE.BufferAttribute(N2, 3)); kp.setAttribute('uv', new THREE.BufferAttribute(U2, 2));
  const li = acc(pL.indices), muster = [...li.slice(0, 6)].map((x) => x - 0);
  const holzStufen = [BEHALTEN.holzNah, BEHALTEN.holzMittel].map((anteil) => { const wegN = Math.floor(holz.attributes.position.count * (1 - anteil)); const s = anteil >= 1 ? holz : null; return s; });
  void holzStufen;
  const stufen = [];
  for (const anteil of [BEHALTEN.holzNah, BEHALTEN.holzMittel]) {
    const g = nurGroesste(holz, anteil);
    const q = quant(g, hoechst), idx = Uint16Array.from(g.index.array); stufen.push({ ...q, idx: schreibe(idx), tris: idx.length / 3 });
  }
  const kq = quant(kp, hoechst);
  const ref = (mt, name) => { const pb = mt.pbrMetallicRoughness, tex = js.textures[pb.baseColorTexture.index].source, b = bild(tex), h = crypto.createHash('md5').update(b).digest('hex').slice(0, 8); fs.writeFileSync(path.join(AUS, 'roh', h + '.png'), b); return { tex: h, farbe: (pb.baseColorFactor || [1, 1, 1, 1]).slice(0, 3).map((x) => +x.toFixed(3)), grenze: mt.alphaCutoff ?? 0.5, name }; };
  aus.modelle.push({ id: m.id, art: m.art, hoehe: m.hoehe, breite: (() => { let b = 0; for (const g of alle) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) b = Math.max(b, Math.abs(P.getX(i)), Math.abs(P.getZ(i))); } return +b.toFixed(2); })(), hoechst, holz: stufen, karten: { ...kq, anzahl: keep, muster }, rinde: ref(mHolz, 'rinde'), laub: (() => { const r = ref(mLaub, 'laub'); if (m.laubFarbe) r.farbe = m.laubFarbe; return r; })() });
  console.log(m.id, 'Holz', stufen.map((x) => x.tris).join('/'), 'Dreiecke, Karten', keep, 'von', nk);
}
fs.writeFileSync(path.join(AUS, 'baeume.bin'), Buffer.concat(teile));
fs.writeFileSync(path.join(AUS, 'baeume.json'), JSON.stringify(aus));
console.log('Binärdatei', (pos / 1e6).toFixed(2), 'MB');
