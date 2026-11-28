/**
 * Gebackene Tiere (Craftpix „Free Wild Animal 3D Low Poly Models“, siehe tools/tiere_backen.mjs): Rumpf, vier Beine (Ober- und Unterteil, Diagonalgang),
 * Schwanz, beim Vogel Flügel. Daten: apps/web/public/tiere/tiere.json + tiere.bin. Fehlen sie, bleiben die Voxel-Tiere.
 */
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Teil, Glied } from './wesen.ts';

interface TeilMeta { glied: 'koerper' | 'bein' | 'knie' | 'schwanz' | 'fluegel'; seite: number; key: string; p: [number, number, number]; off: number; n: number }
interface Tier { name: string; hoehe: number; laenge: number; teile: TeilMeta[] }
let TIERE: Tier[] = [], BIN: ArrayBuffer | null = null, PUNKTE = 0, SKALA = 10000;

export async function tiereLaden(basis = new URL('tiere/', document.baseURI).href): Promise<void> {
  if (BIN) return;
  try {
    const [meta, bin] = await Promise.all([fetch(basis + 'tiere.json').then((r) => { if (!r.ok) throw new Error('tiere.json'); return r.json(); }), fetch(basis + 'tiere.bin').then((r) => { if (!r.ok) throw new Error('tiere.bin'); return r.arrayBuffer(); })]);
    TIERE = meta.tiere; PUNKTE = meta.punkte; SKALA = meta.skala; BIN = bin;
  } catch (err) { console.warn('Tiere nicht geladen, Voxel-Tiere bleiben', err); TIERE = []; BIN = null; }
}
export const tiereBereit = (): boolean => !!BIN && TIERE.length > 0;
export const tierMass = (name: string): { hoehe: number; laenge: number } | null => { const t = TIERE.find((x) => x.name === name); return t ? { hoehe: t.hoehe, laenge: t.laenge } : null; };

const LINEAR: number[] = []; for (let i = 0; i < 256; i++) { const l = new THREE.Color().setRGB(i / 255, i / 255, i / 255, THREE.SRGBColorSpace).r, k = Math.min(1, Math.max(0, (l - 0.25) / 0.6)); LINEAR.push(l * (1 - 0.62 * k * k * (3 - 2 * k))); } // helle Töne stark abgedämpft: Weiß darf nicht strahlen (Bloom)
/** Teile eines Tiers (Name wie `fox`, `deer_1`, `owl`); null, wenn nicht geladen */
export function tierTeile(name: string, tint: [number, number, number] | null = null, augen: [number, number, number][] = [], augenFarbe = '#ffd34a'): Teil[] | null {
  const t = TIERE.find((x) => x.name === name); if (!t || !BIN) return null;
  const teile: Teil[] = [], glieder = new Map<string, Glied>();
  const geo = (m: TeilMeta): THREE.BufferGeometry => {
    const P = new Int16Array(BIN!, m.off * 6, m.n * 3), C = new Uint8Array(BIN!, PUNKTE * 6 + m.off * 3, m.n * 3), pos = new Float32Array(m.n * 3), col = new Float32Array(m.n * 3);
    for (let i = 0; i < pos.length; i++) { pos[i] = P[i] / SKALA; col[i] = LINEAR[C[i]] * (tint ? tint[i % 3] : 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const w = toCreasedNormals(g, 1.25); w.computeBoundingSphere(); return w; // weiche Flächen, scharfe Knicke bleiben
  };
  const rang = (g: string) => ['koerper', 'bein', 'schwanz', 'fluegel', 'knie'].indexOf(g);
  for (const m of [...t.teile].sort((a, b) => rang(a.glied) - rang(b.glied))) {
    let glied: Glied | undefined;
    if (m.glied === 'bein') { glied = { art: 'bein', seite: m.seite, p: m.p }; glieder.set(m.key, glied); }
    else if (m.glied === 'knie') { const eltern = glieder.get(m.key.replace('knie', 'bein')); glied = eltern ? { art: 'knie', seite: m.seite, p: m.p, eltern } : undefined; }
    else if (m.glied === 'schwanz') glied = { art: 'schwanz', seite: 1, p: m.p };
    else if (m.glied === 'fluegel') glied = { art: 'fluegel', seite: m.seite, p: m.p };
    const glow: THREE.BufferGeometry[] = [];
    if (m.glied === 'koerper') for (const [ax, ay, az] of augen) { const s = new THREE.SphereGeometry(0.035, 8, 6); s.translate(ax, ay, az); const n = s.getAttribute('position').count, c = new Float32Array(n * 3), f = new THREE.Color(augenFarbe).multiplyScalar(2.4); for (let i = 0; i < n; i++) { c[i * 3] = f.r; c[i * 3 + 1] = f.g; c[i * 3 + 2] = f.b; } s.setAttribute('color', new THREE.BufferAttribute(c, 3)); s.deleteAttribute('uv'); glow.push(s); }
    teile.push({ koerper: [geo(m)], glow, glied });
  }
  return teile;
}
