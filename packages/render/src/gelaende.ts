import { CH, WR, bodenHoehe, eckeHoehe, fbm, seed, pfadRand, pfadMitte, spalte, WASSER_Y, LAVA_Y, type Spalte } from '@runeboom/core';
import { lin, srgbLin } from './voxel.ts';

/**
 * Glattes Gelände im „Foto-Look“: statt Blöcken ein Höhennetz mit weichen Hängen, Vertexfarben mit Flecken,
 * Fels an steilen Hängen und feuchtem Ufer. Wird im Hintergrund-Rechner gebaut (nur Zahlenfelder).
 * Höhen kommen aus `bodenHoehe()` (core/welt.ts), damit Bäume, Felsen und Figuren genau auf dem Boden stehen.
 */
/** Trampelpfade der Kachel (aus trampel.ts, Teilstücke je 5 Zahlen), vor dem Bauen einer Kachel gesetzt */
let TRAMPEL: number[] = [];
export const setzeTrampel = (l: number[]): void => { TRAMPEL = l; };
/** Gebäude-Grundrisse der Kachel ([x, z, w, d, id] je Bau), siehe trampel.ts */
let BAUTEN: number[] = [];
export const setzeBauten = (l: number[]): void => { BAUTEN = l; };
/** Straßen von den Rissen zur Burg (Spiel.strassen): Polylinien als [Punktzahl, x, z, x, z, …, Punktzahl, …], vor dem Bauen einer Kachel gesetzt */
let STRASSEN: number[] = [];
export const setzeStrassen = (l: number[]): void => { STRASSEN = l; };
/** halbe Breite der Straßen (m) */
export const STRASSE_HB = 1.5;
/** Abstand zum Straßenrand (< 0 auf der Straße), 99 ohne Straße in der Nähe */
export function strassenRand(x: number, z: number): number {
  let m = 99; for (let i = 0; i < STRASSEN.length;) { const n = STRASSEN[i]; for (let k = 1; k < n; k++) { const a = i + 1 + (k - 1) * 2; m = Math.min(m, segAbstand(x, z, STRASSEN[a], STRASSEN[a + 1], STRASSEN[a + 2], STRASSEN[a + 3])); } i += 1 + n * 2; }
  return m - STRASSE_HB;
}
/** Abstand zum nächsten Gebäude (0 innen), für Baumgrößen am Siedlungsrand */
export function bauAbstand(x: number, z: number): number {
  let m = 99; for (let i = 0; i < BAUTEN.length; i += 5) { const dx = Math.max(BAUTEN[i] - x, 0, x - (BAUTEN[i] + BAUTEN[i + 2])), dz = Math.max(BAUTEN[i + 1] - z, 0, z - (BAUTEN[i + 1] + BAUTEN[i + 3])); m = Math.min(m, Math.hypot(dx, dz)); }
  return m;
}
function segAbstand(px: number, pz: number, x0: number, z0: number, x1: number, z1: number): number {
  const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz, t = l2 > 0 ? Math.min(1, Math.max(0, ((px - x0) * dx + (pz - z0) * dz) / l2)) : 0;
  return Math.hypot(px - (x0 + dx * t), pz - (z0 + dz * t));
}
/** Fotoböden der Übersicht (Fernsicht): wie bodenGewichte, aber ohne Bäume/Wege/Gebäude der Kachel (die liegen nur nah), w = Wassernachbar */
function uebersichtGewichte(gw: number[], wx: number, wz: number, ny: number, wasser: boolean, sd: number): void {
  gw.fill(0); const s = spalte(Math.floor(wx), Math.floor(wz)); if (!s) return; const art = s.a;
  let rest = 1; const nimm = (v: number): number => { const a = Math.min(rest, Math.max(0, v)); rest -= a; return a; };
  if (art === 'w') { uferVerteilen(gw, 1, wx, wz, sd, nimm); return; } if (art === 'l') { gw[G.lava] = 1; return; }
  const n = fbm(wx, wz, 0.35, sd + 61) - 0.5, m3 = fbm(wx, wz, 0.18, sd + 33), wf = fbm(wx, wz, 0.045, sd + 20) + n * 0.05, steil = glatt(0.2, 0.4, 1 - ny + n * 0.12);
  if (art === 'schnee') { gw[G.geroell] = nimm(steil * 0.8); gw[G.schnee] = rest; return; }
  if (art === 'asche') { gw[G.kruste] = nimm(glatt(0.62, 0.75, fbm(wx, wz, 0.08, sd + 66)) * 0.6); ascheVerteilen(gw, wx, wz, ascheRand(wx, wz, spalte), sd, nimm); gw[G.asche] += rest; return; }
  if (wasser) uferVerteilen(gw, 0.7, wx, wz, sd, nimm);
  gw[G.dorf] = nimm((1 - glatt(5, 12, s.db + n * 6)) * 0.85); gw[G.pfad] = nimm(art !== 'gras' && art !== 'fels' ? 0.7 : glatt(0.66, 0.8, m3 + n * 0.25) * 0.8);
  gw[G.geroell] = nimm(art === 'fels' ? 1 : steil); const wald = glatt(0.575, 0.62, wf); gw[G.wald] = nimm(wald); gw[G.moos] = nimm(glatt(0.52, 0.575, wf) * 0.85 * (1 - wald)); gw[G.wiese] = rest;
}
export interface BodenNetz { p: Float32Array; n: Float32Array; c: Float32Array; i: Uint32Array; uv: Float32Array; b1?: Float32Array; b2?: Float32Array; b3?: Float32Array; b4?: Float32Array; b5?: Float32Array; weg?: Float32Array }
/** Fotoböden (Reihenfolge der Ebenen im Texturstapel, siehe boden.ts): Gewichte je Eckpunkt in b1 (Wiese, Moos, Waldboden, Licht) und b2 (Pfad, Dorf, Geröll, Ufer); dahinter das Straßenband (weg: entlang, quer, halbe Breite, Pflaster 0/1);
 *  Rest auf 1 = alter Boden (Vertexfarbe × Muster) für Schnee, Asche, Lava, Wassergrund */
