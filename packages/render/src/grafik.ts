import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { WR, bodenHoehe } from '@runeboom/core';
import { meshVoxels, type Grid, type MeshDaten } from './voxel.ts';

const rz = (x: number, y: number, z: number, s: number): number => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.3) * 43758.5453; return v - Math.floor(v); };

// ================= Lichtkarte: jeder Block weiß, wie hell ihn Fackeln und Leuchttürme machen =================
const LK = 2 * WR;
export const LICHTKARTE = new Uint8Array(LK * LK);
export const lichtTex = new THREE.DataTexture(LICHTKARTE, LK, LK, THREE.RedFormat, THREE.UnsignedByteType);
lichtTex.magFilter = THREE.LinearFilter; lichtTex.minFilter = THREE.LinearFilter; lichtTex.needsUpdate = true;
/** Jahreszeit: Anteile von Frühling, Herbst und Winter (Sommer = alle 0) */
export const JAHR_U = { uFruehling: { value: 0 }, uHerbst: { value: 0 }, uWinter: { value: 0 } };
export function jahreszeitSetzen(fruehling: number, herbst: number, winter: number): void { JAHR_U.uFruehling.value = fruehling; JAHR_U.uHerbst.value = herbst; JAHR_U.uWinter.value = winter; }
/** Grün erkennen und je Jahreszeit umfärben; Schnee auf Oberseiten (gleiche Rechnung in knoten.ts) */
const JAHR_GLSL = `vec3 jahreszeit(vec3 c, vec3 n) {
  float gruen = smoothstep(0.0, 0.05, c.g - max(c.r, c.b));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(c, c * vec3(1.08, 1.12, 0.78) + vec3(0.01, 0.015, 0.0), gruen * uFruehling);
  vec3 herbst = mix(vec3(l * 1.7, l * 0.85, l * 0.22), vec3(l * 1.25, l * 0.48, l * 0.12), step(0.5, fract(c.g * 37.0)));
  c = mix(c, herbst, gruen * uHerbst * 0.7);
  c = mix(c, vec3(l) * vec3(0.82, 0.88, 0.92), gruen * uWinter * 0.55);
  float oben = smoothstep(0.55, 0.95, n.y);
  c = mix(c, vec3(0.86, 0.9, 0.96), oben * uWinter * 0.88);
  return c; }`;
/** uSonne: Einheitsvektor zur Sonne (bzw. zum Mond), uSonneC: Farbe × Stärke – für das Durchleuchten von Laub gegen das Licht */
/** Tiefenwirkung: ferne Dinge gehen in einen hellblauen (nachts dunklen) Dunst über, so heben sich nahe Gebäude und Bäume ab */
const DUNST_GLSL = `{ float dz = smoothstep(90.0, 360.0, length(vWP.xz - uBlick)); // Tiefenwirkung ab dem Blickpunkt: die Bildmitte bleibt beim Rauszoomen klar
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.42, 0.5, 0.6), vec3(0.05, 0.06, 0.1), uNacht), dz * 0.34); }`;
/** Bodenshader: Detailmuster nach Bodenart (aus der Vertexfarbe abgeleitet: grün → Gras, grau → Stein, sonst Erde), drei Maßstäbe, ersetzt die Kartenabfrage; gleiche Rechnung in knoten.ts */
/** Sechseck-Kachelung: drei Abfragen je Punkt, je Zelle zufällig gedreht und verschoben, weich gemischt (Kontrast danach wiederhergestellt) –
 *  die Textur wiederholt sich nirgends sichtbar. Gleiche Rechnung in knoten.ts (hexT). */
const HEX_GLSL = `
vec2 bhash(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
vec4 hexProbe(sampler2D t, vec2 uv, vec2 v) { vec2 h = bhash(v); float a = h.x * 6.2832, cs = cos(a), sn = sin(a); return texture2D(t, vec2(cs * uv.x + sn * uv.y, -sn * uv.x + cs * uv.y) + h * 7.31); }
vec4 hexT(sampler2D t, vec2 uv) {
  vec2 g = uv * 2.0, sk = vec2(g.x - 0.57735027 * g.y, 1.15470054 * g.y), b = floor(sk); vec2 f = fract(sk); float fz = 1.0 - f.x - f.y;
  float s = step(0.0, -fz), s2 = 2.0 * s - 1.0; vec3 w = vec3(-fz * s2, s - f.y * s2, s - f.x * s2); w = w * w * w * w; w /= (w.x + w.y + w.z);
  vec4 c = hexProbe(t, uv, b + vec2(s)) * w.x + hexProbe(t, uv, b + vec2(s, 1.0 - s)) * w.y + hexProbe(t, uv, b + vec2(1.0 - s, s)) * w.z;
  return mix(vec4(0.47), c, min(inversesqrt(dot(w, w)), 1.6)); }`;
/** Fotoböden (boden.ts): Texturstapel, Ebene = Index in BODEN_ARTEN; null = gemalter Boden */
export const BODEN_FOTO: { tex: THREE.DataArrayTexture | null; einfach: boolean } = { tex: null, einfach: false }; // einfach: niedrige Grafikstufe (je Bodenart eine Abfrage, ohne grobe Lage)
/** mittlere Farbe (linear) je Fotoboden, aus tools/boden_texturen.py – für die Tönung durch die Vertexfarbe */
export const BODEN_MITTEL = [[0.1078, 0.1678, 0.0328], [0.0467, 0.0592, 0.0105], [0.1099, 0.0699, 0.0479], [0.2082, 0.1315, 0.0634], [0.2228, 0.1627, 0.1082], [0.0975, 0.0788, 0.0449], [0.2848, 0.2373, 0.1889], [0.1287, 0.1027, 0.0489], [0.2238, 0.1856, 0.0972],
  [0.2273, 0.1739, 0.1097], [0.0752, 0.0616, 0.0301], [0.0798, 0.0629, 0.0417], [0.3642, 0.356, 0.3386], [0.0435, 0.0345, 0.0256], [0.0919, 0.0399, 0.0467], [0.4376, 0.064, 0.0291], [0.3, 0.3, 0.3], [0.1, 0.08, 0.05], [0.1, 0.08, 0.05], [0.1, 0.08, 0.05], [0.4, 0.4, 0.42], [0.1567, 0.1166, 0.0834], [0.1748, 0.1327, 0.0825], [0.1178, 0.0933, 0.0543]];
/** Fotoboden: Meter je Texturbild, Anteil der groben Lage, Höhenmischung (Gewicht der Höhe, Breite der Fuge), Helligkeit */
export const FOTO_W = { m: 2.0, grob: 0.3, hk: 0.5, fuge: 0.32, hell: 1.45 };
/** Maßstab je Fotoboden (1 = FOTO_W.m Meter je Bild; Uferkies ist ein kleiner Ausschnitt, also enger) */
export const FOTO_MASSSTAB = [1, 1, 1, 1, 1, 1, 3.2, 1, 1, 1.3, 1.3, 1.2, 0.8, 1, 0.7, 0.7, 1, 1, 1, 1, 1, 0.9, 1, 0.45]; // je Ebene 0–23 (Wiese … Lava, 16–20 eigene Wege, Brand, Schotter, Geröllfeld)
/** Wegbänder: Breite des Bildes quer = halbe Wegbreite × quer; Länge entlang je Bild = Breite × Seitenverhältnis (Erde, Pflaster) */
export const WEG_W = { quer: 2.7, laenge: [1.72, 1.7], rand: [0.27, 0.47] };
/** Bodenshader, alter Teil: Muster nach Bodenart (aus der Vertexfarbe) für Böden ohne Foto (Schnee, Asche, Lava, Wassergrund) oder wenn die Fotos fehlen */
const BODEN_GLSL = `
#ifdef USE_MAP
{ vec3 vc = vColor.rgb; float sm = vc.r + vc.g + vc.b + 1e-5, q = (vc.g - (vc.r + vc.b) * 0.5) / sm, wg = smoothstep(0.015, 0.17, q);
  float mx = max(vc.r, max(vc.g, vc.b)), mn = min(vc.r, min(vc.g, vc.b)), sat = (mx - mn) / (mx + 1e-5), ws = (1.0 - wg) * smoothstep(0.30, 0.12, sat), we = max(0.0, 1.0 - wg - ws);
  vec3 w3 = vec3(wg, we, ws); vec2 bp = vWP.xz, r1 = vec2(bp.x * 0.825 - bp.y * 0.565, bp.x * 0.565 + bp.y * 0.825);
  vec4 tn = texture2D(map, bp * 0.45), tm = texture2D(map, r1 * 0.12 + 0.3), tf = texture2D(map, r1 * 1.37 + vec2(0.4, 0.1));
  float pat = mix(dot(tn.rgb, w3), dot(tm.rgb, w3), 0.4) + (dot(tf.rgb, w3) - 0.5) * 0.35;
  diffuseColor.rgb *= clamp(0.3 + 0.78 * pat, 0.0, 2.0) * (0.86 + 0.28 * tm.a); }
#endif`;
/** Fotoboden (nach der Vertexfarbe eingesetzt): die zwei stärksten Bodenarten je Pixel, je in Sechseck-Kachelung (gedreht, verschoben) plus grobe Lage,
 *  Höhenmischung (Steine/Büschel setzen sich durch, Fuge leicht dunkler), Licht aus der Kachel (Verdeckung), Farbton 25 % aus der Vertexfarbe. Gleich in knoten.ts */
