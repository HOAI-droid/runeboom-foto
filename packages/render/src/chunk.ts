import { CH, WR, PAL, spalte, deko, orte, rng, h3, seed, bodenHoehe, fbm, frei, amPfad, pfadRand, type Spalte } from '@runeboom/core';
import { Grid, meshVoxels, srgbLin, type MeshDaten, type Voxel } from './voxel.ts';
import { baum, fels, kristalle, riss, stumpf, setzling } from './modelle.ts';
import { GLATT } from './schalter.ts';
import { bodenNetz, beckenZellen, uebersichtNetz, okkluder, bodenNormale, farbeAn, setzeTrampel, setzeBauten, setzeStrassen, strassenRand, bauAbstand, type BodenNetz } from './gelaende.ts';

const NAT_ART: Record<string, number> = { laub: 0, tanne: 1, herbst: 2, leucht: 3, busch: 4, tot: 5 };

export interface ChunkDaten { grob: (MeshDaten | null)[]; fein: (MeshDaten | null)[]; wasser: Float32Array; lava: Float32Array; natur: Float32Array; boden: BodenNetz | null }

/** Eine Kachel (32 × 32 Blöcke) bauen: Boden, Becken, Pflanzen, Kristallfelder, Risse. Läuft im Hintergrund-Rechner. */
/**
 * Detailstufen: 3 = alles in halben Voxeln (nah); 2 = Bäume, Felsen, Kristalle in ganzen Voxeln, ohne Gras und Blumen (mittel);
 * 1 = nur Boden, Kristallfelder und Risse, dort stehen die groben Bäume (fern)
 */