export const BODEN_ARTEN = ['wiese', 'moos', 'wald', 'pfad', 'dorf', 'geroell', 'ufer', 'wegerde', 'pflaster', 'sand', 'sandstein', 'schlamm', 'schnee', 'asche', 'kruste', 'lava', 'schnee2', 'laub1', 'laub2', 'laub3', 'schneedecke', 'brand', 'schotter', 'geroellfeld'] as const;

const klemme = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const glatt = (a: number, b: number, t: number) => { const u = klemme((t - a) / (b - a)); return u * u * (3 - 2 * u); };
const KIES = lin('#857c6c'), SAND2 = lin('#b9a77d'), BASALT = lin('#27221f'), GLUTROT = lin('#8c360f'), ERDWEG = lin('#a68a5c'), WEGDUNKEL = lin('#6a5638'), RANDERDE = lin('#4a3c26'), FELS = lin('#857d70'), FELS_DUNKEL = lin('#5a544b'), ERDE = lin('#6f5a3c'), SAND = lin('#8d8466'), SCHLAMM = lin('#4f4d35'), RAND = lin('#5d5750');

/** Normale des glatten Geländes (Mittelpunktsdifferenzen, über Kachelgrenzen hinweg gleich) */
export function bodenNormale(x: number, z: number, e = 0.5): [number, number, number] {
  const dx = bodenHoehe(x - e, z) - bodenHoehe(x + e, z), dz = bodenHoehe(x, z - e) - bodenHoehe(x, z + e), l = Math.hypot(dx, 2 * e, dz);
  return [dx / l, 2 * e / l, dz / l];
}

/**
 * Farbe an einer Stelle: Mittel der Spalten ringsum (an Spaltenecken vier, an Kanten zwei, in der Mitte eine),
 * dazu Flecken (groß: warm/kühl, klein: hell/dunkel), Fels an Steilhängen, Sand und Schlamm am Wasser.
 */