const FOTO_DEKL = () => `uniform sampler2DArray uFoto; varying vec4 vB1; varying vec4 vB2; varying vec4 vB3; varying vec4 vB4; varying vec4 vB5; vec3 fotoSchnee = vec3(0.0); float fotoSchneeW = 0.0; vec3 fotoGlutC = vec3(0.0); uniform float uZeit;
const vec3 FM[${BODEN_MITTEL.length}] = vec3[${BODEN_MITTEL.length}](${BODEN_MITTEL.map((m) => `vec3(${m.map((v) => v.toFixed(4)).join(', ')})`).join(', ')});
const float FS[${FOTO_MASSSTAB.length}] = float[${FOTO_MASSSTAB.length}](${FOTO_MASSSTAB.map((v) => v.toFixed(2)).join(', ')}); varying vec4 vWeg;
vec4 fotoP(float l, vec2 uv, vec2 v) { vec2 h = bhash(v); float a = h.x * 6.2832, cs = cos(a), sn = sin(a); return texture(uFoto, vec3(vec2(cs * uv.x + sn * uv.y, -sn * uv.x + cs * uv.y) + h * 7.31, l)); }
vec4 fotoHex(float l, vec2 uv) {${BODEN_FOTO.einfach ? ' return texture(uFoto, vec3(uv, l)); }\nvec4 fotoHexVoll(float l, vec2 uv) {' : ''} vec2 g = uv * 2.0, sk = vec2(g.x - 0.57735027 * g.y, 1.15470054 * g.y), b = floor(sk), f = fract(sk); float fz = 1.0 - f.x - f.y;
  float s = step(0.0, -fz), s2 = 2.0 * s - 1.0; vec3 hw = vec3(-fz * s2, s - f.y * s2, s - f.x * s2); hw = hw * hw * hw * hw * hw; hw /= (hw.x + hw.y + hw.z);
  return fotoP(l, uv, b + vec2(s)) * hw.x + fotoP(l, uv, b + vec2(s, 1.0 - s)) * hw.y + fotoP(l, uv, b + vec2(1.0 - s, s)) * hw.z; }`;
const FOTO_GLSL = () => `
{ float fw[17]; fw[14] = vB5.x; fw[15] = vB5.y; fw[16] = vB5.z; fw[0] = vB1.x; fw[1] = vB1.y; fw[2] = vB1.z; fw[3] = vB2.x; fw[4] = vB2.y; fw[5] = vB2.z; fw[6] = vB2.w; fw[7] = vB3.x; fw[8] = vB3.y; fw[9] = vB3.z; fw[10] = vB3.w; fw[11] = vB4.x; fw[12] = vB4.y; fw[13] = vB4.z;
  int k1 = 0; for (int k = 1; k < 17; k++) if (fw[k] > fw[k1]) k1 = k;
  int k2 = k1 == 0 ? 1 : 0; for (int k = 0; k < 17; k++) if (k != k1 && fw[k] > fw[k2]) k2 = k;
  float su = 0.0; for (int k = 0; k < 17; k++) su += fw[k]; float bW = clamp(su * 1.02, 0.0, 1.0);
  int i1 = k1 < 7 ? k1 : k1 < 14 ? k1 + 2 : k1 + 7, i2 = k2 < 7 ? k2 : k2 < 14 ? k2 + 2 : k2 + 7; // Ebene im Texturstapel (Plätze 14–16 → 21–23)
  float wA = fw[k1], wB = fw[k2];
  vec2 uv = vWP.xz / ${FOTO_W.m.toFixed(2)}, ug = vec2(uv.x * 0.6 - uv.y * 0.8, uv.x * 0.8 + uv.y * 0.6) * 0.125 + 0.21;
  float l1 = float(i1), l2 = float(i2);
  vec4 A = fotoHex(l1, uv * FS[i1]), B = fotoHex(l2, uv * FS[i2]);
${BODEN_FOTO.einfach ? '' : `vec4 Ag = texture(uFoto, vec3(ug * FS[i1], l1)), Bg = texture(uFoto, vec3(ug * FS[i2], l2));
  A.rgb *= mix(vec3(1.0), Ag.rgb / FM[i1], ${FOTO_W.grob.toFixed(2)}); B.rgb *= mix(vec3(1.0), Bg.rgb / FM[i2], ${FOTO_W.grob.toFixed(2)});`}
  float w1 = wA / max(su, 1e-4), w2 = wB / max(su, 1e-4), s1 = w1 + (A.a - 0.75) * ${(FOTO_W.hk * 2).toFixed(2)}, s3 = w2 + (B.a - 0.75) * ${(FOTO_W.hk * 2).toFixed(2)}, m = max(s1, s3) - ${FOTO_W.fuge.toFixed(2)};
  float g1 = max(s1 - m, 0.0), g2 = max(s3 - m, 0.0), gs = g1 + g2 + 1e-5;
  vec3 c = (A.rgb * g1 + B.rgb * g2) / gs * (0.8 + 0.2 * smoothstep(0.5, 0.95, max(g1, g2) / gs));
  vec3 mn = (FM[i1] * g1 + FM[i2] * g2) / gs; float lv = dot(vColor.rgb, vec3(0.2126, 0.7152, 0.0722)) + 1e-4, lm = dot(mn, vec3(0.2126, 0.7152, 0.0722));
  c *= mix(vec3(1.0), (vColor.rgb / lv) / (mn / lm), 0.25);
  // Wegband: entlang der Wegrichtung, quer Rand – Mitte – Rand; setzt sich nach Höhe gegen den Boden daneben durch
  float hb = max(vWeg.z, 0.05), pf = step(0.5, vWeg.w), wv = vWeg.y / (hb * ${WEG_W.quer.toFixed(2)}) + 0.5, wl = hb * ${WEG_W.quer.toFixed(2)} * mix(${WEG_W.laenge[0].toFixed(2)}, ${WEG_W.laenge[1].toFixed(2)}, pf);
  vec4 W = texture(uFoto, vec3(vWeg.x / wl, clamp(wv, 0.002, 0.998), 7.0 + pf));
  float wr = ${BODEN_FOTO.einfach ? '0.75' : 'texture(uFoto, vec3(vWP.xz * 0.06 + 0.3, 1.0)).a * 0.6 + texture(uFoto, vec3(vWP.xz * 0.23, 2.0)).a * 0.4'}, wb = (1.0 - smoothstep(${WEG_W.rand[0].toFixed(2)}, ${WEG_W.rand[1].toFixed(2)}, abs(wv - 0.5) + (wr - 0.75) * 0.32)) * step(0.05, vWeg.z), sw = wb + (W.a - 0.75) * 1.2, sb = (1.0 - wb) + (max(A.a, B.a) - 0.75) * 1.2, mw = max(sw, sb) - 0.22;
  float gw2 = max(sw - mw, 0.0), gb = max(sb - mw, 0.0), ww = gw2 / (gw2 + gb + 1e-5);
  c = mix(c, W.rgb, ww) * (0.82 + 0.18 * smoothstep(0.15, 0.6, abs(ww - 0.5) * 2.0));
  bW = max(bW, ww);
  // Herbst: Laubdecke (drei Laubbilder, fleckig), wächst mit dem Herbst; nicht auf Ufer, Schnee, Asche, Lava
  if (${BODEN_FOTO.einfach ? 'false' : 'uHerbst > 0.01'}) { float ln = texture(uFoto, vec3(vWP.xz * 0.043 + 0.61, 2.0)).a * 0.6 + texture(uFoto, vec3(vWP.xz * 0.17 + 0.2, 1.0)).a * 0.4;
    vec4 L1 = texture(uFoto, vec3(uv * 2.1, 17.0)), L2 = texture(uFoto, vec3(uv * 1.9 + 0.37, 18.0)), L3 = texture(uFoto, vec3(uv * 2.0 + 0.71, 19.0));
    float s1 = smoothstep(0.62, 0.82, texture(uFoto, vec3(vWP.xz * 0.031, 3.0)).a), s2 = smoothstep(0.66, 0.86, texture(uFoto, vec3(vWP.xz * 0.027 + 0.5, 4.0)).a);
    vec4 Lb = mix(mix(L1, L2, s1), L3, s2); float auf = (fw[0] + fw[1] + fw[2] + fw[3] + fw[4]) / max(su, 1e-4) + ww;
    float lw = smoothstep(0.86 - uHerbst * 0.3, 0.94 - uHerbst * 0.2, ln + (Lb.a - 0.75) * 0.6) * clamp(auf, 0.0, 1.0) * 0.9;
    c = mix(c, Lb.rgb, lw); }
  c *= vB1.w * ${FOTO_W.hell.toFixed(2)};
  // Nacht: Farben im Mondlicht schwächer und kühler (wie bei Bäumen und Felsen), die helle Straße etwas dunkler
  c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.82, 0.93, 1.18), uNacht * 0.55) * (1.0 - uNacht * ww * 0.3);
  // Winter: Schneedecke als Foto statt flachem Weiß (wird nach jahreszeit() eingesetzt, gleiche Menge)
  if (uWinter > 0.01) { vec4 Sd = fotoHex(12.0, uv * 0.8 + 0.3); Sd.rgb *= mix(vec3(1.0), texture(uFoto, vec3(ug * 0.1, 16.0)).rgb / FM[12], 0.35); fotoSchnee = Sd.rgb * 1.25 * (0.75 + 0.25 * vB1.w); fotoSchneeW = smoothstep(0.55, 0.95, normalize(vWN).y) * uWinter * 0.95 * bW; }
  // Lavarand glüht: Anteil von Lava (und etwas Kruste), nur die heißen (orangen) Stellen, flackernd wie die Lava (langsam ziehende Helligkeit + Zucken)
  { float glut = ((i1 == 15 ? g1 : 0.0) + (i2 == 15 ? g2 : 0.0) + ((i1 == 14 ? g1 : 0.0) + (i2 == 14 ? g2 : 0.0)) * 0.3) / gs * bW;
    if (glut > 0.001) { float fl = texture(uFoto, vec3(vWP.xz * 0.09 + vec2(uZeit * 0.021, -uZeit * 0.017), 1.0)).a, zuck = 0.8 + 0.2 * sin(uZeit * 3.1 + fl * 19.0) * sin(uZeit * 1.7 + vWP.x * 0.3);
      fotoGlutC = c * smoothstep(0.03, 0.2, c.r - c.b * 1.4) * glut * (0.55 + 0.9 * smoothstep(0.62, 0.9, fl)) * zuck * 2.2; } }
  diffuseColor.rgb = mix(diffuseColor.rgb, c, bW); }`;
