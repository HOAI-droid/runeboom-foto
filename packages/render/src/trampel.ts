import { GEBAEUDE, type Geb } from '@runeboom/core';

/**
 * Trampelpfade: Jedes Gebäude bekommt einen Weg zum nächsten älteren Gebäude (die Burg ist die Wurzel), leicht geschwungen.
 * Rein abgeleitet aus den Gebäuden (kein Spielstand nötig), Stärke wächst mit den Nächten. Liefert Teilstücke [x0, z0, x1, z1, Stärke, …];
 * der Boden (gelaende.ts) färbt sie als festgetretene Erde, das Gras (chunk.ts) liest die Bodenfarbe und wächst dort nicht.
 */
const AUS = new Set<string>(['mauer', 'tor', 'dornenfeld', 'oelgraben', 'sprengfalle', 'schlackengrund']);
const rz = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
export function trampelNetz(gebs: Geb[], nacht: number): number[] {
  const knoten = gebs.filter((g) => !AUS.has(g.typ) && !GEBAEUDE[g.typ].falle).sort((a, b) => (a.typ === 'haupt' ? -1 : 0) - (b.typ === 'haupt' ? -1 : 0) || a.id - b.id);
  const aus: number[] = [], st = 0.6 + 0.4 * Math.min(1, nacht / 10);
  for (let i = 1; i < knoten.length; i++) {
    const g = knoten[i], cx = g.x + g.w / 2, cz = g.z + g.d / 2; let b = 0, bd = 1e9;
    for (let j = 0; j < i; j++) { const q = knoten[j], d = Math.hypot(q.x + q.w / 2 - cx, q.z + q.d / 2 - cz); if (d < bd) { bd = d; b = j; } }
    if (bd > 70 || bd < 1) continue;
    const t = knoten[b], tx = t.x + t.w / 2, tz = t.z + t.d / 2, dx = tx - cx, dz = tz - cz, l = Math.hypot(dx, dz), px = -dz / l, pz = dx / l, k = Math.max(2, Math.ceil(l / 4)), amp = Math.min(2.2, l * 0.12) * (rz(g.id, 1) - 0.5) * 2;
    let ax = cx, az = cz;
    for (let s = 1; s <= k; s++) { const u = s / k, o = Math.sin(Math.PI * u) * amp, bx = cx + dx * u + px * o, bz = cz + dz * u + pz * o; aus.push(ax, az, bx, bz, st); ax = bx; az = bz; }
  }
  return aus;
}

/** Grundrisse der Gebäude (außer Mauern und Fallen) als [x, z, w, d, id, …]: der Boden (gelaende.ts) wird dort erdig, Gras und Bäume weichen zurück */
export function bautenListe(gebs: Geb[]): number[] {
  const aus: number[] = [];
  for (const g of gebs) if (!AUS.has(g.typ) && !GEBAEUDE[g.typ].falle) aus.push(g.x, g.z, g.w, g.d, g.id);
  return aus;
}