export function farbeAn(wx: number, wz: number, hv: number, ny: number, S: (x: number, z: number) => Spalte | null, sd: number, gw?: number[], occ = 0): number[] {
  if (gw) gw.fill(0);
  const fx = wx - Math.floor(wx), fz = wz - Math.floor(wz);
  const xs = fx === 0 ? [wx - 1, wx] : [Math.floor(wx)], zs = fz === 0 ? [wz - 1, wz] : [Math.floor(wz)];
  let r = 0, g = 0, b = 0, n = 0, art = '', db = 99;
  for (const x of xs) for (const z of zs) { const s = S(x, z); if (!s) continue; const c = lin(s.col); r += c[0]; g += c[1]; b += c[2]; n++; art = s.a; db = Math.min(db, s.db); }
  if (!n) return RAND;
  r /= n; g /= n; b /= n;
  const m1 = fbm(wx, wz, 0.55, sd + 31), m2 = fbm(wx, wz, 0.06, sd + 32), m3 = fbm(wx, wz, 0.18, sd + 33);
  const grau = art === 'asche' || art === 'schnee' || art === 'l';
  if (art === 'gras') {
    { const l = r * 0.2126 + g * 0.7152 + b * 0.0722; r = (r + (l - r) * 0.5) * 0.82; g = (g + (l - g) * 0.5) * 0.78; b = (b + (l - b) * 0.5) * 0.68; } // etwas gedeckter und wärmer, wie echtes Gras
    { // Wiesenflecken wie in chunk.ts (gleiches Rauschen): unter dem Teppich sattes, dunkleres Grün, daneben trockener Boden
      const fleck = fbm(wx, wz, 0.075, sd + 101) * 0.75 + fbm(wx, wz, 0.22, sd + 102) * 0.25, t = glatt(0.46, 0.58, fleck);
      r += (r * 0.8 - r) * t; g += (g * 1.12 - g) * t; b += (b * 0.8 - b) * t;
      r += (ERDE[0] - r) * (1 - t) * 0.18; g += (ERDE[1] - g) * (1 - t) * 0.18; b += (ERDE[2] - b) * (1 - t) * 0.18;
    }
    const warm = (m2 - 0.5) * 2.2; // große Flecken: sonnengelbes Gras gegen dunkles, kühles
    r *= 1 + warm * 0.8; g *= 1 + warm * 0.2; b *= 1 - warm * 0.45;
    const dorf = (1 - glatt(10, 36, db)) * 0.32; // in der Siedlung ist der Boden stärker betreten: weniger Rasen, mehr Erde
    r += (ERDE[0] - r) * dorf; g += (ERDE[1] - g) * dorf; b += (ERDE[2] - b) * dorf;
    const erde = glatt(0.5, 0.72, m3); // kahle und trockene Stellen
    r += (ERDE[0] - r) * erde * 0.65; g += (ERDE[1] - g) * erde * 0.65; b += (ERDE[2] - b) * erde * 0.65;
  }
  { const l = r * 0.2126 + g * 0.7152 + b * 0.0722; r = l + (r - l) * 0.88; g = l + (g - l) * 0.88; b = l + (b - l) * 0.88; } // insgesamt etwas gedeckter
  const hell = (grau ? 0.88 : 0.8) + (grau ? 0.22 : 0.4) * m1;
  r *= hell; g *= hell; b *= hell;
  // Steilhänge zeigen Fels (nur dort, wo kein Schnee liegt)
  const steil = glatt(0.2, 0.46, 1 - ny) * (art === 'schnee' ? 0.25 : 1);
  if (steil > 0) { const k = FELS_DUNKEL, f = FELS, t = glatt(0.3, 0.7, m1); const fr = k[0] + (f[0] - k[0]) * t, fg = k[1] + (f[1] - k[1]) * t, fb = k[2] + (f[2] - k[2]) * t; r += (fr - r) * steil * 0.75; g += (fg - g) * steil * 0.75; b += (fb - b) * steil * 0.75; }
  // Ufer und Lavarand: Bänder mit unregelmäßiger Breite (Rauschen), dazu Sand-, Kies- und Schlammflecken
  if (art !== 'w') {
    let dw = 99, lava = false;
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) { const q = S(Math.floor(wx) + dx, Math.floor(wz) + dz); if (!q) continue; if (q.a === 'w') dw = Math.min(dw, Math.hypot(Math.floor(wx) + dx + 0.5 - wx, Math.floor(wz) + dz + 0.5 - wz) - 0.5); else if (q.a === 'l') lava = true; }
    if (dw < 5) { // Abstand zum Wasser in Blöcken bestimmt die Bänder: feucht, Kies, Sand – jeweils mit wechselnder Breite
      const nass = glatt(0.9 + 0.7 * m3, 0.0, dw), kies = glatt(2.2 + 2.0 * m3, 0.5, dw) * glatt(0.3, 0.62, m1) * (1 - nass * 0.5), sand = glatt(3.2 + 1.8 * m2, 0.7, dw) * glatt(0.4, 0.66, m3) * (1 - kies * 0.6), kv = 0.75 + 0.5 * m1;
      r += (SAND2[0] - r) * sand * 0.85; g += (SAND2[1] - g) * sand * 0.85; b += (SAND2[2] - b) * sand * 0.85;
      r += (KIES[0] * kv - r) * kies * 0.85; g += (KIES[1] * kv - g) * kies * 0.85; b += (KIES[2] * kv - b) * kies * 0.85;
      r += (SCHLAMM[0] - r) * nass * 0.7; g += (SCHLAMM[1] - g) * nass * 0.7; b += (SCHLAMM[2] - b) * nass * 0.7;
    }
    if (lava) { // Lava: abgekühlte Basaltkruste mit glimmenden Rissen, nach außen Asche und Fels
      const e = hv - LAVA_Y, bw = 0.9 + 0.9 * m3, kruste = glatt(bw, -0.1, e) * (0.75 + 0.25 * m1), glut = glatt(0.35, -0.2, e) * glatt(0.55, 0.8, m1) * 0.55;
      r += (BASALT[0] - r) * kruste; g += (BASALT[1] - g) * kruste; b += (BASALT[2] - b) * kruste;
      r += (GLUTROT[0] - r) * glut; g += (GLUTROT[1] - g) * glut; b += (GLUTROT[2] - b) * glut;
    }
  }
  // Straßen: Band im Bodenshader (wegAn), die Farbe hier bleibt die des Bodens daneben
  if (TRAMPEL.length && art !== 'w') { // festgetretene Wege zwischen Gebäuden: Erde mit dunklerer Mitte, unregelmäßiger Rand
    let w = 0, mitte = 0;
    for (let i = 0; i < TRAMPEL.length; i += 5) { const d = segAbstand(wx, wz, TRAMPEL[i], TRAMPEL[i + 1], TRAMPEL[i + 2], TRAMPEL[i + 3]) + (m1 - 0.5) * 0.9, k = glatt(1.55, 0.35, d) * TRAMPEL[i + 4]; if (k > w) { w = k; mitte = glatt(0.7, 0.0, d); } }
    if (w > 0) { const k = 0.85 + 0.3 * m1, er = [ERDWEG[0] * k, ERDWEG[1] * k, ERDWEG[2] * k], dk = [WEGDUNKEL[0] * k, WEGDUNKEL[1] * k, WEGDUNKEL[2] * k]; r += (er[0] + (dk[0] - er[0]) * mitte * 0.5 - r) * w * 0.92; g += (er[1] + (dk[1] - er[1]) * mitte * 0.5 - g) * w * 0.92; b += (er[2] + (dk[2] - er[2]) * mitte * 0.5 - b) * w * 0.92; }
  }
  if (BAUTEN.length && art !== 'w') { // um jedes Gebäude festgetretene Erde mit unregelmäßigem Rand (Rauschen): Gras beginnt erst weiter draußen, weich
    let w = 0; for (let i = 0; i < BAUTEN.length; i += 5) { const dx = Math.max(BAUTEN[i] - wx, 0, wx - (BAUTEN[i] + BAUTEN[i + 2])), dz = Math.max(BAUTEN[i + 1] - wz, 0, wz - (BAUTEN[i + 1] + BAUTEN[i + 3])), d = Math.hypot(dx, dz) + (fbm(wx, wz, 0.5, BAUTEN[i + 4] * 31 + 7) - 0.5) * 2.0 + (m1 - 0.5) * 0.6, k = glatt(2.3, 0.4, d); if (k > w) w = k; }
    if (w > 0) { const k = 0.8 + 0.3 * m1, er = [(WEGDUNKEL[0] * 0.8 + ERDWEG[0] * 0.3) * k, (WEGDUNKEL[1] * 0.8 + ERDWEG[1] * 0.3) * k, (WEGDUNKEL[2] * 0.8 + ERDWEG[2] * 0.3) * k]; r += (er[0] - r) * w * 0.7; g += (er[1] - g) * w * 0.7; b += (er[2] - b) * w * 0.7; }
  }
  if (gw) bodenGewichte(gw, wx, wz, art, db, ny, occ, S, m1, m3, sd);
  return [r, g, b];
}
/** Anteile der Fotoböden an einer Stelle (siehe BODEN_ARTEN): Wald/Moos aus der Verdeckung durch Bäume, Pfad aus Wegen und Trampelpfaden,
 *  Dorf um Gebäude, Geröll an Steilhängen, auf Fels und im Uferkies; die Wiese füllt den Rest. Ränder unregelmäßig über Rauschen. */