export function bauChunk(cx: number, cz: number, aenderungen: [number, number, string][] = [], stufe = 3, pfade: number[] = [], bauten: number[] = [], strassen: number[] = [], teile: 'alles' | 'boden' | 'natur' = 'alles'): ChunkDaten {
  setzeTrampel(pfade); setzeBauten(bauten); setzeStrassen(strassen);
  try { return bauChunkIntern(cx, cz, aenderungen, stufe, teile); } finally { setzeTrampel([]); setzeBauten([]); setzeStrassen([]); }
}
/** teile: 'boden' = Boden, Becken, Kristallfelder/Risse ohne Bewuchs (Kacheln); 'natur' = nur die Instanzliste (Welt-Bewuchs, bewuchs.ts) */
function bauChunkIntern(cx: number, cz: number, aenderungen: [number, number, string][] = [], stufe = 3, teile: 'alles' | 'boden' | 'natur' = 'alles'): ChunkDaten {
  const nat = teile !== 'boden', bod = teile !== 'natur';
  const aend = new Map<number, string>(); for (const [x, z, a] of aenderungen) aend.set(x * 4096 + z, a);
  const ox = cx * CH, oz = cz * CH;
  const g = new Grid(), F = new Grid(); g.o = [-ox, 0, -oz, 0]; F.o = [-2 * ox, 0, -2 * oz, 0];
  const cache = new Map<number, Spalte | null>();
  const S = (x: number, z: number) => { const k = x * 4096 + z; let v = cache.get(k); if (v === undefined) { v = spalte(x, z); cache.set(k, v); } return v; };
  const wasser: number[] = [], lava: number[] = [], natur: number[] = [];
  for (let x = ox - 1; x <= ox + CH; x++) for (let z = oz - 1; z <= oz + CH; z++) {
    if (GLATT.an) break; // glatter Boden: siehe gelaende.ts
    const s = S(x, z); if (!s) continue;
    const asch = s.a === 'asche' || s.a === 'l', innen = x >= ox && x < ox + CH && z >= oz && z < oz + CH;
    // Seitenwände bis zum tiefsten Nachbarn, damit an Stufen (auch geebneten) keine Lücken bleiben
    let tiefst = s.h; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = S(x + dx, z + dz); if (n && n.h < tiefst) tiefst = n.h; }
    const unten = Math.min(innen ? s.h - s.dep : s.h - 3, tiefst);
    for (let y = unten; y <= s.h; y++) {
      const col = y === s.h ? s.col : y >= s.h - 2 ? (asch ? PAL.ascheE : PAL.erde) : y > s.h - 7 ? (asch ? PAL.basalt : (y % 3 ? PAL.stein : PAL.stein2)) : PAL.tief;
      g.set(x, y, z, col, 0, 0.09);
    }
    if (innen && s.a === 'w') wasser.push(x, s.h + 1.72, z);
    if (innen && s.a === 'l') lava.push(x, s.h + 1.62, z);
  }
  let boden: BodenNetz | null = null;
  if (GLATT.an && bod) { boden = bodenNetz(cx, cz, stufe >= 3, S, okkluder(cx, cz, S, deko as never, h3)); const b = beckenZellen(cx, cz, S); wasser.push(...b.wasser); lava.push(...b.lava); }
  const fein = (x: number, z: number): [number, number, number] => { const s = S(x, z); return [2 * x + 1, 2 * ((s ? s.h : 6) + 1), 2 * z + 1]; };
  const r = rng((cx * 7919 + cz * 104729 + seed()) >>> 0);
  if (nat && stufe >= 2) for (let x = ox; x < ox + CH; x++) for (let z = oz; z < oz + CH; z++) {
    const s = S(x, z); if (!s) continue;
    const dk = deko(x, z, s); if (!dk) continue;
    if (GLATT.an && strassenRand(x + 0.5, z + 0.5) < 0.5) continue; // auf der Straße wächst nichts (nur Darstellung)
    const [X, Y, Z] = fein(x, z);
    const zu = aend.get(x * 4096 + z);
    if (zu === 'weg' && dk.art !== 'gras') continue;
    if (dk.art === 'baum' && zu) {
      if (GLATT.an) { // glatter Stumpf bzw. junger Baum statt Voxelklötzen
        const lx = x - ox + 0.2 + r() * 0.6, lz = z - oz + 0.2 + r() * 0.6, ly = bodenHoehe(ox + lx, oz + lz);
        natur.push(zu === 'stumpf' ? 13 : 14, lx, ly - 0.05, lz, r() * 6.283, 0.85 + r() * 0.35, Math.floor(r() * 3), 0);
      } else if (zu === 'stumpf') stumpf(F, X, Y, Z, dk.typ); else setzling(F, X, Y, Z, r, dk.typ);
      continue;
    }
    if (GLATT.an && (dk.art !== 'gras' || stufe >= 3)) { // glatte Natur: nur Zahlen für die Darstellung (siehe natur.ts)
      // Stelle in der Kachel mit leichtem Versatz (nicht auf dem Blockraster), Höhe aus dem glatten Boden
      const lx = x - ox + 0.2 + r() * 0.6, lz = z - oz + 0.2 + r() * 0.6, ly = bodenHoehe(x + (lx - (x - ox)), z + (lz - (z - oz))), dreh = r() * 6.283, v = Math.floor(r() * 6), asche = s.a === 'asche' ? 1 : 0;
      const hoeheAn = (qx: number, qz: number) => bodenHoehe(ox + qx, oz + qz);
      if (dk.art === 'baum') { const sied = (0.62 + 0.38 * Math.min(1, Math.max(0, (bauAbstand(x + 0.5, z + 0.5) - 3) / 11))) * (0.75 + 0.25 * Math.min(1, Math.max(0, (s.db - 8) / 32))); natur.push(NAT_ART[dk.typ] ?? 0, lx, ly - 0.1, lz, dreh, (0.8 + r() * 0.55) * sied, v, 0); } // Waldrand: Bäume werden zur Siedlung und zu Gebäuden hin kleiner, so bleibt der Bauplatz übersichtlich
      else if (dk.art === 'fels') { natur.push(6, lx, ly, lz, dreh, 0.8 + r() * 0.8, v, asche); for (let q = 0; q < 3; q++) { const fx = lx + (r() - 0.5) * 2.6, fz = lz + (r() - 0.5) * 2.6; natur.push(9, fx, hoeheAn(fx, fz) - 0.05, fz, r() * 6.283, 0.8 + r() * 0.6, q, 0); } }
      else if (r() < 0.75) { r(); if (r() > 0.4) r(); } // Gras: kommt als Schalen-Gras aus dem Bodenshader (weltansicht.ts); Zufallsfolge bleibt gleich
      else natur.push(8, lx, ly, lz, dreh, 0.9 + r() * 0.3, v, 0);
      continue;
    }
    if (dk.art === 'baum') baum(F, X, Y, Z, r, dk.typ);
    else if (dk.art === 'fels') fels(F, X, Y, Z, 1.6 + r() * 1.6, r, s.a === 'asche' ? '#3a383c' : '#8c867f');
    else {
      const fx = X + Math.floor(r() * 2) - 1, fz = Z + Math.floor(r() * 2) - 1;
      // Zufallszahlen immer gleich ziehen, damit die Bäume in jeder Stufe gleich aussehen; Gras nur nah
      if (r() < 0.75) { if (stufe >= 3) F.set(fx, Y, fz, '#7fb04e'); if (r() > 0.5 && stufe >= 3) F.set(fx, Y + 1, fz, '#8fbd58'); }
      else { const farbe = ['#e8d06a', '#d86aa8', '#8fd0ff', '#f2f0ea'][Math.floor(r() * 4)]; if (stufe >= 3) F.set(fx, Y, fz, farbe); }
    }
  }
  /** Grünanteil der berechneten Bodenfarbe (0 = Erde, Weg, Kies, Fels; 1 = sattes Gras): Gras wächst nur dort, wo der Boden grün dargestellt wird */
  const gruenAn = (x: number, z: number): number => {
    const wx = x + 0.5, wz = z + 0.5, c = farbeAn(wx, wz, bodenHoehe(wx, wz), bodenNormale(wx, wz)[1], S, seed()), sum = c[0] + c[1] + c[2] + 1e-6, q = (c[1] - (c[0] + c[2]) * 0.5) / sum;
    return Math.min(1, Math.max(0, (q - 0.015) / 0.17));
  };
  // Grasdichte stetig statt je Block: Werte an den Gitterpunkten (Blockecken) berechnen und zwischen ihnen mischen; jedes Büschel wird zufällig im Block gesetzt
  // und nach der gemischten Dichte angenommen. So gibt es keine Stufen an den Blockgrenzen (kein „Raster“), und Dichte und Höhe folgen der Bodenfarbe.
  const GN = CH + 1, gE = new Float32Array(GN * GN).fill(-1), gH = new Float32Array(GN * GN), gD = new Float32Array(GN * GN);
  const eckeGras = (i: number, j: number): void => {
    const k = i * GN + j; if (gE[k] >= 0) return; const wx = ox + i, wz = oz + j, sp = S(wx, wz);
    if (!sp || sp.a !== 'gras') { gE[k] = 0; gH[k] = 0.6; gD[k] = 0; return; }
    const c = farbeAn(wx, wz, bodenHoehe(wx, wz), bodenNormale(wx, wz)[1], S, seed()), sum = c[0] + c[1] + c[2] + 1e-6, gruen = Math.min(1, Math.max(0, ((c[1] - (c[0] + c[2]) * 0.5) / sum - 0.015) / 0.17));
    const pr = pfadRand(wx, wz); let wd = 9; for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) { const q = S(wx + dx, wz + dz); if (q && q.a === 'w') wd = Math.min(wd, Math.hypot(dx, dz)); }
    const ra = Math.min(1, Math.max(0, (pr + 0.3) / 0.9)) * Math.min(1, Math.max(0, (wd - 0.9 - 0.9 * fbm(wx, wz, 0.3, seed() + 97)) / 1.6));
    const fl = fbm(wx, wz, 0.075, seed() + 101) * 0.75 + fbm(wx, wz, 0.22, seed() + 102) * 0.25, tp = Math.min(1, Math.max(0, (fl - 0.42) / 0.16)), wa = fbm(wx, wz, 0.045, seed() + 20) > 0.52;
    const dorf = Math.min(1, Math.max(0, (sp.db - 9) / 28)), D = gruen < 0.08 ? 0 : Math.pow(ra, 0.6) * Math.pow(gruen, 0.7);
    gD[k] = D; gE[k] = D * (tp * (wa ? 10 : 16) + (wa ? 3 : 6)) * (0.12 + 0.88 * dorf * dorf * (3 - 2 * dorf)); gH[k] = (0.55 + 0.45 * Math.min(1, D * 1.5)) * (wa ? 0.75 : 0.85) * (0.7 + 0.3 * dorf);
  };
  const mische = (g: Float32Array, px: number, pz: number): number => { const i = Math.min(CH - 1, Math.floor(px)), j = Math.min(CH - 1, Math.floor(pz)), fx = px - i, fz = pz - j; for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) eckeGras(a, b); return (g[i * GN + j] * (1 - fx) + g[(i + 1) * GN + j] * fx) * (1 - fz) + (g[i * GN + j + 1] * (1 - fx) + g[(i + 1) * GN + j + 1] * fx) * fz; };
  /** Grasdichte in der Blockmitte (die Halme selbst zeichnet das Schalen-Gras) */
  const grasBlock = (x: number, z: number): number => {
    return mische(gD, x - ox + 0.5, z - oz + 0.5);
  };
  if (nat && GLATT.an && stufe >= 3) for (let x = ox; x < ox + CH; x++) for (let z = oz; z < oz + CH; z++) { // reiner Unterwuchs: Farne, Blütenbüsche, dichteres Gras (nur Darstellung, ohne Einfluss auf die Rechnung)
    const s = S(x, z); if (!s || s.a !== 'gras') continue;
    if (strassenRand(x + 0.5, z + 0.5) < 0.2) continue;
    if (!frei(x, z, s)) {
      if (s.db < 24) { // Bauzone um die Feste: Gras nur in Flecken (kein Teppich auf dem Pfad), dünner als im Freien, damit Bauplätze erkennbar bleiben
        grasBlock(x, z);
        continue;
      }
      if (!amPfad(x, z, 5)) continue; // außerhalb der Bauzone nur der Wegrand bekommt Bewuchs, die übrigen gesperrten Stellen (Risse, Kristalle) nicht
    }
    const prA = pfadRand(x + 0.5, z + 0.5);
    const dk = deko(x, z, s); if (dk && dk.art !== 'gras') continue;
    const wald = fbm(x, z, 0.045, seed() + 20), jx = h3(x, 34, z), jz = h3(x, 35, z), lx = x - ox + 0.15 + jx * 0.7, lz = z - oz + 0.15 + jz * 0.7, y = bodenHoehe(x + 0.15 + jx * 0.7, z + 0.15 + jz * 0.7), h = h3(x, 31, z);
    if (prA > 0.8 && h < (wald > 0.52 ? 0.14 : 0.03)) natur.push(9, lx, y - 0.05, lz, h3(x, 36, z) * 6.283, 0.8 + h3(x, 37, z) * 0.7, Math.floor(h3(x, 38, z) * 2), 0);
    else if (prA > 0.8 && h3(x, 32, z) < 0.012) natur.push(10, lx, y - 0.05, lz, h3(x, 36, z) * 6.283, 0.8 + h3(x, 37, z) * 0.5, Math.floor(h3(x, 38, z) * 4), 0);
    else if (prA > 0.8 && h3(x, 48, z) < 0.012) { const g = 0.7 + h3(x, 49, z) * 1.0; natur.push(6, lx, y, lz, h3(x, 36, z) * 6.283, g, Math.floor(h3(x, 38, z) * 6), 0); for (let q = 0; q < 3; q++) { const fx = lx + (h3(x, 50 + q, z) - 0.5) * 2.4 * g, fz = lz + (h3(x, 53 + q, z) - 0.5) * 2.4 * g; natur.push(9, fx, bodenHoehe(ox + fx, oz + fz) - 0.05, fz, h3(x, 56 + q, z) * 6.283, 0.9 + h3(x, 59 + q, z) * 0.6, q, 0); } }
    // Gras: Dichte nach Abstand zu Weg und Wasser, im Wald kürzer; mehrere Büschel je Block mit Versatz
    const pr = pfadRand(x + 0.5, z + 0.5);
    let wd = 9; for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) { const q = S(x + dx, z + dz); if (q && q.a === 'w') wd = Math.min(wd, Math.hypot(dx, dz)); }
    const dc = grasBlock(x, z); // Gras: stetige Dichte nach Bodenfarbe, Weg und Wasser (siehe oben)
    // Wegrand: trockene Büschel und Kiesel
    if (pr > -0.2 && pr < 1.4) {
      if (h3(x, 92, z) < 0.05) natur.push(6, lx, y - 0.02, lz, h3(x, 36, z) * 6.283, 0.1 + h3(x, 93, z) * 0.2, Math.floor(h3(x, 94, z) * 6), 0);
    }
    // Wasserkante: Steine im Gras
    if (wd < 2.2 && wd > 0.9 && h3(x, 95, z) < 0.05) natur.push(6, lx, y - 0.04, lz, h3(x, 36, z) * 6.283, 0.2 + h3(x, 96, z) * 0.4, Math.floor(h3(x, 97, z) * 6), 0);
  }
  if (nat && GLATT.an && stufe >= 3) for (let x = ox; x < ox + CH; x++) for (let z = oz; z < oz + CH; z++) { // Berge: Felsbrocken in Gruppen, damit Fels- und Gebirgsflächen (Bergwerke) gut zu erkennen sind
    if (strassenRand(x + 0.5, z + 0.5) < 0.6) continue; // Straße bleibt frei
    const s = S(x, z); if (!s || (s.a !== 'fels' && s.a !== 'schnee')) continue;
    const hoch = Math.min(1, Math.max(0, (s.h - 10) / 10)), grosse = s.a === 'fels' ? 0.22 : 0.07;
    if (h3(x, 201, z) < grosse) {
      const lx = x - ox + 0.15 + h3(x, 202, z) * 0.7, lz = z - oz + 0.15 + h3(x, 203, z) * 0.7, y = bodenHoehe(ox + lx, oz + lz), g = 1.1 + h3(x, 204, z) * 1.7 + hoch * 0.9, v = Math.floor(h3(x, 205, z) * 6);
      natur.push(6, lx, y - 0.2, lz, h3(x, 206, z) * 6.283, g, v, 2);
      for (let q = 0; q < 3; q++) if (h3(x, 210 + q, z) < 0.65) { const fx = lx + (h3(x, 214 + q, z) - 0.5) * 3.2 * g, fz = lz + (h3(x, 218 + q, z) - 0.5) * 3.2 * g; if (fx > 0 && fx < CH && fz > 0 && fz < CH) natur.push(6, fx, bodenHoehe(ox + fx, oz + fz) - 0.1, fz, h3(x, 222 + q, z) * 6.283, 0.4 + h3(x, 226 + q, z) * 0.7, Math.floor(h3(x, 230 + q, z) * 6), 2); }
    }
    if (s.a !== 'fels') continue;
    // Felsflächen beleben (nur Darstellung): Geröll in Flecken, Farne und Büsche in Mulden, vereinzelt Krüppelkiefern; nicht an Gebäuden
    const fl = fbm(x, z, 0.12, seed() + 240), jx = h3(x, 241, z), jz = h3(x, 242, z), lx = x - ox + 0.1 + jx * 0.8, lz = z - oz + 0.1 + jz * 0.8, y = bodenHoehe(ox + lx, oz + lz);
    for (let q = 0; q < 2; q++) if (h3(x, 243 + q, z) < 0.03 + 0.14 * fl) { const kx = lx + (h3(x, 246 + q, z) - 0.5) * 1.1, kz = lz + (h3(x, 249 + q, z) - 0.5) * 1.1; if (kx > 0 && kx < CH && kz > 0 && kz < CH) natur.push(6, kx, bodenHoehe(ox + kx, oz + kz) - 0.05, kz, h3(x, 252 + q, z) * 6.283, 0.1 + h3(x, 255 + q, z) * 0.32, Math.floor(h3(x, 258 + q, z) * 6), 2); }
    if (bauAbstand(x + 0.5, z + 0.5) < 2.5) continue;
    const gruen = 1 - fl, wahl = h3(x, 261, z);
    if (wahl < 0.05 * gruen) natur.push(9, lx, y - 0.05, lz, jx * 6.283, 0.7 + jz * 0.6, Math.floor(h3(x, 262, z) * 6), 0); // Farn
    else if (wahl < 0.075 * gruen) natur.push(NAT_ART.busch, lx, y - 0.1, lz, jz * 6.283, 0.5 + h3(x, 263, z) * 0.35, Math.floor(h3(x, 264, z) * 6), 0); // Busch
    else if (wahl < 0.085 * gruen && hoch < 0.8) natur.push(NAT_ART.tanne, lx, y - 0.15, lz, jx * 6.283, 0.38 + h3(x, 265, z) * 0.3, Math.floor(h3(x, 266, z) * 6), 0); // Krüppelkiefer
    else if (wahl < 0.1 * gruen) natur.push(8, lx, y, lz, jz * 6.283, 0.8 + h3(x, 267, z) * 0.3, Math.floor(h3(x, 268, z) * 6), 0); // Blume (Felsnelke)
  }
  if (nat && GLATT.an && stufe >= 3) for (let x = ox; x < ox + CH; x++) for (let z = oz; z < oz + CH; z++) { // Ufer: Schilf und Kiesel an Land und im flachen Wasser, nur Darstellung
    if (strassenRand(x + 0.5, z + 0.5) < 0.6) continue; // Straße bleibt frei
    const s = S(x, z); if (!s || (s.a !== 'gras' && s.a !== 'w')) continue;
    let nah = false, breit = false; for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) { const q = S(x + dx, z + dz); if (q && (s.a === 'w' ? q.a !== 'w' : q.a === 'w')) { breit = true; if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) nah = true; } }
    if (!breit) continue;
    const jx = h3(x, 41, z), jz = h3(x, 42, z), lx = x - ox + 0.1 + jx * 0.8, lz = z - oz + 0.1 + jz * 0.8, y = bodenHoehe(x + 0.1 + jx * 0.8, z + 0.1 + jz * 0.8), rv = fbm(x, z, 0.25, seed() + 99);
    if (nah && h3(x, 43, z) < 0.2 + 0.55 * rv) natur.push(11, lx, y - 0.1, lz, jx * 6.283, 0.7 + jz * 0.7, Math.floor(h3(x, 44, z) * 3), 0); // Schilf nur in Gruppen
    for (let q = 0; q < 2; q++) if (h3(x, 45 + q, z) < 0.03 + 0.14 * (1 - rv)) { const kx = lx + (h3(x, 100 + q, z) - 0.5) * 1.2, kz = lz + (h3(x, 104 + q, z) - 0.5) * 1.2; natur.push(6, kx, bodenHoehe(ox + kx, oz + kz) - 0.04, kz, h3(x, 108 + q, z) * 6.283, 0.08 + h3(x, 112 + q, z) * 0.3, Math.floor(h3(x, 116 + q, z) * 6), 0); } // Kies und Steine, mal viel, mal wenig
    if (h3(x, 120, z) < 0.04) natur.push(6, lx, y - 0.1, lz, jz * 6.283, 0.7 + h3(x, 121, z) * 0.7, Math.floor(h3(x, 122, z) * 6), 0); // gelegentlich ein Findling
  }
  if (nat && GLATT.an && stufe >= 3) for (let x = ox; x < ox + CH; x++) for (let z = oz; z < oz + CH; z++) { // Lavarand: Basaltbrocken und Aschesteine
    if (strassenRand(x + 0.5, z + 0.5) < 0.6) continue; // Straße bleibt frei
    const s = S(x, z); if (!s || s.a === 'l' || s.a === 'w') continue;
    let nah = false; for (let dx = -2; dx <= 2 && !nah; dx++) for (let dz = -2; dz <= 2; dz++) { const q = S(x + dx, z + dz); if (q && q.a === 'l') { nah = true; break; } }
    if (!nah) continue;
    const jx = h3(x, 131, z), jz = h3(x, 132, z), lx = x - ox + 0.1 + jx * 0.8, lz = z - oz + 0.1 + jz * 0.8;
    for (let q = 0; q < 1; q++) if (h3(x, 133 + q, z) < 0.15) { const kx = lx + (h3(x, 140 + q, z) - 0.5), kz = lz + (h3(x, 144 + q, z) - 0.5); natur.push(6, kx, bodenHoehe(ox + kx, oz + kz) - 0.05, kz, h3(x, 148 + q, z) * 6.283, 0.2 + h3(x, 152 + q, z) * 0.7, Math.floor(h3(x, 156 + q, z) * 6), 1); }
  }
  for (const o of orte()) {
    if (Math.floor(o.x / CH) !== cx || Math.floor(o.z / CH) !== cz) continue;
    const [X, Y, Z] = fein(o.x, o.z);
    if (o.typ === 'kristall') {
      if (GLATT.an) { if (!nat) continue; // feine Kristalle: Hauptgruppe und kleinere Gruppen ringsum, facettierte Prismen statt Voxel (natur.ts)
        const hx = o.x + 0.5 - ox, hz = o.z + 0.5 - oz; natur.push(12, hx, bodenHoehe(o.x + 0.5, o.z + 0.5) - 0.15, hz, r() * 6.283, 1.0 + r() * 0.3, Math.floor(r() * 6), 0);
        for (let k = 0; k < 5; k++) { const a = r() * 6.283, d = 2.5 + r() * 4.5, kx = hx + Math.cos(a) * d, kz = hz + Math.sin(a) * d; if (kx > 0 && kx < CH && kz > 0 && kz < CH) natur.push(12, kx, bodenHoehe(ox + kx, oz + kz) - 0.1, kz, r() * 6.283, 0.35 + r() * 0.35, Math.floor(r() * 6), 0); }
      } else kristalle(F, X, Y, Z, r, 9);
    }
    if (o.typ === 'riss') riss(F, X, Y, Z);
  }
  if (!bod) return { grob: [], fein: [], wasser: new Float32Array(0), lava: new Float32Array(0), natur: new Float32Array(natur), boden: null };
  const innen: Voxel[] = [];
  for (const v of g.m.values()) if (v.x >= 0 && v.x < CH && v.z >= 0 && v.z < CH) innen.push(v);
  // Boden und Pflanzen je Material in ein Netz: halb so viele Zeichenaufrufe
  const grob = meshVoxels(g, innen);
  if (stufe === 2) { // mittel: je 2 × 2 × 2 halbe Voxel zu einem ganzen (etwa ein Viertel der Dreiecke)
    const G = new Grid();
    for (const v of F.m.values()) {
      const x = Math.floor(v.x / 2), y = Math.floor(v.y / 2), z = Math.floor(v.z / 2), k = G.key(x, y, z), alt = G.m.get(k);
      if (!alt || (v.e !== 0 && alt.e === 0) || (v.y > alt.y * 2 + 1 && v.e === alt.e)) G.m.set(k, { ...v, x, y, z });
    }
    const mittel = meshVoxels(G, G.m.values());
    return { grob: grob.map((a, k) => vereine(a, mittel[k], 1)), fein: [], wasser: new Float32Array(wasser), lava: new Float32Array(lava), natur: new Float32Array(natur), boden };
  }
  const feinM = meshVoxels(F, F.m.values());
  return { grob: grob.map((a, k) => vereine(a, feinM[k], 0.5)), fein: [], wasser: new Float32Array(wasser), lava: new Float32Array(lava), natur: new Float32Array(natur), boden };
}

