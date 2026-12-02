import * as THREE from 'three';
import { FABRIK } from './grafik.ts';

/**
 * Fertige Baummodelle (aus GLB, aufbereitet von tools/baeume_backen.mjs): Holz (zwei Detailstufen, vereinfacht) und Laub als Karten
 * mit Alpha-Schnitt; Daten liegen in apps/web/public/baeume/ (baeume.json + baeume.bin + WebP-Texturen).
 * Detailstufen: nah = alle gespeicherten Karten, mittel = nur ein Teil der Karten, dafür größer, und weniger Holz.
 * Ohne Daten (Laden schlug fehl) bleibt natur.ts bei den selbst gebauten Bäumen.
 */
interface Felder { n: number; pos: number; nor: number; uv: number; s: number; uvMin: [number, number]; uvMax: [number, number] }
interface Stoff { tex: string; farbe: [number, number, number]; grenze: number }
interface Modell { id: string; art: string; hoehe: number; breite: number; holz: (Felder & { idx: number; tris: number })[]; karten: Felder & { anzahl: number; muster: number[] }; rinde: Stoff; laub: Stoff }
let MODELLE: Modell[] = [], BIN: ArrayBuffer | null = null, BASIS = '';
const TEX = new Map<string, THREE.Texture>(), MATS = new Map<string, THREE.Material>(), NETZE = new Map<string, { holz: THREE.BufferGeometry; laub: THREE.BufferGeometry }>();