/** Plätze der Bodenarten in den Gewichten (gw) – Reihenfolge der Attribute aB1.xyz, aB2.xyzw, aB3.xyzw, aB4.xyz; Ebene im Texturstapel: k < 7 → k, sonst k + 2 */
export const G = { wiese: 0, moos: 1, wald: 2, pfad: 3, dorf: 4, geroell: 5, ufer: 6, sand: 7, sandstein: 8, schlamm: 9, schnee: 10, asche: 11, kruste: 12, lava: 13, brand: 14, schotter: 15, geroellfeld: 16 } as const;
export const GZAHL = 17; // Plätze 14–16 in aB5.xyz, Ebenen 21–23
/** Uferart nach großem Rauschen: Schlammufer, Kiesufer (Kies + Sand mit Steinen) oder Sandstrand; verteilt einen Anteil weich auf die vier Böden */
function uferVerteilen(gw: number[], anteil: number, wx: number, wz: number, sd: number, nimm: (v: number) => number): void {
  const typ = fbm(wx, wz, 0.03, sd + 64), schl = glatt(0.46, 0.36, typ), sand = glatt(0.54, 0.64, typ), kies = Math.max(0, 1 - schl - sand), st = glatt(0.4, 0.6, fbm(wx, wz, 0.2, sd + 65));
  gw[G.schlamm] += nimm(anteil * schl); gw[G.sand] += nimm(anteil * sand); gw[G.ufer] += nimm(anteil * kies * (1 - st * 0.6)); gw[G.sandstein] += nimm(anteil * kies * st * 0.6);
}
/** Abstand zum Rand der Aschefläche (nächste Spalte, die weder Asche noch Lava ist), höchstens 7 */
function ascheRand(wx: number, wz: number, S: (x: number, z: number) => Spalte | null): number {
  const fx = Math.floor(wx), fz = Math.floor(wz); let d = 7;
  for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) { const e = Math.hypot(fx + dx + 0.5 - wx, fz + dz + 0.5 - wz) - 0.5; if (e >= d) continue; const q = S(fx + dx, fz + dz); if (q && q.a !== 'asche' && q.a !== 'l') d = e; }
  return Math.max(0, d);
}
/** Aschefläche: grundsätzlich Steinboden und Geröllfeld (große, weich wechselnde Flecken), am Rand ein schmaler, ausgefranster Saum aus verbranntem Boden,
 *  dazwischen als Ausnahme Flecken aus dunklem Fels (asche) und verbranntem Boden */