const GRAS_FADE_GLSL = `
#ifdef USE_INSTANCING
{ vec3 gip = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
  float gdist = distance(gip.xz, uGrasFokus.xy), gf = 1.0 - smoothstep(uGrasFokus.z, uGrasFokus.w, gdist), gh = fract(sin(dot(gip.xz, vec2(12.9898, 78.233))) * 43758.5453);
  float gbm = texture2D(uBauMaske, (gip.xz + 512.0) / 1024.0).r;
  transformed *= clamp((gf * 1.25 - gh) * 5.0, 0.0, 1.0) * (1.0 - smoothstep(0.15, 0.85, gbm)); }
#endif`;
/** Wind: Schwanken mit der Höhe und Flattern der Karten, Phase je Instanz (gleiche Rechnung in knoten.ts) */
const WIND_GLSL = (w: WindWerte) => `
float wh = pow(clamp(position.y * ${w[1].toFixed(3)}, 0.0, 1.0), 1.6); // Fuß bleibt fest, nach oben biegt es stärker
#ifdef USE_UV
float wk = 1.0 + 0.4 * uv.y * (1.0 - step(${w[2].toFixed(3)}, uv.x));
#else
float wk = 1.0;
#endif
#ifdef USE_INSTANCING
vec2 wph = instanceMatrix[3].xz;
#else
vec2 wph = vec2(0.0);
#endif
float wt = uZeit * 0.9 + (wph.x * 0.07 + wph.y * 0.05); // eine gemeinsame Welle, die langsam über die Fläche läuft (kein Tanzen der Nachbarn)
transformed.x += (sin(wt) * 0.75 + sin(wt * 2.1 + 1.3) * 0.25) * ${w[0].toFixed(3)} * wh * wk;
transformed.z += (cos(wt * 0.8 + 0.6) * 0.75 + sin(wt * 1.7) * 0.25) * ${w[0].toFixed(3)} * wh * wk;`;
export const LICHT_U = { uLicht: { value: lichtTex }, uNacht: { value: 0 }, uBlick: { value: new THREE.Vector2() }, uLichtFarbe: { value: new THREE.Color('#ffb36a') }, uSonne: { value: new THREE.Vector3(0, 1, 0) }, uSonneC: { value: new THREE.Color('#ffbe6e') } };
type Lichtquelle = { x: number; z: number; r: number; kegel?: number; geb?: { zielen: number } };
const LK_FEST = new Uint8Array(LK * LK);
let lkKegelAn = false;
function lichtMalen(ziel: Uint8Array, l: Lichtquelle): void {
  const r = Math.ceil(l.r);
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const x = Math.floor(l.x + dx) + WR, z = Math.floor(l.z + dz) + WR; if (x < 0 || z < 0 || x >= LK || z >= LK) continue;
    const e = Math.hypot(dx, dz); let d = e / l.r; if (d >= 1) continue;
    if (l.kegel && l.geb) { // Scheinwerfer: kleiner Kreis plus Kegel in Blickrichtung
      let da = Math.atan2(dx, dz) - l.geb.zielen; da = Math.atan2(Math.sin(da), Math.cos(da));
      const kreis = e < 6 ? 1 - e / 6 : 0, kegel = Math.abs(da) < l.kegel ? Math.max(0, 1 - d) * (1 - Math.abs(da) / l.kegel * 0.5) : 0;
      d = 1 - Math.max(kreis, kegel); if (d >= 1) continue;
    }
    const v = Math.round((1 - d) * 255), i = z * LK + x; if (v > ziel[i]) ziel[i] = v;
  }
}
/**
 * Lichtkarte neu malen. fest = true: alle Lichter haben sich geändert (Bau, Abriss);
 * sonst werden nur die Scheinwerfer auf den zwischengespeicherten festen Teil gemalt – und nur nachts.
 */
export function lichtkarteSetzen(lichter: Lichtquelle[], fest = true, nacht = true): void {
  if (fest) { LK_FEST.fill(0); for (const l of lichter) if (!l.kegel) lichtMalen(LK_FEST, l); }
  const kegel = nacht ? lichter.filter((l) => l.kegel && l.geb) : [];
  if (!fest && !kegel.length && !lkKegelAn) return;
  LICHTKARTE.set(LK_FEST); for (const l of kegel) lichtMalen(LICHTKARTE, l);
  lkKegelAn = kegel.length > 0;
  lichtTex.needsUpdate = true;
}
/** Material bekommt Licht aus der Lichtkarte, nachts */
/** wind = [Ausschlag, Höhenfaktor (je Block Höhe), UV-Grenze rechts: Teile mit u darüber – Stämme, Kerne – schwanken nur mit der Höhe]; 0 = kein Wind */
export type WindWerte = [number, number, number];
/** Mittelpunkt (x, z) und Rand (voll bis r0, weg ab r1) der Grasdichte: Büschel schrumpfen mit dem Abstand zum Blickpunkt, weich und ohne Aufpoppen */
export const GRAS_FOKUS = { value: new THREE.Vector4(0, 0, 40, 90) };
/** Weltkarte (1 Texel = 1 Block) der Graslücken um Gebäude: 255 = kein Gras (geschrieben von sockel.ts) */
export const BAU_MASKE_DATEN = new Uint8Array(1024 * 1024);
export const BAU_MASKE_TEX = new THREE.DataTexture(BAU_MASKE_DATEN, 1024, 1024, THREE.RedFormat, THREE.UnsignedByteType);
BAU_MASKE_TEX.magFilter = THREE.LinearFilter; BAU_MASKE_TEX.minFilter = THREE.LinearFilter; BAU_MASKE_TEX.needsUpdate = true;
const BAU_MASKE = { value: BAU_MASKE_TEX };
/** fade = Büschel nach Abstand zum Blickpunkt ausdünnen (Instanzen); nur WebGL-Fassung, bei WebGPU bleibt es bei der Kachelgrenze (weltansicht.ts) */
/** Überblendung (weicher Wechsel der Detailstufen): vier Kanäle, je Kanal ein Wert 0..1; Material-Fassungen „ein“ zeigen Pixel mit Muster < Wert, „aus“ die übrigen (gegenläufig, keine Lücken) */
/** Uhr für Überblendungen je Instanz (Sekunden, läuft immer, auch in der Pause) */
export const UHR = { value: 0 };
/** Dauer einer Überblendung je Instanz (Sekunden) */
export const UEB_DAUER = 0.6;
/** Schrumpfen kleiner Dinge in der Ferne: Grenzabstand = Größe × SCHRUMPF_K (Bildhöhe / (2·tan(fov/2)) / kleinste Bildpunkte) */
export const SCHRUMPF_K = { value: 400 };
/** größter Abstand (m), bis zu dem Kleines sichtbar bleibt (danach ganz geschrumpft) */
export const SCHRUMPF_MAX = { value: 260 };
/** Geomorphing der Felsen: Beginn und Ende (Abstand = Größe × K), dazwischen gleitet die feine Fassung stufenlos in die grobe */
export const MORPH_K = { value: new THREE.Vector2(30, 60) };
/** Anhebung der Laub-Deckkraft je Texturstufe (Mip-Stufe) */
export const LAUB_DECK = 0.3;
export const UEB_KANAELE = [{ value: 1 }, { value: 1 }, { value: 1 }, { value: 1 }];
/** ueb: 0 = keine, 1–4 = Kanal 0–3 einblenden, 5–8 = Kanal 0–3 ausblenden */
/** Wald-Maske (schwelle < 0, ganzer Wald unter den Kacheln): bis 0,255 sichtbar, 0,26–0,5 blendet ein (Pixelmuster wie UEB_GLSL, ein),
 *  0,51–0,75 blendet aus (wie UEB_GLSL, aus), darüber verborgen – so wechseln Fernbild und 3D-Baum einer Kachel weich */