export const baeumeBereit = (): boolean => MODELLE.length > 0 && BIN !== null;
/** Daten und Texturen laden (einmal, vor dem Aufbau der Welt); bei Fehlern bleibt alles beim Alten */
export async function baeumeLaden(basis = new URL('baeume/', document.baseURI).href): Promise<void> {
  if (baeumeBereit()) return;
  try {
    BASIS = basis;
    const [meta, bin] = await Promise.all([fetch(basis + 'baeume.json').then((r) => { if (!r.ok) throw new Error('baeume.json'); return r.json(); }), fetch(basis + 'baeume.bin').then((r) => { if (!r.ok) throw new Error('baeume.bin'); return r.arrayBuffer(); })]);
    const lader = new THREE.TextureLoader(), noetig = new Set<string>(); for (const m of meta.modelle as Modell[]) { noetig.add(m.rinde.tex); noetig.add(m.laub.tex); }
    await Promise.all([...noetig].map((h) => lader.loadAsync(basis + h + '.webp').then((t) => { t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; TEX.set(h, t); })));
    BIN = bin; MODELLE = meta.modelle;
  } catch (err) { console.warn('Baummodelle nicht geladen, selbst gebaute Bäume bleiben', err); MODELLE = []; BIN = null; }
}
void BASIS;
const kopie = <T extends Int8Array | Int16Array | Uint16Array>(K: new (b: ArrayBuffer) => T, o: number, bytes: number): T => new K(BIN!.slice(o, o + bytes));
function lesen(f: Felder, max?: number): { P: Float32Array; N: Float32Array; U: Float32Array; n: number } {
  const n = max === undefined ? f.n : Math.min(f.n, max), p = kopie(Int16Array, f.pos, n * 6), nn = kopie(Int8Array, f.nor, n * 3), u = kopie(Uint16Array, f.uv, n * 4);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), du = f.uvMax[0] - f.uvMin[0], dv = f.uvMax[1] - f.uvMin[1];
  for (let i = 0; i < n; i++) { P[3 * i] = p[3 * i] * f.s; P[3 * i + 1] = p[3 * i + 1] * f.s; P[3 * i + 2] = p[3 * i + 2] * f.s; N[3 * i] = nn[3 * i] / 127; N[3 * i + 1] = nn[3 * i + 1] / 127; N[3 * i + 2] = nn[3 * i + 2] / 127; U[2 * i] = f.uvMin[0] + u[2 * i] / 65535 * du; U[2 * i + 1] = f.uvMin[1] + u[2 * i + 1] / 65535 * dv; }
  return { P, N, U, n };
}
function holzNetz(m: Modell, stufe: number): THREE.BufferGeometry {
  const h = m.holz[stufe], { P, N, U } = lesen(h), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(kopie(Uint16Array, h.idx, h.tris * 6), 1));
  const C = new Float32Array(P.length); for (let i = 0; i < P.length / 3; i++) { const t = Math.min(1, Math.max(0, (P[3 * i + 1] + 0.25) / 2.2)); const k = 0.5 + 0.5 * t * t * (3 - 2 * t); C[3 * i] = k; C[3 * i + 1] = k; C[3 * i + 2] = k; } // dunkler Fuß am Boden
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeBoundingSphere(); return g;
}
/** Laubkarten: die ersten `anteil` der (gemischt gespeicherten) Karten, um ihren Mittelpunkt auf `skala` vergrößert */
function laubNetz(m: Modell, anteil: number, skala: number): THREE.BufferGeometry {
  const k = m.karten, nk = Math.max(1, Math.floor(k.anzahl * anteil)), { P, N, U } = lesen(k, nk * 4), idx = new Uint16Array(nk * 6);
  for (let c = 0; c < nk; c++) { let cx = 0, cy = 0, cz = 0; for (let v = 0; v < 4; v++) { cx += P[3 * (4 * c + v)]; cy += P[3 * (4 * c + v) + 1]; cz += P[3 * (4 * c + v) + 2]; } cx /= 4; cy /= 4; cz /= 4;
    for (let v = 0; v < 4; v++) { const i = 3 * (4 * c + v); P[i] = cx + (P[i] - cx) * skala; P[i + 1] = cy + (P[i + 1] - cy) * skala; P[i + 2] = cz + (P[i + 2] - cz) * skala; }
    for (let q = 0; q < 6; q++) idx[6 * c + q] = 4 * c + k.muster[q]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  // Wertekontrast: Krone unten dunkler, oben heller und wärmer – hebt Bäume vom Boden ab
  const C = new Float32Array(P.length); for (let i = 0; i < P.length / 3; i++) { const t = Math.min(1, Math.max(0, (P[3 * i + 1] + 0.25) / m.hoehe)); C[3 * i] = 0.72 + 0.46 * t; C[3 * i + 1] = 0.72 + 0.42 * t; C[3 * i + 2] = 0.7 + 0.3 * t; }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeBoundingSphere(); return g;
}
function stoff(s: Stoff, laub: boolean): THREE.Material {
  const key = (laub ? 'l' : 'h') + s.tex + s.farbe.join(',') + s.grenze; let m = MATS.get(key); if (m) return m;
  const farbe = new THREE.Color(s.farbe[0], s.farbe[1], s.farbe[2]);
  m = laub ? FABRIK.licht({ map: TEX.get(s.tex)!, vertexColors: true, color: farbe, alphaTest: s.grenze, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, userData: { laubDeck: true } }, 1.2, undefined, 0.5, 1.1, [0.028, 0.04, 2])
    : FABRIK.licht({ map: TEX.get(s.tex)!, vertexColors: true, color: farbe, roughness: 0.95, metalness: 0 }, 1.2, undefined, 0.5, 0, [0.02, 0.03, 0]);
  MATS.set(key, m); return m;
}
const ART_NAME: Record<number, string> = {};
export function baumArtZuordnen(art: number, name: string): void { ART_NAME[art] = name; }
/** Kennung des Modells einer Art und Variante (für die Fernbilder) */
export function baumModellId(art: number, v: number): string | undefined { const l = MODELLE.filter((m) => m.art === ART_NAME[art]); return l.length ? l[v % l.length].id : undefined; }
/** Anzahl Modelle einer Art (0 = keine, dann selbst gebauter Baum) */
export function baumZahl(art: number): number { return baeumeBereit() ? MODELLE.filter((m) => m.art === ART_NAME[art]).length : 0; }
/** Holz und Laub einer Art und Variante; fein = nahe Stufe, sonst mittlere Entfernung */
export function baumNetz(art: number, v: number, fein: boolean | 'weit'): { holz: THREE.BufferGeometry; laub: THREE.BufferGeometry; matHolz: THREE.Material; matLaub: THREE.Material } | undefined {
  const liste = MODELLE.filter((m) => m.art === ART_NAME[art]); if (!liste.length) return undefined;
  const m = liste[v % liste.length], key = m.id + (fein === 'weit' ? 'w' : fein ? '1' : '0'); let n = NETZE.get(key);
  if (!n) { n = { holz: holzNetz(m, fein === true ? 0 : 1), laub: fein === true ? laubNetz(m, 0.6, 1.2) : fein === 'weit' ? laubNetz(m, 0.12, 2.8) : laubNetz(m, 0.3, 1.8) }; NETZE.set(key, n); }
  return { ...n, matHolz: stoff(m.rinde, false), matLaub: stoff(m.laub, true) };
}

/** Maße und Art der geladenen Modelle (für die Fernbilder in imposter.ts) */
export function baumModelle(): { id: string; art: string; hoehe: number; breite: number }[] { return MODELLE.map((m) => ({ id: m.id, art: m.art, hoehe: m.hoehe, breite: m.breite })); }
/** Rohdaten für das Fernbild: Karten (Mittelpunkt/Ecken/UV, Normale) und Holzdreiecke eines Modells */
export function baumRoh(id: string): { holz: THREE.BufferGeometry; laub: THREE.BufferGeometry; texH: THREE.Texture; texL: THREE.Texture; farbeL: [number, number, number]; farbeH: [number, number, number] } | undefined {
  const m = MODELLE.find((x) => x.id === id); if (!m) return undefined;
  return { holz: holzNetz(m, 0), laub: laubNetz(m, 1, 1), texH: TEX.get(m.rinde.tex)!, texL: TEX.get(m.laub.tex)!, farbeL: m.laub.farbe, farbeH: m.rinde.farbe };
}
/** Daten zum Backen der Fernbilder (oktimposter.ts): nahe Fassung (Holz + Laub wie baumNetz(…, true)), Texturen, Farben, Alpha-Grenze, Maße */
export function baumBackDaten(id: string): { holz: THREE.BufferGeometry; laub: THREE.BufferGeometry; texH: THREE.Texture; texL: THREE.Texture; farbeH: [number, number, number]; farbeL: [number, number, number]; grenze: number; hoehe: number; breite: number } | undefined {
  const m = MODELLE.find((x) => x.id === id); if (!m) return undefined;
  return { holz: holzNetz(m, 0), laub: laubNetz(m, 0.6, 1.2), texH: TEX.get(m.rinde.tex)!, texL: TEX.get(m.laub.tex)!, farbeH: m.rinde.farbe, farbeL: m.laub.farbe, grenze: m.laub.grenze, hoehe: m.hoehe, breite: m.breite };
}