/** zwei Netze zu einem; das zweite wird dabei um sb verkleinert (halbe Voxel) */
export function vereine(a: MeshDaten | null, b: MeshDaten | null, sb: number): MeshDaten | null {
  if (!b) return a;
  if (!a) { const p = b.p.slice(); for (let k = 0; k < p.length; k++) p[k] *= sb; return { p, n: b.n, c: b.c, i: b.i }; }
  const p = new Float32Array(a.p.length + b.p.length), n = new Int8Array(a.n.length + b.n.length), c = new Float32Array(a.c.length + b.c.length), i = new Uint32Array(a.i.length + b.i.length);
  p.set(a.p); n.set(a.n); c.set(a.c); i.set(a.i);
  const vo = a.p.length / 3;
  for (let k = 0; k < b.p.length; k++) p[a.p.length + k] = b.p[k] * sb;
  n.set(b.n, a.n.length); c.set(b.c, a.c.length);
  for (let k = 0; k < b.i.length; k++) i[a.i.length + k] = b.i[k] + vo;
  return { p, n, c, i };
}

export interface UebersichtDaten { p: Float32Array; n: Float32Array; uv: Float32Array; c: Float32Array; i: Uint32Array; b1?: Float32Array; b2?: Float32Array; b3?: Float32Array; b4?: Float32Array; b5?: Float32Array; weg?: Float32Array; hoch: Float32Array; boden: Float32Array; farbe: Uint8Array; N: number;
  /** grobe Bäume und Felsen der ganzen Welt: je 4 Werte x, Bodenhöhe, z, Art (0 laub, 1 tanne, 2 herbst, 3 leucht, 4 busch, 5 tot, 9 fels) */
  dekoListe: Float32Array }