export const WALD_MASKE = { ein: (u: number) => Math.round((0.26 + 0.24 * u) * 255), aus: (u: number) => Math.round((0.51 + 0.24 * u) * 255) };
const UEB_GLSL = (aus: boolean) => `{ float ubd = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (ubd ${aus ? '<' : '>='} uUeb) discard; }\n#include <clipping_planes_fragment>`;
export function mitLichtkarte<T extends THREE.Material>(mat: T, staerke = 1.7, maske?: THREE.Texture, schwelle = 0.5, durch = 0, wind: WindWerte | 0 = 0, fade = false, boden = false, ueb = 0): T {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, LICHT_U);
    Object.assign(sh.uniforms, JAHR_U); sh.uniforms.uZeit = ZEIT;
    if (fade) { sh.uniforms.uGrasFokus = GRAS_FOKUS; sh.uniforms.uBauMaske = BAU_MASKE; }
    const foto = boden && !!BODEN_FOTO.tex; if (foto) sh.uniforms.uFoto = { value: BODEN_FOTO.tex };
    const okt = mat.userData.okt as { nrm: THREE.Texture; g: [number, number, number, number]; z: [number, number] } | undefined;
    if (okt) { sh.uniforms.uOktN = { value: okt.nrm }; sh.uniforms.uOktG = { value: new THREE.Vector4(...okt.g) }; sh.uniforms.uOktZ = { value: new THREE.Vector2(...okt.z) }; }
    const ui = mat.userData.uebInst as number | undefined, sch = !!mat.userData.schrumpf, mor = !!mat.userData.morph;
    if (mor) sh.uniforms.uMorphK = MORPH_K;
    if (ui || sch) { sh.uniforms.uUhr = UHR; sh.uniforms.uSchrumpfK = SCHRUMPF_K; sh.uniforms.uSchrumpfMax = SCHRUMPF_MAX; }
    const oktV = okt ? 'attribute vec4 aPos; attribute vec4 aOkt; uniform vec4 uOktG; varying vec4 vOktA; varying vec2 vOktW; varying vec2 vOktB; varying vec2 vOktR;\n' : '';
    const oktC = okt ? `
{ vec3 oc = aPos.xyz; vec3 ov = normalize(cameraPosition - oc); vec3 orr = normalize(cross(vec3(0.0, 1.0, 0.0), ov)); vec3 ouu = cross(ov, orr);
  transformed = oc + (orr * position.x + ouu * position.y) * aOkt.z * aPos.w;
  float ocs = cos(aOkt.w), osn = sin(aOkt.w); vec3 ovm = vec3(ocs * ov.x - osn * ov.z, ov.y, osn * ov.x + ocs * ov.z);
  float oaz = atan(ovm.x, ovm.z); if (oaz < 0.0) oaz += 6.2831853;
  float ofa = oaz / 6.2831853 * uOktG.x, ofe = clamp((asin(clamp(ovm.y, -1.0, 1.0)) - uOktG.z) / (uOktG.w - uOktG.z) * (uOktG.y - 1.0), 0.0, uOktG.y - 1.0);
  float oa0 = floor(ofa), oe0 = floor(ofe);
  vOktA = vec4(mod(oa0, uOktG.x), mod(oa0 + 1.0, uOktG.x), oe0, min(oe0 + 1.0, uOktG.y - 1.0)); vOktW = vec2(ofa - oa0, ofe - oe0);
  vOktB = aOkt.xy; vOktR = vec2(ocs, osn); objectNormal = ov; }` : '';
    const instV = (ui ? 'attribute vec2 aUeb; varying float vUebV; uniform float uUhr;\n' : '') + (sch ? 'attribute vec4 aInst; uniform float uSchrumpfK, uSchrumpfMax;\n' : '');
    const instC = (sch ? `\n{ float dk = distance(aInst.xyz, cameraPosition), dc = min(aInst.w * uSchrumpfK, uSchrumpfMax * ${(+mat.userData.schrumpf).toFixed(3)}); transformed *= clamp((dc - dk) / (0.35 * dc), 0.0, 1.0); }` : '') + (ui ? `\n{ float uf = clamp((uUhr - aUeb.x) / ${UEB_DAUER.toFixed(2)}, 0.0, 1.0); vUebV = aUeb.y > 0.0 ? uf : 1.0 - uf; }` : '');
    const morV = mor ? 'attribute vec3 aMorphP; attribute vec3 aMorphN; attribute vec4 aMorph; uniform vec2 uMorphK; float oMorph = 0.0;\n' : '';
    sh.vertexShader = morV + oktV + instV + 'varying vec3 vWP; varying vec3 vWN; uniform float uZeit;\n' + (foto ? 'attribute vec4 aB1; attribute vec4 aB2; attribute vec4 aB3; attribute vec4 aB4; attribute vec4 aB5; attribute vec4 aWeg; varying vec4 vB1; varying vec4 vB2; varying vec4 vB3; varying vec4 vB4; varying vec4 vB5; varying vec4 vWeg;\n' : '') + (fade ? 'uniform vec4 uGrasFokus; uniform sampler2D uBauMaske;\n' : '') + (mor ? sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ float md = distance(aMorph.xyz, cameraPosition); oMorph = clamp((md - aMorph.w * uMorphK.x) / max(1e-3, aMorph.w * (uMorphK.y - uMorphK.x)), 0.0, 1.0); objectNormal = normalize(mix(objectNormal, aMorphN, oMorph)); }') : sh.vertexShader).replace('#include <begin_vertex>', '#include <begin_vertex>' + (mor ? '\ntransformed = mix(transformed, aMorphP, oMorph);' : '') + oktC + instC + (foto ? '\nvB1 = aB1; vB2 = aB2; vB3 = aB3; vB4 = aB4; vB5 = aB5; vWeg = aWeg;' : '') + (wind ? WIND_GLSL(wind) : '') + (fade ? GRAS_FADE_GLSL : '') + '\n{ vec4 w4 = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nw4 = instanceMatrix * w4;\n#endif\nvWP = (modelMatrix * w4).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal); }');
    sh.fragmentShader = 'uniform sampler2D uLicht; uniform vec2 uBlick; uniform float uNacht, uFruehling, uHerbst, uWinter; uniform vec3 uLichtFarbe, uSonne, uSonneC; varying vec3 vWP; varying vec3 vWN;\n' + JAHR_GLSL + '\n' + (boden ? sh.fragmentShader.replace('void main() {', HEX_GLSL + (foto ? FOTO_DEKL() : '') + '\nvoid main() {').replace('#include <map_fragment>', BODEN_GLSL) : sh.fragmentShader).replace('#include <color_fragment>', '#include <color_fragment>\n' + (foto ? FOTO_GLSL() : '') + '\ndiffuseColor.rgb = jahreszeit(diffuseColor.rgb, vWN);\n' + (foto ? 'diffuseColor.rgb = mix(diffuseColor.rgb, fotoSchnee, fotoSchneeW);\n' : '') + DUNST_GLSL).replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\nfloat lmw = texture2D(uLicht, (vWP.xz + ${WR.toFixed(1)}) / ${(2 * WR).toFixed(1)}).r;\ntotalEmissiveRadiance += diffuseColor.rgb * uLichtFarbe * lmw * lmw * uNacht * ${staerke.toFixed(2)};${foto ? '\ntotalEmissiveRadiance += fotoGlutC * (0.35 + 0.9 * uNacht);' : ''}${durch > 0 ? `\nfloat rueck = pow(clamp(dot(-normalize(cameraPosition - vWP), uSonne), 0.0, 1.0), 2.2); totalEmissiveRadiance += diffuseColor.rgb * uSonneC * rueck * ${durch.toFixed(2)};` : ''}`);
    if (maske) { // unter fertigen Kacheln ausblenden
      sh.uniforms.uMaske = { value: maske };
      const mw = `texture2D(uMaske, (vWP.xz + ${WR.toFixed(1)}) / ${(2 * WR).toFixed(1)}).r`;
      sh.fragmentShader = 'uniform sampler2D uMaske;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', (schwelle < 0 ? `{ float mw = ${mw}; float ubd = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (mw > 0.755) discard; if (mw > 0.505) { if (ubd < (mw - 0.51) / 0.24) discard; } else if (mw > 0.255) { if (ubd >= (mw - 0.26) / 0.24) discard; } }` : `if (${mw} > ${schwelle.toFixed(2)}) discard;`) + '\n#include <clipping_planes_fragment>');
    }
    if (okt) { // Fernbild: vier nächste Ansichten mischen (Farbe und Normalen), Normalen aus dem Modellraum in die Welt drehen
      sh.fragmentShader = 'uniform sampler2D uOktN; uniform vec2 uOktZ; varying vec4 vOktA; varying vec2 vOktW; varying vec2 vOktB; varying vec2 vOktR; vec3 oktNW = vec3(0.0, 1.0, 0.0);\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `{ vec2 ot = clamp(vMapUv, 0.01, 0.99);
  vec2 p00 = vOktB + (vec2(vOktA.x, vOktA.z) + ot) * uOktZ, p10 = vOktB + (vec2(vOktA.y, vOktA.z) + ot) * uOktZ, p01 = vOktB + (vec2(vOktA.x, vOktA.w) + ot) * uOktZ, p11 = vOktB + (vec2(vOktA.y, vOktA.w) + ot) * uOktZ;
  float w00 = (1.0 - vOktW.x) * (1.0 - vOktW.y), w10 = vOktW.x * (1.0 - vOktW.y), w01 = (1.0 - vOktW.x) * vOktW.y, w11 = vOktW.x * vOktW.y;
  vec4 of = texture2D(map, p00) * w00 + texture2D(map, p10) * w10 + texture2D(map, p01) * w01 + texture2D(map, p11) * w11;
  vec4 on = texture2D(uOktN, p00) * w00 + texture2D(uOktN, p10) * w10 + texture2D(uOktN, p01) * w01 + texture2D(uOktN, p11) * w11;
  vec3 onm = normalize(on.xyz / max(on.a, 1e-3) * 2.0 - 1.0 + 1e-4);
  oktNW = vec3(vOktR.x * onm.x + vOktR.y * onm.z, onm.y, -vOktR.y * onm.x + vOktR.x * onm.z);
  vec2 olt = vMapUv * uOktZ * vec2(textureSize(map, 0)); float olm = max(dot(dFdx(olt), dFdx(olt)), dot(dFdy(olt), dFdy(olt)));
  diffuseColor *= vec4(of.rgb / max(of.a, 1e-3), of.a * (1.0 + max(0.0, 0.5 * log2(olm)) * ${LAUB_DECK.toFixed(2)})); }`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(oktNW, 0.0)).xyz); nonPerturbedNormal = normal;')
        .replace('jahreszeit(diffuseColor.rgb, vWN)', 'jahreszeit(diffuseColor.rgb, oktNW)');
    }
    if (ui) sh.fragmentShader = 'varying float vUebV;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `{ float ubd = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (ubd ${ui === 1 ? '>=' : '<'} vUebV) discard; }\n#include <clipping_planes_fragment>`);
    if (mat.userData.laubDeck) // Laubkarten: in kleineren Texturstufen dünnt der Alpha-Schnitt aus – Deckkraft mit der Stufe anheben, damit Kronen in jeder Entfernung gleich dicht bleiben
      sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `#ifdef USE_MAP
{ vec2 lt = vMapUv * vec2(textureSize(map, 0)); float lm = max(dot(dFdx(lt), dFdx(lt)), dot(dFdy(lt), dFdy(lt))); diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(lm)) * ${LAUB_DECK.toFixed(2)}; }
#endif
#include <alphatest_fragment>`);
    if (ueb) { const aus = ueb > 4; sh.uniforms.uUeb = UEB_KANAELE[(ueb - 1) % 4]; sh.fragmentShader = 'uniform float uUeb;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', UEB_GLSL(aus)); }
  };
  mat.customProgramCacheKey = () => `lichtkarte-${boden && BODEN_FOTO.tex ? (BODEN_FOTO.einfach ? 'foto1-' : 'foto-') : ''}${maske ? 'maske' : 'frei'}-${staerke}-${schwelle}-${durch}-${wind ? wind.join('_') : 'still'}${fade ? '-fade' : ''}${boden ? '-boden' : ''}${ueb ? (ueb > 4 ? '-uebaus' : '-uebein') : ''}${mat.userData.laubDeck ? '-deck' : ''}${mat.userData.uebInst ? '-ui' + mat.userData.uebInst : ''}${mat.userData.schrumpf ? '-schr' + +mat.userData.schrumpf : ''}${mat.userData.okt ? '-okt' : ''}${mat.userData.morph ? '-morph' : ''}`;
  return mat;
}