function ascheVerteilen(gw: number[], wx: number, wz: number, rand: number, sd: number, nimm: (v: number) => number): void {
  const dr = rand + (fbm(wx, wz, 0.15, sd + 70) - 0.5) * 3 + (fbm(wx, wz, 0.5, sd + 74) - 0.5) * 1.2; // ausgefranster Rand
  const f1 = fbm(wx, wz, 0.04, sd + 71) + (fbm(wx, wz, 0.3, sd + 75) - 0.5) * 0.15, f2 = fbm(wx, wz, 0.07, sd + 72) + (fbm(wx, wz, 0.35, sd + 76) - 0.5) * 0.12, f3 = fbm(wx, wz, 0.09, sd + 73);
  gw[G.brand] += nimm(Math.max(glatt(2.4, 0.6, dr), glatt(0.66, 0.74, f3) * 0.8)); // Saum + seltene Brandflecken
  gw[G.asche] += nimm(glatt(0.63, 0.72, f2) * 0.9); // dunkler Fels nur stellenweise
  const r = nimm(1), t = glatt(0.4, 0.6, f1); gw[G.geroellfeld] += r * t; gw[G.schotter] += r * (1 - t);
}
function lavaAbstand(wx: number, wz: number, S: (x: number, z: number) => Spalte | null, r = 3): number {
  let d = 99; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) { const q = S(Math.floor(wx) + dx, Math.floor(wz) + dz); if (q && q.a === 'l') d = Math.min(d, Math.hypot(Math.floor(wx) + dx + 0.5 - wx, Math.floor(wz) + dz + 0.5 - wz) - 0.5); }
  return d;
}
function bodenGewichte(gw: number[], wx: number, wz: number, art: string, db: number, ny: number, occ: number, S: (x: number, z: number) => Spalte | null, m1: number, m3: number, sd: number): void {
  let rest = 1; const nimm = (v: number): number => { const a = Math.min(rest, Math.max(0, v)); rest -= a; return a; };
  if (art === 'w') { uferVerteilen(gw, 1, wx, wz, sd, nimm); return; } // Grund unter dem Wasser wie das Ufer daneben
  if (art === 'l') { gw[G.lava] = 1; return; }
  const n = fbm(wx, wz, 0.35, sd + 61) - 0.5, n2 = fbm(wx, wz, 0.09, sd + 62) - 0.5, steil = glatt(0.2, 0.4, 1 - ny + n * 0.12);
  if (art === 'schnee') { gw[G.geroell] = nimm(steil * 0.8); gw[G.schnee] = rest; return; }
  if (art === 'asche') { // Lavarand: glühender Rand, abgekühlte Kruste, dann Asche/Basalt
    const dl = lavaAbstand(wx, wz, S); gw[G.lava] = nimm(glatt(0.9, 0.05, dl + n * 0.5)); gw[G.kruste] = nimm(glatt(2.6 + m3, 0.5, dl + n * 1.2)); ascheVerteilen(gw, wx, wz, ascheRand(wx, wz, S), sd, nimm); gw[G.asche] += rest; return;
  }
  let moos = 0, wald = 0, pfad = 0, dorf = 0, geroell = 0, uferA = 0, nass = 0;
  if (art === 'fels') geroell = 1;
  else if (art !== 'gras') pfad = 0.7; // Sand, Erde
  const wf = fbm(wx, wz, 0.045, sd + 20) + n * 0.05 + occ * 0.06; // Waldfeld wie deko() in welt.ts (dort stehen die dichten Wälder)
  wald = Math.max(glatt(0.575, 0.62, wf), glatt(0.45, 0.75, occ + n * 0.3) * 0.8); moos = Math.max(glatt(0.52, 0.575, wf) * 0.85, glatt(0.12, 0.32, occ + n * 0.25) * 0.7) * (1 - wald) + glatt(0.6, 0.78, m3 + n2 * 0.3) * 0.3;
  // Ufer: nasser Schlammsaum direkt am Wasser, dahinter Uferband (Schlamm, Kies, Sand – je nach Uferabschnitt), dann feuchtes Moos
  let dw = 99; for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) { const q = S(Math.floor(wx) + dx, Math.floor(wz) + dz); if (q && q.a === 'w') dw = Math.min(dw, Math.hypot(Math.floor(wx) + dx + 0.5 - wx, Math.floor(wz) + dz + 0.5 - wz) - 0.5); }
  if (dw < 4) { nass = glatt(0.55 + 0.4 * m3, 0.0, dw + n * 0.5); uferA = glatt(1.6 + 1.4 * m3, 0.2, dw + n * 1.1); moos = Math.max(moos, glatt(3.2, 1.2, dw + n * 1.5) * (1 - uferA) * 0.8); }
  geroell = Math.max(geroell, steil); // Steilhang
  // die Straße vom Riss zur Burg ist ein Band entlang der Wegrichtung (wegAn); hier Trampelpfade zwischen Gebäuden und kahle Stellen
  pfad = Math.max(pfad, glatt(0.66, 0.8, m3 + n * 0.25) * 0.8); // kahle Stellen
  if (TRAMPEL.length) { let w = 0; for (let i = 0; i < TRAMPEL.length; i += 5) w = Math.max(w, glatt(1.5, 0.35, segAbstand(wx, wz, TRAMPEL[i], TRAMPEL[i + 1], TRAMPEL[i + 2], TRAMPEL[i + 3]) + n * 1.1) * TRAMPEL[i + 4]); if (db < 24 && m1 + n > 0.55) dorf = Math.max(dorf, w); else pfad = Math.max(pfad, w); }
  if (BAUTEN.length) { let w = 0; for (let i = 0; i < BAUTEN.length; i += 5) { const dx = Math.max(BAUTEN[i] - wx, 0, wx - (BAUTEN[i] + BAUTEN[i + 2])), dz = Math.max(BAUTEN[i + 1] - wz, 0, wz - (BAUTEN[i + 1] + BAUTEN[i + 3])); w = Math.max(w, glatt(3.6, 0.8, Math.hypot(dx, dz) + n * 2.4 + n2 * 2)); } dorf = Math.max(dorf, w); }
  dorf = Math.max(dorf, (1 - glatt(5, 12, db + n * 6)) * 0.85); // Platz direkt an der Burg
  // Vorrang: nasser Saum > Ufer > Dorf > Pfad > Geröll > Wald > Moos > Wiese (jede Lage nimmt vom Rest)
  gw[G.schlamm] = nimm(nass); uferVerteilen(gw, uferA, wx, wz, sd, nimm);
  gw[G.dorf] = nimm(dorf); gw[G.pfad] = nimm(pfad); gw[G.geroell] = nimm(geroell); gw[G.wald] = nimm(wald); gw[G.moos] = nimm(moos); gw[G.wiese] = art === 'gras' || art === 'fels' ? rest : nimm(rest * 0.6);
}


/** Wand am Inselrand: Kante e0 → e1 (Eckpunktnummern in p), nach außen in Richtung (dx, dz), 24 Blöcke tief */
function randWand(p: Float32Array, e0: number, e1: number, dx: number, dz: number, skp: number[], skn: number[], skc: number[], ski: number[]): void {
  const base = skp.length / 3;
  for (const e of [e0, e1]) { skp.push(p[e * 3], p[e * 3 + 1], p[e * 3 + 2]); skn.push(dx, 0, dz); skc.push(RAND[0], RAND[1], RAND[2]); }
  for (const e of [e0, e1]) { skp.push(p[e * 3], p[e * 3 + 1] - 24, p[e * 3 + 2]); skn.push(dx, 0, dz); skc.push(RAND[0] * 0.5, RAND[1] * 0.5, RAND[2] * 0.5); }
  if (dx === 1 || dz === -1) ski.push(base, base + 1, base + 2, base + 1, base + 3, base + 2); else ski.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
}

/** Straßenband an einer Stelle: [entlang (m, fortlaufend ab dem Riss), quer (m, mit Vorzeichen), halbe Breite (0 = weit weg), 0 = Erdweg].
 *  Straßen kommen aus Spiel.strassen (Weg der Wesen vom Riss zur Burg); die Breite schwankt leicht. */