/** Übersicht der ganzen Welt in Zellen zu 4 × 4 Blöcken (weite Sicht und Übersichtskarte) */
export function uebersicht(): UebersichtDaten {
  const Z = 4, N = (2 * WR) / Z;
  const art = new Uint8Array(N * N), hoch = new Float32Array(N * N).fill(-999), boden = new Float32Array(N * N).fill(-999), farbe = new Uint8Array(N * N * 3);
  const L = orte();
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = -WR + i * Z + 2, z = -WR + j * Z + 2, s = spalte(x, z); if (!s) continue;
    let top = s.h + 1, col = s.col;
    if (s.a === 'w') { top = s.h + 1.72; col = '#3f7fa0'; art[j * N + i] = 1; }
    if (s.a === 'l') { top = s.h + 1.62; col = '#c8501a'; art[j * N + i] = 2; }
    boden[i * N + j] = top;
    for (const o of L) if (o.typ === 'kristall' && Math.abs(x - o.x) < 4 && Math.abs(z - o.z) < 4) { col = '#7fe9ff'; top += 2; }
    hoch[i * N + j] = top;
    const c = parseInt(col.slice(1), 16); farbe.set([(c >> 16) & 255, (c >> 8) & 255, c & 255], (j * N + i) * 3);
  }
  // grobe Bäume und Felsen: jede Kachel der Welt einmal fragen
  const ART: Record<string, number> = { laub: 0, tanne: 1, herbst: 2, leucht: 3, busch: 4, tot: 5 };
  const dl: number[] = [];
  for (let x = -WR; x < WR; x++) for (let z = -WR; z < WR; z++) {
    if (h3(x, 9, z) > 0.07 && h3(x, 11, z) > 0.05) continue; // schneller Vorfilter (siehe deko)
    const s = spalte(x, z); if (!s) continue;
    const d = deko(x, z, s); if (!d || d.art === 'gras') continue;
    dl.push(x, GLATT.an ? bodenHoehe(x + 0.5, z + 0.5) : s.h + 1, z, d.art === 'fels' ? 9 : ART[d.typ]);
  }
  // Felsgruppen der Berge (wie in bauChunk, Stufe 3) als ferne Felsen für die ganze Welt: Art 10 + Größe/10, nur der Hauptbrocken
  if (GLATT.an) for (let x = -WR; x < WR; x++) for (let z = -WR; z < WR; z++) {
    if (h3(x, 201, z) >= 0.22) continue;
    const s = spalte(x, z); if (!s || (s.a !== 'fels' && s.a !== 'schnee')) continue;
    if (h3(x, 201, z) >= (s.a === 'fels' ? 0.22 : 0.07)) continue;
    const hoch = Math.min(1, Math.max(0, (s.h - 10) / 10)), wx = x + 0.15 + h3(x, 202, z) * 0.7, wz = z + 0.15 + h3(x, 203, z) * 0.7, g = 1.1 + h3(x, 204, z) * 1.7 + hoch * 0.9;
    dl.push(wx - 0.5, bodenHoehe(wx, wz) - 0.2, wz - 0.5, 10 + g / 10);
  }
  const netz = uebersichtNetz(N, Z, farbe, hoch, art);
  return { p: netz.p, n: netz.n, c: netz.c, i: netz.i, uv: netz.uv, b1: netz.b1, b2: netz.b2, b3: netz.b3, b4: netz.b4, b5: netz.b5, weg: netz.weg, hoch, boden, farbe, N, dekoListe: new Float32Array(dl) };
}