/**
 * Alle eigenen Materialien entstehen über diese Fabrik. Für WebGPU ersetzt knoten.ts jeden Eintrag
 * durch eine Fassung in Three.js-Knoten (TSL); WebGL behält die Shader hier.
 */
export const FABRIK = {
  gpu: false,
  licht: (p: THREE.MeshStandardMaterialParameters, staerke = 1.7, maske?: THREE.Texture, schwelle = 0.5, durch = 0, wind: WindWerte | 0 = 0, fade = false, boden = false, ueb = 0): THREE.Material => { const m = mitLichtkarte(new THREE.MeshStandardMaterial(p), staerke, maske, schwelle, durch, wind, fade, boden, ueb); m.userData = { ...m.userData }; m.userData.fabrik = { p, a: [staerke, maske, schwelle, durch, wind, fade, boden] }; return m; },
  wasser: (): THREE.Material => wasserGL(),
  lava: (): THREE.Material => lavaGL(),
  dampf: (lage: number): THREE.Material => dampfGL(lage),
  himmel: (u: { uTop: { value: THREE.Color }; uBot: { value: THREE.Color }; uFog: { value: THREE.Color } }): THREE.Material => himmelGL(u),
  nebel: (u: NebelU, lage: number, zahl: number): THREE.Material => nebelGL(u, lage, zahl),
  wegLeuchten: (u: { uZeit: { value: number }; uStaerke: { value: number } }): THREE.Material => wegGL(u),
  kegel: (): THREE.Material => kegelGL(),
  post: (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, tilt: number): Post => new Nachbearbeitung(renderer, scene, camera, tilt)
};
export interface NebelU { uZeit: { value: number }; uMaske: { value: THREE.Texture }; uFarbe: { value: THREE.Color }; uDichte: { value: number }; uDunst: { value: number } }
export interface Post { tilt: boolean; groesse(w: number, h: number): void; setze(b: Beleuchtung): void; render(): void }

// ================= Materialien =================
export let SOLID: THREE.Material = FABRIK.licht({ vertexColors: true, roughness: 0.86, metalness: 0.02 });
export const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
export const LAMP = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
export function geometrie(T: MeshDaten): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(T.p, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(T.n, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(T.c, 3));
  geo.setIndex(new THREE.BufferAttribute(T.i, 1));
  geo.computeBoundingSphere();
  return geo;
}
export function zuGruppe(meshes: (MeshDaten | null)[], scale = 1): THREE.Group {
  const grp = new THREE.Group(); grp.scale.setScalar(scale);
  meshes.forEach((T, idx) => {
    if (!T) return;
    const m = new THREE.Mesh(geometrie(T), [SOLID, GLOW, LAMP][idx]); m.castShadow = true; m.receiveShadow = idx === 0; grp.add(m);
  });
  return grp;
}
export const gridZuGruppe = (g: Grid, scale = 1) => zuGruppe(meshVoxels(g, g.m.values()), scale);
export function weg(obj: THREE.Object3D): void { obj.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.geteilt) (o as THREE.Mesh).geometry.dispose(); }); obj.parent?.remove(obj); }

// ================= Wasser und Lava =================
export const ZEIT = { value: 0 };
export const WASSER_U = { uTief: { value: new THREE.Color('#1f5a6e') }, uHell: { value: new THREE.Color('#4fa3b3') }, uFunkeln: { value: new THREE.Color('#ffe2b0') } };
export const NOISE_GLSL = `
  float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec2 h2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
  float rausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += rausch(p) * a; p *= 2.03; a *= 0.5; } return s; }
  float fbm3(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { s += rausch(p) * a; p *= 2.03; a *= 0.5; } return s * 1.07; }`;
const VS = 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
/** Vertex-Shader des Wassers: reicht die Wassertiefe unter dem Spiegel (aTiefe, aus bodenHoehe) an den Fragment-Shader weiter */
const WVS = 'attribute float aTiefe; varying vec3 vW; varying float vT; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vT = aTiefe; gl_Position = projectionMatrix * viewMatrix * w; }';
/**
 * Wasser: vier laufende Wellen (Richtung, Wellenzahl, Tempo) mit analytischer Neigung plus feine Kräuselung aus Rauschen, Fresnel-Spiegelung
 * des Himmels, scharfes und breites Sonnenglanzlicht, Tiefenfarbe (flach hell, tief dunkel), Uferschaum in laufenden Bändern; durchscheinend im Flachen.
 * Gleiche Rechnung in knoten.ts.
 */
const wasserGL = () => new THREE.ShaderMaterial({
  uniforms: { uZeit: ZEIT, ...WASSER_U, ...LICHT_U }, vertexShader: WVS, transparent: true, depthWrite: false,
  fragmentShader: `uniform float uZeit, uNacht; uniform vec3 uTief, uHell, uFunkeln, uLichtFarbe, uSonne, uSonneC; uniform sampler2D uLicht; varying vec3 vW; varying float vT; ${NOISE_GLSL}
    vec2 wellenGrad(vec2 q) { float e = 0.08, n = rausch(q); return vec2(rausch(q + vec2(e, 0.0)) - n, rausch(q + vec2(0.0, e)) - n) / e; }
    void main(){
      float t = uZeit, tw = uZeit * 2.4; vec2 p = vW.xz; // tw: schnellere Wellenbewegung
      // unregelmäßige, wandernde Wellen: vier Rauschlagen (Maßstab, Drift, Stärke), Neigung aus Differenzen – kein regelmäßiges Streifenmuster
      vec2 g = vec2(0.0);
      g += wellenGrad(p * 0.35 + vec2(tw * 0.05, tw * 0.03)) * 0.35 * 1.2 + wellenGrad(p * 0.9 + vec2(-tw * 0.08, tw * 0.06) + 3.1) * 0.9 * 0.8
          + wellenGrad(p * 2.2 + vec2(tw * 0.12, -tw * 0.1) + 7.7) * 2.2 * 0.42 + wellenGrad(p * 5.0 + vec2(-tw * 0.2, tw * 0.15) + 1.9) * 5.0 * 0.2;
      g *= 0.22;
      vec3 N = normalize(vec3(-g.x, 1.0, -g.y)), V = normalize(cameraPosition - vW), R = reflect(-V, N);
      float fr = 0.02 + 0.98 * pow(1.0 - clamp(dot(V, N), 0.0, 1.0), 5.0);
      vec3 himmel = mix(uHell * 1.1 + uFunkeln * 0.25, uFunkeln * 0.6 + vec3(0.35, 0.5, 0.7) * 0.5 * (1.0 - uNacht), clamp(R.y, 0.0, 1.0));
      float tiefe = clamp(vT * 2.2, 0.0, 3.0);
      vec3 flach = mix(uHell * 1.1, vec3(0.16, 0.26, 0.2), (1.0 - smoothstep(0.0, 0.8, tiefe)) * 0.45); // am Ufer spiegelt sich dunkles Grün
      float durch = exp(-vT * 0.7); // Durchsicht nach Beer-Lambert: flach sieht man den Grund, tief wird das Wasser dunkel und undurchsichtig
      vec3 c = mix(mix(flach, uTief * (0.75 - 0.35 * (1.0 - durch)), smoothstep(0.0, 0.85, 1.0 - durch)), himmel, fr * 0.8);
      float sd = clamp(dot(R, uSonne), 0.0, 1.0); c += uSonneC * (pow(sd, 220.0) * 6.0 + pow(sd, 24.0) * 0.4);
      // Uferschaum: stehender Saum direkt am Ufer und eine Schaumkante, die mit den Wellen vor- und zurückläuft; aufgelöst in Blasen und Flecken
      float lap = 0.5 + 0.5 * sin(t * 1.1 + rausch(p * 0.35) * 6.28), kante = smoothstep(0.07, 0.0, abs(vT - (0.025 + 0.11 * lap) + (rausch(p * 2.0 + t * 0.1) - 0.5) * 0.05));
      float saum = smoothstep(0.07, 0.0, vT + (rausch(p * 3.0 + t * 0.15) - 0.5) * 0.04), blasen = smoothstep(0.32, 0.72, rausch(p * 9.0 + vec2(t * 0.2, -t * 0.15)) * 0.6 + rausch(p * 23.0 - t * 0.4) * 0.4);
      float sch = clamp((kante * (0.55 + 0.45 * lap) + saum * 0.8) * blasen * (0.7 + 0.3 * rausch(p * 1.3 + t * 0.05)), 0.0, 1.0);
      c = mix(c, vec3(0.92, 0.95, 0.92) * (0.5 + 0.5 * (1.0 - uNacht)), sch * 0.85);
      float lm = texture2D(uLicht, (vW.xz + ${WR.toFixed(1)}) / ${(2 * WR).toFixed(1)}).r; c += uLichtFarbe * lm * lm * uNacht * 0.35;
      float alpha = clamp(0.04 + (1.0 - durch) * 0.9 + fr * 0.26 + sch * 0.45, 0.0, 1.0);
      gl_FragColor = vec4(c, alpha);
    }`
});
/**
 * Lava: wandernde Strömung (verwirbeltes Rauschen), kochende Blasen (je 2,4-m-Zelle wächst eine Blase, wölbt sich und platzt mit einem Blitz),
 * glühende Risse; am Rand (aTiefe → 0) kühlt sie zu dunkler Kruste ab und blendet aus. Gleiche Rechnung in knoten.ts.
 */
