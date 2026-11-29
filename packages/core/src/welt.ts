import { mhypot, mpow, msin, mcos } from './rechnen.ts';
import { h3, rng, noise, fbm, clamp01 } from './zufall.ts';

/**
 * Die Welt: 1024 × 1024 Blöcke (x, z von -512 bis 511), prozedural aus dem Seed des Weltcodes.
 * Alles hier ist rein rechnerisch (kein DOM, kein Three.js) und läuft in der Simulation, auf der
 * Seite und in den Hintergrund-Rechnern gleich.
 */
export const WR = 512, CH = 32;
export const B = { x: 0, z: -40 };                       // Hauptgebäude (Mitte)
export const RISS = { x: 6, z: B.z + 124 };               // erster Riss, durch den Pfad verbunden
export const RISS2 = { x: B.x + 150, z: B.z + 30 };       // öffnet sich später
/** alle Risse mit der Nacht, in der sie sich öffnen */
export const RISSE: { x: number; z: number; ab: number; name: string }[] = [
  { ...RISS, ab: 1, name: 'Südriss' }, { ...RISS2, ab: 5, name: 'Ostriss' },
  { x: B.x - 145, z: B.z + 75, ab: 11, name: 'Westriss' }, { x: B.x + 55, z: B.z - 150, ab: 21, name: 'Nordriss' }
];
export const GLUT = { x: B.x + 30, z: B.z + 16 }, TEICH = { x: B.x - 24, z: B.z + 6 };
export const PAL = {
  gras: ['#4f8234', '#5d8f3c', '#6a9a42', '#7ea74c'], erde: '#7b5636', stein: '#8a837b', stein2: '#7d766f', tief: '#575260',
  asche: ['#55514d', '#4c4845', '#5d5853'], ascheE: '#45403d', basalt: '#36333a',
  fels: ['#8d877f', '#9a948b', '#807a73'], schnee: '#eef0f2', pfad: ['#b49c6c', '#a58d5f']
};
export type Art = 'gras' | 'asche' | 'fels' | 'schnee' | 'w' | 'l';
export interface Spalte { h: number; a: Art; col: string; dep: number; db: number }
export interface Ort { typ: 'riss' | 'kristall'; x: number; z: number; r: number; spaeter?: boolean }

let SEED = 4127;
let ORTE: Ort[] | null = null;
const roheCache = new Map<number, ReturnType<typeof rohBerechnen>>();
const eckenCache = new Map<number, number>();
export function setzeSeed(s: number): void { SEED = s; ORTE = null; roheCache.clear(); HOEHEN.clear(); eckenCache.clear(); }
/** eingeebnetes Gelände: Kachel → neue Höhe */
const HOEHEN = new Map<number, number>();
const hk = (x: number, z: number) => (x + 600) * 2048 + (z + 600);
export function setzeHoehe(x: number, z: number, h: number): void { HOEHEN.set(hk(x, z), h); if (eckenCache.size) eckenCache.clear(); }
export function hoehenLeeren(): void { HOEHEN.clear(); if (eckenCache.size) eckenCache.clear(); }
export function hoehenListe(): [number, number][] { return [...HOEHEN]; }
export function hoeheGeaendert(x: number, z: number): number | undefined { return HOEHEN.get(hk(x, z)); }
export function seed(): number { return SEED; }

export function pfadX(z: number): number {
  const z0 = B.z + 13, t = clamp01((z - z0) / 30);
  return B.x + Math.round((msin((z - z0) * 0.05) * 12 + (msin(z * 0.03) - msin(z0 * 0.03)) * 10) * t);
}
/** Mitte des Pfads ohne Rundung (nur Darstellung) */
export function pfadMitte(z: number): number {
  const z0 = B.z + 13, t = clamp01((z - z0) / 30);
  return B.x + (msin((z - z0) * 0.05) * 12 + (msin(z * 0.03) - msin(z0 * 0.03)) * 10) * t;
}
/** Abstand zum Rand des Wegs: < 0 auf dem Weg, > 0 daneben; Breite schwankt (nur Darstellung). Die Rechnung bleibt bei amPfad(). Ergibt 99 außerhalb des Wegs. */
export function pfadRand(x: number, z: number): number {
  if (z <= B.z + 10 || z >= RISS.z + 3) return 99;
  const breite = 1.7 + 0.55 * (noise(z * 0.12, 3.1, SEED + 80) - 0.5) * 2 + 0.25 * (noise(z * 0.4, 7.7, SEED + 81) - 0.5) * 2;
  return Math.abs(x - pfadMitte(z)) - breite;
}
export function amPfad(x: number, z: number, w: number): boolean { return z > B.z + 11 && z < RISS.z + 2 && Math.abs(x - pfadX(z)) <= w; }

