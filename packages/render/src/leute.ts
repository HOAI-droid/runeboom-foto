/**
 * Gebackene Menschen (Craftpix „Free Medieval 3D People Low Poly“, siehe tools/leute_backen.mjs): flächige Low-Poly-Figuren mit Palettenfarben als Vertexfarben,
 * zerlegt in Rumpf, Beine (Oberschenkel/Unterschenkel) und Arme (Oberarm/Unterarm), damit die Gang- und Hiebanimation der Scharen sie bewegen kann.
 * Daten: apps/web/public/leute/leute.json + leute.bin. Fehlen sie, bleiben die selbst gebauten Menschen (`glatterMensch` in wesen.ts).
 */
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { werkzeugGeo, type Teil, type Glied } from './wesen.ts';

interface TeilMeta { glied: 'koerper' | 'bein' | 'knie' | 'arm' | 'ellbogen'; seite: number; p: [number, number, number]; hueft?: [number, number, number]; schulter?: [number, number, number]; off: number; n: number }
interface Figur { name: string; kleid: boolean; hoehe: number; hand: [number, number, number]; teile: TeilMeta[] }
let FIGUREN: Figur[] = [], BIN: ArrayBuffer | null = null, PUNKTE = 0, SKALA = 10000;

export async function leuteLaden(basis = new URL('leute/', document.baseURI).href): Promise<void> {
  if (BIN) return;
  try {
    const [meta, bin] = await Promise.all([fetch(basis + 'leute.json').then((r) => { if (!r.ok) throw new Error('leute.json'); return r.json(); }), fetch(basis + 'leute.bin').then((r) => { if (!r.ok) throw new Error('leute.bin'); return r.arrayBuffer(); })]);
    FIGUREN = meta.figuren; PUNKTE = meta.punkte; SKALA = meta.skala; BIN = bin;
  } catch (err) { console.warn('Menschenfiguren nicht geladen, selbst gebaute Menschen bleiben', err); FIGUREN = []; BIN = null; }
}
export const leuteBereit = (): boolean => !!BIN && FIGUREN.length > 0;
export const leuteNamen = (): string[] => FIGUREN.map((f) => f.name);

const KLEIDER = new Set(['peasant_2', 'peasant_4', 'peasant_6', 'city_dwellers_2', 'rich_citizens_2', 'rich_citizens_4', 'queen']);
const LINEAR: number[] = []; for (let i = 0; i < 256; i++) { const l = new THREE.Color().setRGB(i / 255, i / 255, i / 255, THREE.SRGBColorSpace).r, k = Math.min(1, Math.max(0, (l - 0.25) / 0.6)); LINEAR.push(l * (1 - 0.62 * k * k * (3 - 2 * k))); } // helle Töne stark abgedämpft: Weiß darf nicht strahlen (Bloom)
/** Teile einer Figur (Name wie `peasant_3`, `king`); werkzeug: axt/hacke (rechte Hand) oder sack (Rücken); null, wenn nicht geladen */
export function personTeile(name: string, werkzeug = ''): Teil[] | null {
  const f = FIGUREN.find((x) => x.name === name); if (!f || !BIN) return null;
  const teile: Teil[] = [], glieder = new Map<string, Glied>(), kleid = KLEIDER.has(name); // lange Kleider/Röcke: Beine kaum bewegen, sonst reißt der Rock auf
  const geo = (m: TeilMeta): THREE.BufferGeometry => {
    const P = new Int16Array(BIN!, m.off * 6, m.n * 3), C = new Uint8Array(BIN!, PUNKTE * 6 + m.off * 3, m.n * 3), pos = new Float32Array(m.n * 3), col = new Float32Array(m.n * 3);
    for (let i = 0; i < pos.length; i++) { pos[i] = P[i] / SKALA; col[i] = LINEAR[C[i]]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const w = toCreasedNormals(g, 1.25); w.computeBoundingSphere(); return w; // weiche Flächen, scharfe Knicke bleiben
  };
  // Eltern zuerst (Oberschenkel/Oberarm), damit Knie und Ellbogen sie finden
  const reihe = [...f.teile].sort((a, b) => ['koerper', 'bein', 'arm', 'knie', 'ellbogen'].indexOf(a.glied) - ['koerper', 'bein', 'arm', 'knie', 'ellbogen'].indexOf(b.glied));
  for (const m of reihe) {
    let glied: Glied | undefined;
    if (m.glied === 'bein' || m.glied === 'arm') { glied = { art: m.glied, seite: m.seite, p: m.p, staerke: m.glied === 'arm' ? 0.5 : kleid ? 0.12 : 0.6 }; glieder.set(m.glied + m.seite, glied); }
    else if (m.glied === 'knie' || m.glied === 'ellbogen') { const eltern = glieder.get((m.glied === 'knie' ? 'bein' : 'arm') + m.seite); glied = { art: m.glied, seite: m.seite, p: m.p, eltern, staerke: m.glied === 'ellbogen' ? 0.5 : kleid ? 0.1 : 0.5 }; glieder.set(m.glied + m.seite, glied); }
    const koerper = [geo(m)];
    if (werkzeug && m.glied === 'ellbogen' && m.seite > 0 && (werkzeug === 'axt' || werkzeug === 'hacke')) koerper.push(...werkzeugGeo(werkzeug, f.hand));
    if (werkzeug === 'sack' && m.glied === 'koerper') koerper.push(...werkzeugGeo('sack', f.hand));
    teile.push({ koerper, glow: [], glied });
  }
  return teile;
}