const lavaGL = () => new THREE.ShaderMaterial({
  uniforms: { uZeit: ZEIT }, vertexShader: WVS, transparent: true, depthWrite: false,
  fragmentShader: `uniform float uZeit; varying vec3 vW; varying float vT; ${NOISE_GLSL}
    float zellen(vec2 p, float t) { vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = h2(i + g);
        o = 0.5 + 0.4 * sin(t * 0.35 + 6.2831 * o); float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      return d2 - d1; }
    void main(){
      float t = uZeit; vec2 p = vW.xz * 0.5;
      vec2 fl = vec2(fbm(p * 0.5 + vec2(t * 0.05, 0.0)), fbm(p * 0.5 + vec2(3.7, -t * 0.04)));
      vec2 q = p * 0.9 + fl * 1.6;
      float riss = zellen(q * 1.3, t * 1.4), adern = fbm(q * 2.2 + t * 0.2);
      float see = smoothstep(0.5, 0.68, fbm(q * 0.7 + vec2(t * 0.05, -t * 0.04)));
      float hitze = max(max(smoothstep(0.42, 0.04, riss), see * 0.9), smoothstep(0.64, 0.9, adern) * 0.6);
      vec2 bg = vW.xz / 2.4, bi = floor(bg), bf = fract(bg), bh = h2(bi); float ph = fract(t * (0.16 + 0.2 * bh.x) + bh.y * 7.0);
      vec2 bc = 0.3 + 0.4 * h2(bi + 7.0); float bd = length(bf - bc), br = 0.04 + ph * 0.28;
      float blase = smoothstep(br, br - 0.05, bd) * smoothstep(br - 0.12, br - 0.04, bd) * (1.0 - ph * 0.5) + smoothstep(0.14, 0.0, bd) * smoothstep(0.8, 0.94, ph) * (1.0 - smoothstep(0.94, 1.0, ph)) * 1.4;
      hitze = clamp(max(hitze, blase), 0.0, 1.0) * (0.85 + 0.15 * sin(t * 2.2 + adern * 8.0 + p.x * 1.7));
      hitze *= smoothstep(0.03, 0.8, vT);
      vec3 kruste = mix(vec3(0.07, 0.02, 0.015), vec3(0.22, 0.05, 0.02), fbm(q * 4.0)) + vec3(0.35, 0.06, 0.0) * smoothstep(0.7, 0.2, riss) * 0.6 * smoothstep(0.1, 0.7, vT);
      vec3 glut = mix(vec3(0.75, 0.10, 0.02), vec3(1.0, 0.38, 0.05), smoothstep(0.25, 0.65, hitze));
      glut = mix(glut, vec3(1.0, 0.72, 0.22), smoothstep(0.72, 0.95, hitze));
      glut = mix(glut, vec3(1.0, 0.95, 0.75), smoothstep(0.97, 1.0, hitze));
      vec3 c = mix(kruste * 1.4, glut * 1.7, smoothstep(0.12, 0.45, hitze)) + vec3(0.15, 0.03, 0.0) * smoothstep(0.1, 0.6, vT);
      gl_FragColor = vec4(c, smoothstep(0.02, 0.3, vT));
    }`
});
/** Dampf über der Lava: zwei durchscheinende Schichten mit aufsteigendem, verwirbeltem Rauschen (lage 0 = unten, 1 = oben) */
const dampfGL = (lage: number) => new THREE.ShaderMaterial({
  uniforms: { uZeit: ZEIT, uLage: { value: lage } }, vertexShader: WVS, transparent: true, depthWrite: false,
  fragmentShader: `uniform float uZeit, uLage; varying vec3 vW; varying float vT; ${NOISE_GLSL}
    void main(){
      float t = uZeit; vec2 p = vW.xz * 0.3 + vec2(t * 0.04, t * 0.03) + uLage * 5.0;
      vec2 w = vec2(fbm3(p + vec2(0.0, -t * 0.12)), fbm3(p + vec2(4.0, t * 0.1)));
      float n = fbm3(p * 1.3 + w * 1.5 + vec2(0.0, -t * 0.2));
      float a = smoothstep(0.38, 0.78, n) * smoothstep(-0.2, 0.5, vT) * 0.3 * (1.0 - uLage * 0.4);
      vec3 c = mix(vec3(0.62, 0.58, 0.56), vec3(1.0, 0.6, 0.3), 0.3 * (1.0 - uLage));
      gl_FragColor = vec4(c, a);
    }`
});
export let WASSER: THREE.Material = wasserGL(), LAVA: THREE.Material = lavaGL();
/** nach dem Umschalten auf WebGPU die festen Materialien neu anlegen */
export function materialienNeu(): void { SOLID = FABRIK.licht({ vertexColors: true, roughness: 0.86, metalness: 0.02 }); WASSER = FABRIK.wasser(); LAVA = FABRIK.lava(); }
const himmelGL = (u: Parameters<typeof FABRIK.himmel>[0]) => new THREE.ShaderMaterial({
  uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 uTop, uBot, uFog; varying vec3 vD; void main(){ float h = vD.y; vec3 c = h > 0.0 ? mix(uBot, uTop, smoothstep(0.0, 0.55, h)) : mix(uBot, uFog, smoothstep(0.0, 0.25, -h)); gl_FragColor = vec4(c, 1.0); }'
});
const nebelGL = (u: NebelU, lage: number, zahl: number) => new THREE.ShaderMaterial({
  uniforms: { ...u, uLage: { value: lage }, uZahl: { value: zahl } },
  vertexShader: `attribute float aLand; uniform float uZeit; varying float vLand, vGross; varying vec3 vW; ${NOISE_GLSL}
    void main(){ vLand = aLand; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
      vGross = aLand > 0.0 ? fbm(w.xz * 0.0065 + vec2(uZeit * 0.006, -uZeit * 0.004)) : 0.0;
      gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uZeit, uDichte, uLage, uZahl, uDunst; uniform vec3 uFarbe; uniform sampler2D uMaske; varying float vLand, vGross; varying vec3 vW; ${NOISE_GLSL}
    void main(){
      if (vLand < 0.01) discard;
      float frei = smoothstep(0.2, 0.8, texture2D(uMaske, (vW.xz + ${WR.toFixed(1)}) / ${(2 * WR).toFixed(1)}).r);
      if (frei > 0.995 && uDunst < 0.01) discard;
      vec2 p = vW.xz * 0.03 + vec2(uZeit * 0.012 * (1.0 + uLage * 0.3), uZeit * 0.007) + uLage * 3.7;
      float n = fbm3(p);
      float wechsel = mix(0.4, 1.25, smoothstep(0.32, 0.72, vGross)) * (0.88 + 0.12 * sin(uZeit * 0.21 + vGross * 9.0));
      float dunst = frei * uDunst * smoothstep(0.38, 0.72, vGross) * (0.6 + 0.8 * n); // Schwaden über Erkundetem
      float a = uDichte * (0.45 + 0.9 * n) * wechsel * ((1.0 - frei) + dunst) * vLand * (1.0 - uLage * 0.06);
      a = 1.0 - pow(1.0 - clamp(a, 0.0, 0.98), uZahl);
      if (a < 0.01) discard;
      gl_FragColor = vec4(uFarbe * (0.9 + 0.18 * n), a);
    }`,
  transparent: true, depthWrite: false
});
const wegGL = (u: Parameters<typeof FABRIK.wegLeuchten>[0]) => new THREE.ShaderMaterial({
  uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'attribute float aPhase; varying float vP; void main(){ vP = aPhase; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform float uZeit, uStaerke; varying float vP; void main(){ float a = 0.5 + 0.5 * sin(vP * 0.9 - uZeit * 5.0); a = smoothstep(0.3, 1.0, a); gl_FragColor = vec4(vec3(1.0, 0.45, 0.25) * 1.6, a * uStaerke); }'
});
const kegelGL = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'varying float vZ; void main(){ vZ = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying float vZ; void main(){ float a = (1.0 - clamp(vZ, 0.0, 1.0)) * 0.05; gl_FragColor = vec4(1.0, 0.9, 0.65, a); }'
});
export function becken(zellen: Float32Array, mat: THREE.Material): THREE.Mesh {
  const p: number[] = [], idx: number[] = [], tiefe: number[] = [];
  for (let k = 0; k < zellen.length; k += 3) {
    const x = zellen[k], y = zellen[k + 1], z = zellen[k + 2], b = p.length / 3;
    p.push(x, y, z, x + 1, y, z, x + 1, y, z + 1, x, y, z + 1); idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    for (const [dx, dz] of [[0, 0], [1, 0], [1, 1], [0, 1]]) tiefe.push(Math.max(0, y - bodenHoehe(x + dx, z + dz))); // Wassertiefe unter dem Spiegel (Ufer: 0)
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('aTiefe', new THREE.Float32BufferAttribute(tiefe, 1)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 4; return m;
}

// ================= Tag und Nacht =================
export interface Stimmung { top: string; bot: string; fog: string; sun: string; sunI: number; sunP: [number, number, number]; hemiS: string; hemiG: string; hemiI: number; exp: number; glow: number; lamp: number; tint: string; bloom: number; wasser: [string, string, string]; nebel: string; dunst: number }
export const TAG: Stimmung = { top: '#3c5c8f', bot: '#f2bf86', fog: '#e7b48a', sun: '#ffd8a0', sunI: 5.4, sunP: [-50, 34, 34], hemiS: '#a6bbea', hemiG: '#80613c', hemiI: 1.9, exp: 1.36, glow: 0.62, lamp: 0.3, tint: '#ffe2c0', bloom: 0.34, wasser: ['#2a6478', '#6fa8b0', '#fff1c8'], nebel: '#f4e6cc', dunst: 0 };
export const NACHT: Stimmung = { top: '#060b1e', bot: '#24386a', fog: '#1b2a52', sun: '#9db4ff', sunI: 1.7, sunP: [44, 58, -24], hemiS: '#5a73b8', hemiG: '#241c3c', hemiI: 0.85, exp: 1.25, glow: 0.7, lamp: 0.8, tint: '#c8d6ff', bloom: 0.28, wasser: ['#0b1a33', '#21466e', '#9db4ff'], nebel: '#55607e', dunst: 0 };
const c1 = new THREE.Color(), c2 = new THREE.Color();
const mixC = (a: string, b: string, t: number, out: THREE.Color) => out.copy(c1.set(a)).lerp(c2.set(b), t);

export class Himmel {
  readonly mesh: THREE.Mesh;
  private u = { uTop: { value: new THREE.Color() }, uBot: { value: new THREE.Color() }, uFog: { value: new THREE.Color() } };
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(2500, 24, 12), FABRIK.himmel(this.u));
    this.mesh.renderOrder = -100; this.mesh.frustumCulled = false;
  }
  setze(top: THREE.Color, bot: THREE.Color, fog: THREE.Color) { this.u.uTop.value.copy(top); this.u.uBot.value.copy(bot); this.u.uFog.value.copy(fog); }
}