function wegAn(wx: number, wz: number, aus: number[]): void {
  aus[0] = 0; aus[1] = 0; aus[2] = 0; aus[3] = 0; let best = 4;
  for (let i = 0; i < STRASSEN.length;) {
    const n = STRASSEN[i]; let sAcc = 0;
    for (let k = 1; k < n; k++) {
      const a = i + 1 + (k - 1) * 2, x0 = STRASSEN[a], z0 = STRASSEN[a + 1], dx = STRASSEN[a + 2] - x0, dz = STRASSEN[a + 3] - z0, l = Math.hypot(dx, dz) || 1;
      const t = Math.min(1, Math.max(0, ((wx - x0) * dx + (wz - z0) * dz) / (l * l))), ad = Math.hypot(wx - x0 - dx * t, wz - z0 - dz * t), sh = sAcc + t * l;
      const hb = STRASSE_HB * (0.88 + 0.24 * fbm(sh, 3.1, 0.12, 77)), rand = ad - hb;
      if (rand < best) { best = rand; aus[0] = sh; aus[1] = Math.sign((wx - x0) * dz - (wz - z0) * dx) * ad - (Math.sin(sh * 0.13 + i) * 0.55 + Math.sin(sh * 0.31 + 2 * i) * 0.3); aus[2] = hb; } // leichtes Mäandern
      sAcc += l;
    }
    i += 1 + n * 2;
  }
}

/** Boden einer Kachel. fein: 2 × 2 Eckpunkte je Block mit feinem Farbrauschen und leichten Unebenheiten, sonst 1 × 1. */
export function bodenNetz(cx: number, cz: number, fein: boolean, S: (x: number, z: number) => Spalte | null, quellen: number[] = []): BodenNetz {
  const ox = cx * CH, oz = cz * CH, R = fein ? 2 : 1, M = CH * R, V = M + 1, sd = seed();
  const p = new Float32Array(V * V * 3), nn = new Float32Array(V * V * 3), c = new Float32Array(V * V * 3), uvk = new Float32Array(V * V * 2), b1 = new Float32Array(V * V * 4), b2 = new Float32Array(V * V * 4), b3 = new Float32Array(V * V * 4), b4 = new Float32Array(V * V * 4), b5 = new Float32Array(V * V * 4), wg = new Float32Array(V * V * 4), gw = new Array<number>(GZAHL).fill(0), wa = [0, 0, 0, 0];
  for (let a = 0; a < V; a++) for (let b = 0; b < V; b++) {
    const lx = a / R, lz = b / R, wx = ox + lx, wz = oz + lz;
    let h = bodenHoehe(wx, wz);
    const innen = a > 0 && a < M && b > 0 && b < M;
    if (fein && innen) h += (fbm(wx, wz, 0.9, sd + 41) - 0.5) * 0.16; // kleine Unebenheiten (nie am Kachelrand, dort muss alles passen)
    const nm = bodenNormale(wx, wz), o = (a * V + b) * 3;
    // eingebrannte Verdunkelung: unter Kronen und Felsen, in Mulden (Krümmung der Höhe)
    let occ = 0; for (let q = 0; q < quellen.length; q += 4) { const d = Math.hypot(wx - quellen[q], wz - quellen[q + 1]), r = quellen[q + 2]; if (d < r) { const t = 1 - d / r; occ += quellen[q + 3] * t * t; } }
    const mulde = Math.max(0, (bodenHoehe(wx - 1, wz) + bodenHoehe(wx + 1, wz) + bodenHoehe(wx, wz - 1) + bodenHoehe(wx, wz + 1)) / 4 - bodenHoehe(wx, wz));
    const streu = Math.min(0.7, occ * 1.1), schatten = (1 - Math.min(0.34, occ)) * (1 - Math.min(0.2, mulde * 0.7)), col = farbeAn(wx, wz, h, nm[1], S, sd, gw, occ).map((q, k) => (q + ([0.2, 0.12, 0.055][k] - q) * streu * 0.55) * 1.4 * schatten * (k === 2 ? 1.0 + (1 - schatten) * 0.25 : k === 0 ? 1 - (1 - schatten) * 0.1 : 1));
    uvk[(a * V + b) * 2] = wx / 6; uvk[(a * V + b) * 2 + 1] = wz / 6; p[o] = lx; p[o + 1] = h; p[o + 2] = lz; nn[o] = nm[0]; nn[o + 1] = nm[1]; nn[o + 2] = nm[2]; c[o] = col[0]; c[o + 1] = col[1]; c[o + 2] = col[2];
    { const q = (a * V + b) * 4; b1[q] = gw[0]; b1[q + 1] = gw[1]; b1[q + 2] = gw[2]; b1[q + 3] = schatten * (1 - streu * 0.35) * (0.86 + 0.28 * fbm(wx, wz, 0.21, sd + 63)) * (S(Math.floor(wx), Math.floor(wz))?.a === 'w' ? 0.5 : 1); // Grund unter Wasser dunkler
      b2[q] = gw[3]; b2[q + 1] = gw[4]; b2[q + 2] = gw[5]; b2[q + 3] = gw[6]; b3.set(gw.slice(7, 11), q); b4[q] = gw[11]; b4[q + 1] = gw[12]; b4[q + 2] = gw[13]; b5[q] = gw[14]; b5[q + 1] = gw[15]; b5[q + 2] = gw[16];
      const sp = S(Math.floor(wx), Math.floor(wz)); if (sp && sp.a !== 'w') { wegAn(wx, wz, wa); wg[q] = wa[0]; wg[q + 1] = wa[1]; wg[q + 2] = wa[2]; wg[q + 3] = wa[3]; } } // .w: Licht (Verdeckung, Flecken)
  }
  const idx: number[] = [], skp: number[] = [], skn: number[] = [], skc: number[] = [], ski: number[] = [];
  const hat = (x: number, z: number) => !!S(x, z);
  for (let a = 0; a < M; a++) for (let b = 0; b < M; b++) {
    const gx = ox + Math.floor(a / R), gz = oz + Math.floor(b / R); if (!hat(gx, gz)) continue;
    const v00 = a * V + b, v10 = (a + 1) * V + b, v01 = a * V + b + 1, v11 = (a + 1) * V + b + 1;
    // Diagonale entlang des kleineren Höhenunterschieds: weniger Knicke an Kämmen
    if (Math.abs(p[v00 * 3 + 1] - p[v11 * 3 + 1]) <= Math.abs(p[v10 * 3 + 1] - p[v01 * 3 + 1])) idx.push(v00, v01, v11, v00, v11, v10); else idx.push(v00, v01, v10, v10, v01, v11);
    // Inselrand: Wand nach unten, damit man nicht unter die Welt sieht
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const au = (dx === 1 && (a + 1) % R === 0) || (dx === -1 && a % R === 0) || (dz === 1 && (b + 1) % R === 0) || (dz === -1 && b % R === 0);
      if (!au || hat(gx + dx, gz + dz)) continue;
      const e0 = dx === 1 ? v10 : dx === -1 ? v00 : dz === 1 ? v01 : v00, e1 = dx === 1 ? v11 : dx === -1 ? v01 : dz === 1 ? v11 : v10;
      randWand(p, e0, e1, dx, dz, skp, skn, skc, ski);
    }
  }
  const vo = V * V, pp = new Float32Array(p.length + skp.length), n2 = new Float32Array(nn.length + skn.length), cc = new Float32Array(c.length + skc.length), ii = new Uint32Array(idx.length + ski.length);
  pp.set(p); pp.set(skp, p.length); n2.set(nn); n2.set(skn, nn.length); cc.set(c); cc.set(skc, c.length); ii.set(idx); for (let k = 0; k < ski.length; k++) ii[idx.length + k] = ski[k] + vo;
  const uu = new Float32Array(uvk.length + (skp.length / 3) * 2); uu.set(uvk);
  const L4 = pp.length / 3 * 4, g1 = new Float32Array(L4), g2 = new Float32Array(L4), g3 = new Float32Array(L4), g4 = new Float32Array(L4), g5 = new Float32Array(L4), g6 = new Float32Array(L4); g1.set(b1); g2.set(b2); g3.set(wg); g4.set(b3); g5.set(b4); g6.set(b5);
  return { p: pp, n: n2, c: cc, i: ii, uv: uu, b1: g1, b2: g2, b3: g4, b4: g5, b5: g6, weg: g3 };
}