/** Aschegebiet an dieser Stelle? (gleiche Regel wie in rohBerechnen) */
function istAsche(x: number, z: number): boolean { const db = mhypot(x - B.x, z - B.z), t = clamp01((db - 18) / 14), dg = mhypot(x - GLUT.x, z - GLUT.z); return (fbm(x, z, 0.011, SEED + 50) > 0.63 && t > 0.8) || dg < 8; }
/** Regel: Wasser nie näher als 4 Blöcke an einem Aschegebiet – so liegt zwischen Lava und Wasser immer festes Land */
const WASSER_ABSTAND = 4;
function ascheNahe(x: number, z: number): boolean {
  for (const r of [2, WASSER_ABSTAND]) for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832; if (istAsche(Math.round(x + mcos(a) * r), Math.round(z + msin(a) * r))) return true; }
  return false;
}
function rohBerechnen(x: number, z: number) {
  const d = mhypot(x, z) / WR + (fbm(x, z, 0.012, SEED) - 0.5) * 0.16; if (d > 1) return null;
  const db = mhypot(x - B.x, z - B.z), t = clamp01((db - 18) / 14);
  const v = fbm(x, z, 0.035, SEED + 1), lo = fbm(x, z, 0.008, SEED + 2);
  const berg = Math.max(0, d - 0.8) * 44 * fbm(x, z, 0.05, SEED + 7) + Math.max(0, lo - 0.6) * 55 * fbm(x, z, 0.03, SEED + 8);
  let h = 6 + Math.round((Math.max(0, v - 0.46) * 18 + berg) * t);
  if (amPfad(x, z, 3)) h = Math.min(h, 7);
  let a: Art = 'gras';
  const dg = mhypot(x - GLUT.x, z - GLUT.z); let dr = Infinity; for (const q of RISSE) dr = Math.min(dr, mhypot(x - q.x, z - q.z));
  if ((fbm(x, z, 0.011, SEED + 50) > 0.63 && t > 0.8) || dg < 8) a = 'asche';
  let pool: Art | null = null;
  if (a === 'gras' && t > 0.7 && dr > 14 && !amPfad(x, z, 4) && (v < 0.32 || lo < 0.3)) pool = 'w';
  if (mhypot(x - TEICH.x, z - TEICH.z) < 3.6 + noise(x * 0.5, z * 0.5, 3)) pool = 'w';
  if (pool === 'w' && ascheNahe(x, z)) pool = null; // kein Wasser neben Asche/Lava
  if (a === 'asche' && dr > 14 && !amPfad(x, z, 4) && (fbm(x, z, 0.09, SEED + 60) < 0.3 || dg < 3.8 + noise(x * 0.4, z * 0.4, 5) * 1.5)) pool = 'l';
  if (dr < 12) h = Math.min(h, 8);
  if (h >= 12 && !pool) a = h >= 17 ? 'schnee' : 'fels';
  if (pool) { h = 5; a = pool; }
  return { d, db, h, a };
}
export function roh(x: number, z: number) {
  const k = (x + 600) * 2048 + (z + 600);
  let r = roheCache.get(k);
  if (r === undefined) { r = rohBerechnen(x, z); if (roheCache.size > 400000) roheCache.clear(); roheCache.set(k, r); }
  return r;
}
export function spalte(x: number, z: number): Spalte | null {
  const r = roh(x, z); if (!r) return null;
  let { h, a } = r; let col: string;
  const ov = HOEHEN.size ? HOEHEN.get(hk(x, z)) : undefined;
  if (ov !== undefined && a !== 'w' && a !== 'l') { h = ov; if (a === 'fels' || a === 'schnee') a = h >= 12 ? a : 'gras'; }
  if (a === 'gras') col = PAL.gras[Math.min(3, Math.floor(fbm(x, z, 0.16, SEED + 9) * 4.8))];
  else if (a === 'asche') {
    col = PAL.asche[Math.floor(h3(x, 0, z) * 3)];
    rand: for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { if (!dx && !dz) continue; const q = roh(x + dx, z + dz); if (q && q.a === 'l') { col = '#2f2a2a'; break rand; } }
  } else if (a === 'fels') col = PAL.fels[Math.floor(h3(x, 1, z) * 3)];
  else if (a === 'schnee') col = PAL.schnee;
  else if (a === 'w') col = '#6e6a52'; else col = '#2a1a14';
  const pool = a === 'w' || a === 'l';
  if (amPfad(x, z, 1.5) && !pool) col = PAL.pfad[(x + z) & 1];
  const dep = r.d > 0.86 ? Math.round((1 - mpow(Math.min(r.d, 1), 1.25)) * 60 + fbm(x, z, 0.2, SEED + 5) * 6) + 3 : 3;
  return { h, a, col, dep, db: r.db };
}
export function orte(): Ort[] {
  if (ORTE) return ORTE;
  const L: Ort[] = RISSE.filter((q) => roh(q.x, q.z)).map((q) => ({ typ: 'riss' as const, x: q.x, z: q.z, r: 10, spaeter: q.ab > 1 }));
  for (const [x, z] of [[400, 60], [-350, -220], [-120, 400]]) if (roh(x, z)) L.push({ typ: 'riss', x, z, r: 10, spaeter: true });
  for (const [x, z] of [[B.x + 34, B.z - 18], [B.x - 16, B.z - 34], [B.x - 46, B.z + 30]]) L.push({ typ: 'kristall', x, z, r: 8 });
  const r = rng(SEED + 5);
  for (let i = 0; i < 70; i++) {
    const x = Math.round((r() - 0.5) * 2 * WR * 0.9), z = Math.round((r() - 0.5) * 2 * WR * 0.9), s = roh(x, z);
    if (!s || s.a === 'w' || s.a === 'l' || s.db < 50 || amPfad(x, z, 8)) continue;
    L.push({ typ: 'kristall', x, z, r: 8 });
  }
  ORTE = L; return L;
}
/** Ist hier Platz für Bewuchs? (nicht Feste, Pfad, Orte, Becken) */
export function frei(x: number, z: number, s: Spalte): boolean {
  if (s.a === 'w' || s.a === 'l') return false;
  if (s.db < 24 || amPfad(x, z, 4)) return false;
  for (const o of orte()) if (Math.abs(x - o.x) < o.r && Math.abs(z - o.z) < o.r && mhypot(x - o.x, z - o.z) < o.r) return false;
  return true;
}
export type Deko = { art: 'baum'; typ: string } | { art: 'fels' } | { art: 'gras' } | null;
/** Was wächst auf dieser Kachel? Gleiche Antwort für Grafik und Simulation. */
export function deko(x: number, z: number, s: Spalte | null = spalte(x, z)): Deko {
  if (!s || !frei(x, z, s)) return null;
  const a = s.a, wald = fbm(x, z, 0.045, SEED + 20);
  const p = a === 'gras' ? (wald > 0.58 ? 0.06 : 0.007) : a === 'asche' ? 0.02 : a === 'fels' ? 0.02 : 0;
  if (h3(x, 9, z) < p) {
    const q = h3(x, 5, z);
    const typ = a === 'asche' ? 'tot' : (a === 'fels' || (wald > 0.66 && h3(x, 4, z) > 0.4)) ? 'tanne' : q > 0.94 ? 'leucht' : q > 0.84 ? 'herbst' : q > 0.7 ? 'busch' : 'laub';
    return { art: 'baum', typ };
  }
  if (h3(x, 11, z) < (a === 'fels' ? 0.05 : 0.008)) return { art: 'fels' };
  if (a === 'gras' && h3(x, 12, z) < 0.12) return { art: 'gras' };
  return null;
}
export function istWald(x: number, z: number, s: Spalte): boolean { return s.a === 'gras' && fbm(x, z, 0.045, SEED + 20) > 0.58 && frei(x, z, s); }
/** Kann man hier gehen? (keine Becken, keine hohen Felsen) */
export function begehbar(s: Spalte | null): boolean { return !!s && s.a !== 'w' && s.a !== 'l' && s.h < 14; }
export function hoehe(x: number, z: number): number { const s = spalte(Math.floor(x), Math.floor(z)); return s ? s.h + 1 : 0; }