/** Textur eines Lichtstrahls: weich nach oben und unten, an den Rändern ausgeblendet, längs fein gestreift */
function strahlTex(): THREE.CanvasTexture {
  const W = 128, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d')!, img = c.createImageData(W, H);
  const glatt = (a: number, b: number, t: number) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = 1 - y / (H - 1), u = x / (W - 1), quer = glatt(0, 0.5, 1 - Math.abs(2 * u - 1)), laengs = glatt(0, 0.34, t) * (1 - glatt(0.5, 1, t));
    const streif = 0.55 + 0.25 * (Math.sin(u * 61 + Math.sin(u * 17) * 2.3) * 0.5 + 0.5) + 0.2 * (Math.sin(u * 23 + 1.7) * 0.5 + 0.5);
    const a = quer * quer * laengs * streif, o = (y * W + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.round(255 * a);
  }
  c.putImageData(img, 0, 0); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
/**
 * Sonnenstrahlen durchs Laub: wenige lange, weiche Lichtbahnen, an der Welt verankert (Raster 36 m um den Blickpunkt), ein- und ausgeblendet.
 * Gewöhnliche Standardmaterialien (Additiv), laufen daher bei WebGL und WebGPU; nur ein Hauch, die Wirkung kommt vom Bloom.
 */
export class Lichtstrahlen {
  readonly gruppe = new THREE.Group();
  private slots: { grp: THREE.Group; mat: THREE.MeshBasicMaterial }[] = [];
  private static readonly Z = 36;
  constructor() {
    const tex = strahlTex(), geo = new THREE.PlaneGeometry(1, 1); this.gruppe.renderOrder = 5;
    for (let k = 0; k < 16; k++) {
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#ffe0aa', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
      const grp = new THREE.Group(), a = new THREE.Mesh(geo, mat), b = new THREE.Mesh(geo, mat); b.rotation.y = Math.PI / 2; a.renderOrder = b.renderOrder = 5; a.frustumCulled = b.frustumCulled = false;
      grp.add(a, b); grp.visible = false; this.gruppe.add(grp); this.slots.push({ grp, mat });
    }
  }
  /** sonne: Einheitsvektor zur Sonne; nacht 0…1 */
  update(ziel: THREE.Vector3, sonne: THREE.Vector3, nacht: number, zeit: number): void {
    const Z = Lichtstrahlen.Z, gx0 = Math.floor(ziel.x / Z), gz0 = Math.floor(ziel.z / Z), tag = Math.pow(1 - Math.min(1, nacht * 1.3), 2), st = tag * 0.08 + nacht * 0.02;
    const x = new THREE.Vector3(-sonne.z, 0, sonne.x).normalize(), z = new THREE.Vector3().crossVectors(x, sonne), m = new THREE.Matrix4().makeBasis(x, sonne, z), q = new THREE.Quaternion().setFromRotationMatrix(m);
    const farbe = new THREE.Color().set('#ffe0aa').lerp(new THREE.Color('#9db4ff'), Math.min(1, nacht * 1.4));
    for (let a = -2; a < 2; a++) for (let b = -2; b < 2; b++) {
      const gx = gx0 + a, gz = gz0 + b, slot = this.slots[(((gx % 4) + 4) % 4) * 4 + (((gz % 4) + 4) % 4)], h1 = rz(gx, gz, 1, 71), h2 = rz(gx, gz, 2, 71), h3 = rz(gx, gz, 3, 71), h4 = rz(gx, gz, 4, 71), h5 = rz(gx, gz, 5, 71);
      const px = (gx + 0.15 + 0.7 * h2) * Z, pz = (gz + 0.15 + 0.7 * h3) * Z, d = Math.hypot(px - ziel.x, pz - ziel.z), f = 1 - Math.min(1, Math.max(0, (d - 50) / 45));
      const o = h1 < 0.6 ? st * f * (0.7 + 0.3 * Math.sin(zeit * 0.22 + h5 * 20)) * (0.6 + 0.8 * h4) : 0;
      slot.mat.opacity = o; slot.mat.color.copy(farbe); slot.grp.visible = o > 0.002; if (!slot.grp.visible) continue;
      const breite = 5 + 8 * h4, laenge = 70 + 40 * h5, y0 = bodenHoehe(px, pz) - 4;
      slot.grp.position.set(px + sonne.x * (laenge / 2 - 4), y0 + sonne.y * (laenge / 2 - 4), pz + sonne.z * (laenge / 2 - 4)); slot.grp.quaternion.copy(q);
      slot.grp.children[0].scale.set(breite, laenge, 1); slot.grp.children[1].scale.set(breite, laenge, 1);
    }
  }
}

/** Licht der Szene; folgt der Kamera, damit die Schatten scharf bleiben */
export class Beleuchtung {
  sun = new THREE.DirectionalLight('#fff', 3); hemi = new THREE.HemisphereLight('#fff', '#000', 1); front = new THREE.DirectionalLight('#fff', 0.35);
  himmel = new Himmel(); fog = new THREE.Fog('#e7b48a', 200, 520);
  private richtung = new THREE.Vector3(1, 1, 1);
  private tmp = { top: new THREE.Color(), bot: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color(), hs: new THREE.Color(), hg: new THREE.Color() };
  werte = { exp: 1, bloom: 0.3, tint: new THREE.Color(), nebel: new THREE.Color(), dunst: 0 };
  strahlen = new Lichtstrahlen(); private nachtD = 0;
  constructor(scene: THREE.Scene, ausdehnung = 60) {
    const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(3072, 3072);
    Object.assign(s.shadow.camera, { left: -ausdehnung, right: ausdehnung, top: ausdehnung, bottom: -ausdehnung, near: 80, far: 240 }); // nur ±80 m um den Blickpunkt entlang des Lichts: weniger Kacheln im Schattenbild
    s.shadow.bias = -0.0005; s.shadow.normalBias = 0.04; s.shadow.radius = 5;
    this.front.position.set(30, 40, 60);
    scene.add(s, s.target, this.hemi, this.front, this.himmel.mesh, this.strahlen.gruppe);
    scene.fog = this.fog;
  }
  /** d: 0 = Tag, 1 = Nacht */
  setze(d: number): void {
    const t = this.tmp, A = TAG, N = NACHT;
    mixC(A.top, N.top, d, t.top); mixC(A.bot, N.bot, d, t.bot); mixC(A.fog, N.fog, d, t.fog);
    this.himmel.setze(t.top, t.bot, t.fog); this.fog.color.copy(t.fog);
    mixC(A.sun, N.sun, d, this.sun.color); this.sun.intensity = A.sunI + (N.sunI - A.sunI) * d;
    this.richtung.set(A.sunP[0] + (N.sunP[0] - A.sunP[0]) * d, A.sunP[1] + (N.sunP[1] - A.sunP[1]) * d, A.sunP[2] + (N.sunP[2] - A.sunP[2]) * d).normalize();
    mixC(A.hemiS, N.hemiS, d, this.hemi.color); mixC(A.hemiG, N.hemiG, d, this.hemi.groundColor); this.hemi.intensity = A.hemiI + (N.hemiI - A.hemiI) * d;
    this.front.intensity = 0.12 - 0.06 * d;
    GLOW.color.setScalar(A.glow + (N.glow - A.glow) * d); LAMP.color.setScalar(A.lamp + (N.lamp - A.lamp) * d);
    mixC(A.wasser[0], N.wasser[0], d, WASSER_U.uTief.value); mixC(A.wasser[1], N.wasser[1], d, WASSER_U.uHell.value); mixC(A.wasser[2], N.wasser[2], d, WASSER_U.uFunkeln.value);
    LICHT_U.uNacht.value = Math.max(0, (d - 0.25) / 0.75);
    this.werte.exp = A.exp + (N.exp - A.exp) * d; this.werte.bloom = A.bloom + (N.bloom - A.bloom) * d;
    mixC(A.tint, N.tint, d, this.werte.tint); mixC(A.nebel, N.nebel, d, this.werte.nebel); this.werte.dunst = A.dunst + (N.dunst - A.dunst) * d; this.nachtD = d;
  }
  folge(p: THREE.Vector3, cam: THREE.Camera): void {
    this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(this.richtung, 160);
    this.himmel.mesh.position.copy(cam.position); LICHT_U.uSonne.value.copy(this.richtung); LICHT_U.uSonneC.value.copy(this.sun.color).multiplyScalar(Math.min(1.2, this.sun.intensity / 5.4) * (1 - 0.5 * this.nachtD));
    this.strahlen.update(p, this.richtung, this.nachtD, ZEIT.value);
  }
}

// ================= Nachbearbeitung wie im Grafik-Zweig von overBOOM =================
// Ablauf: Szene → Bloom → Tilt-Shift waagrecht → Abschluss (Tilt-Shift senkrecht, Farbstimmung, Vignette, Tonwerte, sRGB) in einem Durchgang
const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const TILT_GLSL = `float tiltR(vec2 uv, float st, vec2 res) { return smoothstep(0.36, 1.0, abs(uv.y - 0.5) * 2.0) * st * res.y / 330.0; }
  vec3 tiltBlur(sampler2D t, vec2 uv, vec2 st) { vec3 c = vec3(0.0); float ws = 0.0;
    for (int i = -4; i <= 4; i++) { float w = exp(-float(i * i) / 6.0); c += texture2D(t, uv + st * float(i)).rgb * w; ws += w; } return c / ws; }`;
const TILT = () => new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uStaerke: { value: 0.7 } },
  vertexShader: QUAD_VS,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uStaerke; varying vec2 vUv; ${TILT_GLSL}
    void main(){ float r = tiltR(vUv, uStaerke, uRes); gl_FragColor = vec4(r < 0.05 ? texture2D(tDiffuse, vUv).rgb : tiltBlur(tDiffuse, vUv, vec2(r, 0.0) / uRes), 1.0); }`
});
const ABSCHLUSS = () => new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uStaerke: { value: 0.7 }, uTint: { value: new THREE.Color('#ffd9a8') }, uBelichtung: { value: 1 } },
  vertexShader: QUAD_VS, toneMapped: false,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uStaerke, uBelichtung; uniform vec3 uTint; varying vec2 vUv; ${TILT_GLSL}
    vec3 rrt(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
    vec3 aces(vec3 c) {
      const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
      const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
      c = 0.18 * pow(max(c, vec3(0.0)) / 0.18, vec3(1.04)) + vec3(0.016, 0.018, 0.026); // sanfter Kontrast um das mittlere Grau, dazu ein Aufheller (Umgebungslicht) in den Tiefen
      c *= uBelichtung / 0.6; return clamp(O * rrt(I * c), 0.0, 1.0); }
    vec3 srgb(vec3 c) { return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
    void main(){
      float r = tiltR(vUv, uStaerke, uRes);
      vec3 c = r < 0.05 ? texture2D(tDiffuse, vUv).rgb : tiltBlur(tDiffuse, vUv, vec2(0.0, r) / uRes);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(c, c * uTint, smoothstep(0.3, 1.0, l) * 0.35);
      c = mix(c, c * vec3(0.78, 0.92, 1.16), (1.0 - smoothstep(0.0, 0.45, l)) * 0.5);
      c = mix(vec3(l), c, 0.96); vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.85;
      gl_FragColor = vec4(srgb(aces(max(c, 0.0))), 1.0); }`
});
export class Nachbearbeitung implements Post {
  comp: EffectComposer; private bloom: UnrealBloomPass; private tiltH: ShaderPass; private ende: ShaderPass; private tiltStaerke: number;
  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, tilt = 0.5) {
    this.tiltStaerke = tilt;
    // Mehrfachabtastung (MSAA) auch im Nachbearbeitungsziel, sonst gibt es keine Kantenglättung (Blattränder, Halme, Zäune)
    this.comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 }));
    this.comp.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(16, 16), 0.3, 0.75, 0.85); this.comp.addPass(this.bloom);
    this.tiltH = new ShaderPass(TILT()); this.tiltH.uniforms.uStaerke.value = tilt; this.comp.addPass(this.tiltH);
    this.ende = new ShaderPass(ABSCHLUSS()); this.ende.uniforms.uStaerke.value = tilt; this.comp.addPass(this.ende);
  }
  /** Tilt-Shift an oder aus (mittlere Grafikstufe ohne) */
  set tilt(an: boolean) { this.tiltH.enabled = an; this.ende.uniforms.uStaerke.value = an ? this.tiltStaerke : 0; }
  groesse(w: number, h: number): void {
    const pr = this.renderer.getPixelRatio();
    this.comp.setPixelRatio(pr); this.comp.setSize(w, h); this.bloom.resolution.set(w * pr, h * pr);
    this.tiltH.uniforms.uRes.value.set(w * pr, h * pr); this.ende.uniforms.uRes.value.set(w * pr, h * pr);
  }
  setze(b: Beleuchtung): void { this.bloom.strength = b.werte.bloom; this.ende.uniforms.uTint.value.copy(b.werte.tint); this.ende.uniforms.uBelichtung.value = b.werte.exp; this.renderer.toneMappingExposure = b.werte.exp; }
  render(): void { this.comp.render(); }
}
function webglRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
  return r;
}
export type Darstellung = 'auto' | 'webgpu' | 'webgl';
const RUECKFALL = 'runeboom-webgl-rueckfall';
/**
 * Zeichner anlegen: WebGPU, wenn gewünscht und vom Gerät unterstützt, sonst WebGL.
 * Bei WebGPU werden alle eigenen Materialien auf Knoten umgestellt (knoten.ts, erst dann geladen).
 */