/** Wasser- und Lavaflächen einer Kachel: jede Spalte mit Becken und ihre Nachbarn, damit der Spiegel am Ufer unter dem Boden verschwindet (natürliche Uferlinie) */
export function beckenZellen(cx: number, cz: number, S: (x: number, z: number) => Spalte | null): { wasser: number[]; lava: number[] } {
  const wasser: number[] = [], lava: number[] = [], ox = cx * CH, oz = cz * CH;
  for (let x = ox; x < ox + CH; x++) for (let z = oz; z < oz + CH; z++) {
    let w = false, l = false;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const s = S(x + dx, z + dz); if (!s) continue; if (s.a === 'w') w = true; else if (s.a === 'l') l = true; }
    if (w) wasser.push(x, WASSER_Y, z); if (l) lava.push(x, LAVA_Y, z);
  }
  return { wasser, lava };
}

// ---------- Übersicht der ganzen Welt ----------
/** Übersichtsnetz: Eckpunkte alle Z Blöcke, Höhe aus dem glatten Gelände, Farbe aus den Zellfarben mit Flecken */
export function uebersichtNetz(N: number, Z: number, farbe: Uint8Array, hoch: Float32Array, art: Uint8Array): BodenNetz {
  const V = N + 1, sd = seed(), p = new Float32Array(V * V * 3), nn = new Float32Array(V * V * 3), c = new Float32Array(V * V * 3), H = new Float32Array(V * V), uvk = new Float32Array(V * V * 2);
  const b1 = new Float32Array(V * V * 4), b2 = new Float32Array(V * V * 4), b3 = new Float32Array(V * V * 4), b4 = new Float32Array(V * V * 4), b5 = new Float32Array(V * V * 4), gw = new Array<number>(GZAHL).fill(0);
  const zelle = (i: number, j: number) => (i < 0 || j < 0 || i >= N || j >= N ? -1 : hoch[i * N + j] > -900 ? j * N + i : -1);
  const zf = new Float32Array(N * N * 3); for (let q = 0; q < N * N; q++) for (let k = 0; k < 3; k++) zf[q * 3 + k] = srgbLin(farbe[q * 3 + k] / 255);
  for (let i = 0; i < V; i++) for (let j = 0; j < V; j++) {
    const wx = -WR + i * Z, wz = -WR + j * Z; let h = eckeHoehe(wx, wz), w = 0, l = 0, k = 0;
    for (const [a, b] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) { const q = zelle(a, b); if (q < 0) continue; k++; if (art[b * N + a] === 1) w++; else if (art[b * N + a] === 2) l++; }
    if (k && w === k) h = WASSER_Y; else if (k && l === k) h = LAVA_Y;
    H[i * V + j] = h;
  }
  for (let i = 0; i < V; i++) for (let j = 0; j < V; j++) {
    const o = (i * V + j) * 3, wx = -WR + i * Z, wz = -WR + j * Z;
    const h = (a: number, b: number) => H[Math.min(V - 1, Math.max(0, a)) * V + Math.min(V - 1, Math.max(0, b))];
    const dx = h(i - 1, j) - h(i + 1, j), dz = h(i, j - 1) - h(i, j + 1), len = Math.hypot(dx, 2 * Z, dz);
    uvk[(i * V + j) * 2] = wx / 6; uvk[(i * V + j) * 2 + 1] = wz / 6; p[o] = wx; p[o + 1] = H[i * V + j]; p[o + 2] = wz; nn[o] = dx / len; nn[o + 1] = 2 * Z / len; nn[o + 2] = dz / len;
    let r = 0, g = 0, b = 0, k = 0;
    for (const [a, bb] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) { const q = zelle(a, bb); if (q < 0) continue; r += zf[q * 3]; g += zf[q * 3 + 1]; b += zf[q * 3 + 2]; k++; }
    if (!k) { c[o] = RAND[0]; c[o + 1] = RAND[1]; c[o + 2] = RAND[2]; continue; }
    { let wn = false; for (const [a, bb] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) if (a >= 0 && bb >= 0 && a < N && bb < N && art[bb * N + a] === 1) wn = true; uebersichtGewichte(gw, wx, wz, nn[o + 1], wn, sd); const q = (i * V + j) * 4; b1[q] = gw[0]; b1[q + 1] = gw[1]; b1[q + 2] = gw[2]; b1[q + 3] = (0.86 + 0.28 * fbm(wx, wz, 0.21, sd + 63)) * (spalte(Math.floor(wx), Math.floor(wz))?.a === 'w' ? 0.5 : 1); b2[q] = gw[3]; b2[q + 1] = gw[4]; b2[q + 2] = gw[5]; b2[q + 3] = gw[6]; b3.set(gw.slice(7, 11), q); b4[q] = gw[11]; b4[q + 1] = gw[12]; b4[q + 2] = gw[13]; b5[q] = gw[14]; b5[q + 1] = gw[15]; b5[q + 2] = gw[16]; }
    const m = 0.85 + 0.3 * fbm(wx, wz, 0.12, sd + 51), steil = glatt(0.25, 0.5, 1 - nn[o + 1]) * 0.5;
    r = (r / k) * m; g = (g / k) * m; b = (b / k) * m;
    c[o] = (r + (FELS[0] - r) * steil) * 1.7; c[o + 1] = (g + (FELS[1] - g) * steil) * 1.7; c[o + 2] = (b + (FELS[2] - b) * steil) * 1.7;
  }
  const idx: number[] = [], skp: number[] = [], skn: number[] = [], skc: number[] = [], ski: number[] = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (zelle(i, j) < 0) continue;
    const v00 = i * V + j, v10 = (i + 1) * V + j, v01 = i * V + j + 1, v11 = (i + 1) * V + j + 1;
    if (Math.abs(H[v00] - H[v11]) <= Math.abs(H[v10] - H[v01])) idx.push(v00, v01, v11, v00, v11, v10); else idx.push(v00, v01, v10, v10, v01, v11);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (zelle(i + dx, j + dz) >= 0) continue;
      const e0 = dx === 1 ? v10 : dx === -1 ? v00 : dz === 1 ? v01 : v00, e1 = dx === 1 ? v11 : dx === -1 ? v01 : dz === 1 ? v11 : v10;
      randWand(p, e0, e1, dx, dz, skp, skn, skc, ski);
    }
  }
  const vo = V * V, pp = new Float32Array(p.length + skp.length), n2 = new Float32Array(nn.length + skn.length), cc = new Float32Array(c.length + skc.length), ii = new Uint32Array(idx.length + ski.length);
  pp.set(p); pp.set(skp, p.length); n2.set(nn); n2.set(skn, nn.length); cc.set(c); cc.set(skc, c.length); ii.set(idx); for (let k = 0; k < ski.length; k++) ii[idx.length + k] = ski[k] + vo;
  const uu = new Float32Array(uvk.length + (skp.length / 3) * 2); uu.set(uvk);
  const L4 = pp.length / 3 * 4, g1 = new Float32Array(L4), g2 = new Float32Array(L4), g3 = new Float32Array(L4), g4 = new Float32Array(L4), g5 = new Float32Array(L4); g1.set(b1); g2.set(b2); g3.set(b3); g4.set(b4); g5.set(b5);
  return { p: pp, n: n2, c: cc, i: ii, uv: uu, b1: g1, b2: g2, b3: g3, b4: g4, b5: g5, weg: new Float32Array(L4) };
}