// ---------- glattes Gelände (nur Darstellung; die Simulation rechnet weiter mit hoehe()) ----------
/** Wasser- und Lavaspiegel (Oberkante der Becken liegt tiefer, damit Ufer sanft ansteigen) */
export const WASSER_Y = 6.72, LAVA_Y = 6.62;
/** Oberkante einer Spalte für das glatte Gelände; Becken liegen etwas tiefer; −1000 = kein Land */
function oben(x: number, z: number): number {
  const r = roh(x, z); if (!r) return -1000;
  if (r.a === 'w') return r.h + 0.5; if (r.a === 'l') return r.h + 0.6;
  const ov = HOEHEN.size ? HOEHEN.get(hk(x, z)) : undefined;
  return (ov !== undefined ? ov : r.h) + 1;
}
const GW = [0.1, 0.4, 0.4, 0.1];
/** zusätzliches Geländerelief (nur Darstellung): weit auslaufend an Feste, Pfad und Rissen, damit Bauplätze und Wege eben bleiben */
function relief(x: number, z: number): number {
  const db = mhypot(x - B.x, z - B.z); if (db < 34) return 0;
  let m = clamp01((db - 34) / 40);
  if (amPfad(x, z, 12)) m *= clamp01((Math.abs(x - pfadX(z)) - 5) / 7);
  for (const q of RISSE) { const d = mhypot(x - q.x, z - q.z); if (d < 36) m *= clamp01((d - 14) / 22); }
  if (m <= 0) return 0;
  const gross = (fbm(x, z, 0.028, SEED + 90) - 0.5) * 2, mittel = (fbm(x, z, 0.09, SEED + 91) - 0.5) * 2, ruecken = 1 - Math.abs(fbm(x, z, 0.045, SEED + 92) - 0.5) * 4;
  return m * (1.9 * gross + 0.6 * mittel + 0.9 * Math.max(0, ruecken - 0.35));
}
/** Höhe der Ecke (i, j) zwischen den vier Spalten i−1…i × j−1…j: gewichteter Mittelwert über 4 × 4 Spalten (Stufen werden zu Hängen) */
export function eckeHoehe(i: number, j: number): number {
  const k = hk(i, j), c = eckenCache.get(k); if (c !== undefined) return c;
  let s = 0, w = 0, frei = true, becken = false;
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const t = oben(i - 2 + a, j - 2 + b); if (t < -900) continue; const g = GW[a] * GW[b]; s += t * g; w += g; if (a > 0 && a < 3 && b > 0 && b < 3) { const r = roh(i - 2 + a, j - 2 + b); if (r && (r.a === 'w' || r.a === 'l')) { frei = false; becken = true; } else if (r && HOEHEN.size && HOEHEN.has(hk(i - 2 + a, j - 2 + b))) frei = false; } }
  let v = w > 0 ? s / w : 6;
  if (frei) v += relief(i, j);
  if (becken) v += (fbm(i, j, 0.38, SEED + 93) - 0.5) * 0.6 + (fbm(i, j, 0.12, SEED + 94) - 0.5) * 0.35; // Ufer und Lavarand wellig, damit die Uferlinie unregelmäßig verläuft
  { const pr = pfadRand(i, j); if (pr < 0.8) v -= 0.13 * clamp01((0.8 - pr) / 1.6); } // Weg liegt etwas tiefer, Ränder laufen sanft aus // sanfte Hügel und Rücken nur in der Darstellung, nicht an Becken, Pfad, Feste und geebneten Stellen
  if (eckenCache.size > 250000) eckenCache.clear();
  eckenCache.set(k, v); return v;
}
/** Höhe des glatten Geländes an einer beliebigen Stelle (zweilinear zwischen den Ecken) */
export function bodenHoehe(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const a = eckeHoehe(i, j), b = eckeHoehe(i + 1, j), c = eckeHoehe(i, j + 1), d = eckeHoehe(i + 1, j + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