export async function neuerRenderer(canvas: HTMLCanvasElement, wunsch: Darstellung = 'auto', beiVerlust?: () => void): Promise<{ renderer: THREE.WebGLRenderer; weg: 'WebGPU' | 'WebGL' }> {
  let rueckfall = false; try { rueckfall = sessionStorage.getItem(RUECKFALL) === '1'; } catch { /* */ }
  if (rueckfall && wunsch !== 'webgpu') wunsch = 'webgl';
  const nav = navigator as Navigator & { gpu?: { requestAdapter(o?: object): Promise<unknown> } };
  if ((wunsch as string) === 'knoten-webgl') { // nur für Tests: Knoten-Materialien über WebGL zeichnen
    const k = await import('./knoten.ts'); return { renderer: await k.webgpuRenderer(canvas, true), weg: 'WebGPU' };
  }
  if (wunsch !== 'webgl' && nav.gpu) {
    try {
      const adapter = await nav.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (adapter) {
        const k = await import('./knoten.ts');
        // geht das Gerät verloren (Treiber, Ruhezustand), einmal mit WebGL neu starten
        const r = await k.webgpuRenderer(canvas, false, () => { try { sessionStorage.setItem(RUECKFALL, '1'); } catch { /* */ } beiVerlust?.(); location.reload(); });
        if (r) return { renderer: r, weg: 'WebGPU' };
      }
    } catch (e) { console.warn('WebGPU nicht verfügbar, nehme WebGL', e); }
  }
  return { renderer: webglRenderer(canvas), weg: 'WebGL' };
}

/** Fassung eines Fabrik-Materials für den Welt-Bewuchs (bewuchs.ts): uebInst 1 = nahe Fassung, 2 = ferne Fassung (Überblendung je Instanz über aUeb),
 *  schrumpf = kleine Dinge schrumpfen in der Ferne (aInst); null bei fremden Materialien */
const INST_CACHE = new Map<string, THREE.Material>();
export function instFassung(mat: THREE.Material, uebInst: 0 | 1 | 2, schrumpf: boolean | number, morph = false): THREE.Material | null {
  const f = mat.userData.fabrik as { p: THREE.MeshStandardMaterialParameters; a: [number, THREE.Texture | undefined, number, number, WindWerte | 0, boolean, boolean] } | undefined; if (!f) return null;
  const k = mat.uuid + '/' + uebInst + (schrumpf ? 's' + +schrumpf : '') + (morph ? 'm' : ''); let m = INST_CACHE.get(k); // schrumpf: Anteil von SCHRUMPF_MAX (true = 1)
  if (!m) { const p = { ...f.p, userData: { ...(f.p.userData ?? {}), uebInst, schrumpf, morph } }; m = FABRIK.licht(p, ...f.a); INST_CACHE.set(k, m); }
  return m;
}
/** Fassung eines Fabrik-Materials für die Überblendung (Kanal 0–3, ein- oder ausblenden); null bei fremden Materialien */
const UEB_CACHE = new Map<string, THREE.Material>();
export function uebFassung(mat: THREE.Material, kanal: number, aus: boolean): THREE.Material | null {
  const f = mat.userData.fabrik as { p: THREE.MeshStandardMaterialParameters; a: [number, THREE.Texture | undefined, number, number, WindWerte | 0, boolean, boolean] } | undefined; if (!f) return null;
  const k = mat.uuid + '/' + kanal + (aus ? 'a' : 'e'); let m = UEB_CACHE.get(k);
  if (!m) { m = FABRIK.licht(f.p, ...f.a, (aus ? 5 : 1) + kanal); m.userData.uebVon = mat; UEB_CACHE.set(k, m); }
  return m;
}