/** Verdunkelnde Dinge um eine Kachel (Bäume, Büsche, Felsen, auch aus dem Rand ringsum): je 4 Werte x, z, Radius, Stärke */
export function okkluder(cx: number, cz: number, S: (x: number, z: number) => Spalte | null, deko: (x: number, z: number, s: Spalte | null) => { art: string; typ?: string } | null, h3: (x: number, y: number, z: number) => number): number[] {
  const ox = cx * CH, oz = cz * CH, aus: number[] = [];
  for (let x = ox - 5; x < ox + CH + 5; x++) for (let z = oz - 5; z < oz + CH + 5; z++) {
    if (h3(x, 9, z) > 0.07 && h3(x, 11, z) > 0.05) continue;
    const s = S(x, z); if (!s) continue; const d = deko(x, z, s); if (!d || d.art === 'gras') continue;
    if (d.art === 'fels') aus.push(x + 0.5, z + 0.5, 2.1, 0.45); else if (d.typ === 'tanne') aus.push(x + 0.5, z + 0.5, 3.4, 0.7); else if (d.typ === 'busch') aus.push(x + 0.5, z + 0.5, 1.9, 0.4); else if (d.typ === 'tot') aus.push(x + 0.5, z + 0.5, 1.5, 0.2); else aus.push(x + 0.5, z + 0.5, 4.3, 0.62);
  }
  return aus;
}
