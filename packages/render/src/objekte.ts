import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { GEBAEUDE, trockenerWeg, trocken, spalte, deko, Spiel, type Geb, type GebTyp, type GegTyp, type Ereignis, type Res, bodenHoehe as hoehe } from '@runeboom/core';
import { Grid, meshVoxels } from './voxel.ts';
import { geometrie, gridZuGruppe, SOLID, GLOW, LAMP, weg, ZEIT, FABRIK } from './grafik.ts';
import {
  hauptgebaeude, werkstatt, turmHolz, turmAlchemie, leuchtFackel, leuchtFeuer, haus, holzstapel, steinbruch, kristallmine, mauerStueck,
  moorwicht, wolf, troll, drachling, nebelrochen, figur8, turmUhrwerk, turmKristall,
  turmSchuetzen, turmKanone, turmBlitz, lichtFeuerKlein, lichtSpiegelKlein, lichtKristallKlein, turmFusion, ruine, trollPanzer, drachenFeuer,
  wohnhaus, bauernhof, fischerhuette, stufenSchmuck, mauerSchaden, burg, aschegeist, steinwerfer, schamane, schildwaechter, rissfuerst,
  VOLK_FARBEN, geruest, aussenposten, erzmine, saegewerk, schmelze, schleiferei, tor, falle, siegelstein, wunder, turmZeitalter5,
  grossbau,
} from './modelle.ts';
import { RISSE } from '@runeboom/core';
import { rng, type Ruine } from '@runeboom/core';
import { glatteBurg, glatteWachturm, glatteHaus, glatterHof, glatteFischerhuette, glatterHolzfaeller, glatterSteinbruch, glatteKristallmine, glatteErzmine, glatteSaegewerk, glatteWerkstatt, glatteSchmelze, glatteSchleiferei, glatteMauer, glatterTor, glatterAussenposten, glatterSchuetzenturm, glatterFeuertopf, glatterFackelmast, glatterRepetierer, glatterKanone, glatteLeuchtfeuer, glatterLaser, glatteBlitzspule, glatterScheinwerfer, glatteKristallfeuer, glatterBrandturm, glatterLeuchtpfeil, glatterDoppelturm, glatterGlutmoerser, glatterAetherbogen, glatteSternkanone, glatteLichtsaeule, glatterSonnenstrahl, glatterPlasmawerfer, glatterSturmturm, glatteLavaschleuder, glatterSchlackengrund, glatterFeuerschlund, glatteSamenschleuder, glatterWurzelkreis, glatteSonnenbluete, glatteBoeenkanone, glatteSturmauge, glatteDonnerglocke, WUNDER_BAU, glatteDornen, glatterOelgraben, glatteSprengfalle, glatterSiegelstein, glatteRuine, baustelle, GLATT } from './glatt.ts';
import { Sockelrand } from './sockel.ts';
import { Dampf, type Quelle } from './dampf.ts';
import { GlattSchar, glatteWesen, glatterMensch, type WesenArt, type MenschOpt } from './wesen.ts';
import { personTeile } from './leute.ts';
import { tierTeile, tiereBereit } from './tiere.ts';

// ---------- Modelle der Gebäude (halbe Voxel, Mitte bei 0) ----------
const modellCache = new Map<string, THREE.Group>();
/** schicht 1–5: Gebäude im Bau, nur die unteren Schichten stehen, dazu ein Gerüst */
/** Voxel eines Wesens (für die Skizzen im Bestand der Bausteine) */
export function wesenGrid(typ: GegTyp): Grid {
  const g = new Grid();
  const F: Record<GegTyp, () => void> = { moorwicht: () => moorwicht(g, 0, 0, 0, 0), wolf: () => wolf(g, 0, 0, 0, 0), troll: () => troll(g, 0, 0, 0, 0), drachling: () => drachling(g), rochen: () => nebelrochen(g),
    aschegeist: () => aschegeist(g), steinwerfer: () => steinwerfer(g), schamane: () => schamane(g), schildwaechter: () => schildwaechter(g), rissfuerst: () => rissfuerst(g) };
  F[typ]?.(); return g;
}
/** Voxel eines Gebäudes (halbe Voxel, Mitte bei 0), auch für die Erfinderskizzen */
/** Farbe der Dauerstrahlen: Laser kühl, Feuerschlund Flamme, Sonnenblüte Sonnenlicht */
const STRAHL_FARBE: Partial<Record<GebTyp, THREE.Color>> = { laser: new THREE.Color('#9ff4ff'), feuerschlund: new THREE.Color('#ff8a2a'), sonnenbluete: new THREE.Color('#ffe27a') };
export function gebGrid(typ: GebTyp, stahl = false, zweigId?: string, stufe = 1, schaden = 0, volk = ''): Grid {
  const zw = GEBAEUDE[typ].zweige?.findIndex((z) => z.id === zweigId) ?? -1;
  const g = new Grid(), def = GEBAEUDE[typ];
    Grid.tausch = VOLK_FARBEN[volk] || null;
    if (def.wunder) wunder(g, typ);
    if (def.grossbau) grossbau(g, typ, stufe);
    if (def.zeitalter === 5) turmZeitalter5(g, typ);
    if (typ === 'aussenposten') aussenposten(g);
    if (typ === 'erzmine') erzmine(g);
    if (typ === 'saegewerk') saegewerk(g);
    if (typ === 'schmelze') schmelze(g);
    if (typ === 'schleiferei') schleiferei(g);
    if (typ === 'tor') tor(g, stahl);
    if (def.falle) falle(g, def.falle);
    if (typ === 'siegel') siegelstein(g);
    if (typ === 'haupt') burg(g, stufe);
    if (typ === 'haus') wohnhaus(g, stufe);
    if (typ === 'hof') bauernhof(g, stufe);
    if (typ === 'fischer') fischerhuette(g, stufe);
    if (typ === 'schuetzenturm') turmSchuetzen(g, 0, 0, 0, zw);
    if (typ === 'repetierer') turmUhrwerk(g, 0, 0, 0);
    if (typ === 'laser') turmKristall(g, 0, 0, 0);
    if (typ === 'kanone') turmKanone(g, 0, 0, 0, zw);
    if (typ === 'blitzspule') turmBlitz(g, 0, 0, 0, zw);
    if (typ === 'scheinwerfer') lichtSpiegelKlein(g, 0, 0, 0);
    if (typ === 'kristallfeuer') lichtKristallKlein(g, 0, 0, 0);
    if (GEBAEUDE[typ].fusion) turmFusion(g, typ);
    if (typ === 'werkstatt') werkstatt(g, 0, 0, 0, 0);
    if (typ === 'wachturm') turmHolz(g, 0, 0, 0);
    if (typ === 'feuertopf') turmAlchemie(g, 0, 0, 0);
    if (typ === 'fackel') leuchtFackel(g, 0, 0, 0);
    if (typ === 'leuchtfeuer') lichtFeuerKlein(g, 0, 0, 0);
    if (typ === 'holz') { haus(g, 0, 0, -0.5, 0, '#cdb894', '#7a3426'); holzstapel(g, -4, 0, -6); }
    if (typ === 'stein') steinbruch(g, 0, 0, 0);
    if (typ === 'kristall') kristallmine(g, 0, 0, 0);
    if (typ === 'mauer') { mauerStueck(g, 0, 0, 0, stahl); mauerSchaden(g, schaden); }
    if (typ !== 'haupt' && typ !== 'mauer' && typ !== 'haus' && typ !== 'hof' && typ !== 'fischer' && !def.wunder && !def.falle && typ !== 'tor' && typ !== 'siegel') stufenSchmuck(g, def.w, def.d, stufe);
    Grid.tausch = null;
  return g;
}
const GLATT_VAR = new Set<string>(['haus', 'hof', 'fischer', 'holz', 'stein', 'kristall', 'erzmine', 'saegewerk', 'werkstatt', 'schmelze', 'schleiferei', 'mauer', 'tor', 'aussenposten', 'dornenfeld']);
/** Foto-Look-Modell eines Gebäudes (null: noch Voxel) */
function glattModell(typ: GebTyp, stahl: boolean, zw: number, stufe: number, schaden: number, volk: string, variante: number): THREE.Group | null {
  if (!GLATT.an) return null;
  if (typ === 'haupt') return glatteBurg(stufe);
  if (typ === 'wachturm') return glatteWachturm(stufe, volk);
  if (typ === 'haus') return glatteHaus(stufe, volk, variante);
  if (typ === 'hof') return glatterHof(stufe, volk, variante);
  if (typ === 'fischer') return glatteFischerhuette(stufe, volk, variante);
  if (typ === 'holz') return glatterHolzfaeller(stufe, volk, variante);
  if (typ === 'stein') return glatterSteinbruch(stufe, volk, variante);
  if (typ === 'kristall') return glatteKristallmine(stufe, volk, variante);
  if (typ === 'erzmine') return glatteErzmine(stufe, volk, variante);
  if (typ === 'saegewerk') return glatteSaegewerk(stufe, volk, variante);
  if (typ === 'werkstatt') return glatteWerkstatt(volk, variante);
  if (typ === 'schmelze') return glatteSchmelze(stufe, volk, variante);
  if (typ === 'schleiferei') return glatteSchleiferei(stufe, volk, variante);
  if (typ === 'mauer') return glatteMauer(stahl, schaden, variante);
  if (typ === 'tor') return glatterTor(stahl, variante);
  if (typ === 'aussenposten') return glatterAussenposten(volk, variante);
  if (typ === 'schuetzenturm') return glatterSchuetzenturm(stufe, zw, volk);
  if (typ === 'feuertopf') return glatterFeuertopf(stufe, zw, volk);
  if (typ === 'fackel') return glatterFackelmast(stufe, volk);
  if (typ === 'repetierer') return glatterRepetierer(stufe, zw, volk);
  if (typ === 'kanone') return glatterKanone(stufe, zw, volk);
  if (typ === 'leuchtfeuer') return glatteLeuchtfeuer(stufe, volk);
  if (typ === 'laser') return glatterLaser(stufe, zw, volk);
  if (typ === 'blitzspule') return glatteBlitzspule(stufe, zw, volk);
  if (typ === 'scheinwerfer') return glatterScheinwerfer(stufe, volk);
  if (typ === 'kristallfeuer') return glatteKristallfeuer(stufe, volk);
  if (typ === 'brandturm') return glatterBrandturm(stufe, volk);
  if (typ === 'leuchtpfeil') return glatterLeuchtpfeil(stufe, volk);
  if (typ === 'doppelturm') return glatterDoppelturm(stufe, volk);
  if (typ === 'glutmoerser') return glatterGlutmoerser(stufe, volk);
  if (typ === 'aetherbogen') return glatterAetherbogen(stufe, volk);
  if (typ === 'sternkanone') return glatteSternkanone(stufe, volk);
  if (typ === 'lichtsaeule') return glatteLichtsaeule(stufe, volk);
  if (typ === 'sonnenstrahl') return glatterSonnenstrahl(stufe, volk);
  if (typ === 'plasmawerfer') return glatterPlasmawerfer(stufe, volk);
  if (typ === 'sturmturm') return glatterSturmturm(stufe, volk);
  if (typ === 'lavaschleuder') return glatteLavaschleuder(stufe, volk);
  if (typ === 'schlackengrund') return glatterSchlackengrund(stufe, volk);
  if (typ === 'feuerschlund') return glatterFeuerschlund(stufe, volk);
  if (typ === 'dornenfeld') return glatteDornen(variante);
  if (typ === 'oelgraben') return glatterOelgraben();
  if (typ === 'sprengfalle') return glatteSprengfalle();
  if (typ === 'siegel') return glatterSiegelstein(true);
  if (typ === 'samenschleuder') return glatteSamenschleuder(stufe, volk);
  if (typ === 'wurzelkreis') return glatterWurzelkreis(stufe, volk);
  if (typ === 'sonnenbluete') return glatteSonnenbluete(stufe, volk);
  if (typ === 'boeenkanone') return glatteBoeenkanone(stufe, volk);
  if (typ === 'sturmauge') return glatteSturmauge(stufe, volk);
  if (typ === 'donnerglocke') return glatteDonnerglocke(stufe, volk);
  if (WUNDER_BAU[typ]) return WUNDER_BAU[typ]();
  return null;
}
function gebModell(typ: GebTyp, stahl: boolean, zweigId?: string, stufe = 1, schaden = 0, volk = '', schicht = 0, variante = 0): THREE.Group {
  const zw = GEBAEUDE[typ].zweige?.findIndex((z) => z.id === zweigId) ?? -1;
  const key = typ + (stahl ? '+' : '') + zw + '/' + stufe + '/' + schaden + '/' + volk + (schicht ? '/bau' + schicht : '') + (typ === 'haus' || GLATT_VAR.has(typ) ? '/v' + variante : '');
  let m = modellCache.get(key);
  if (!m) {
    const def = GEBAEUDE[typ], gl = glattModell(typ, stahl, zw, stufe, schaden, volk, variante);
    if (gl) m = schicht ? baustelle(gl, def.w, def.d, schicht) : gl;
    else {
      const g = gebGrid(typ, stahl, zweigId, stufe, schaden, volk);
      if (schicht) { // im Bau: oberhalb der Schicht nichts, ringsum ein Gerüst
        let hoch = 0; for (const v of g.m.values()) hoch = Math.max(hoch, v.y);
        const grenze = Math.ceil(((hoch + 1) * schicht) / 6) - 1;
        for (const [k, v] of g.m) if (v.y > grenze) g.m.delete(k);
        const gr = new Grid(); geruest(gr, def.w, def.d);
        for (const [k, v] of gr.m) if (!g.m.has(k) && v.y <= grenze + 3) g.m.set(k, v);
      }
      m = gridZuGruppe(g, 0.5);
    }
    modellCache.set(key, m);
  }
  return m;
}
export function gebMitte(g: { x: number; z: number; w: number; d: number }): [number, number] { return [g.x + g.w / 2, g.z + g.d / 2]; }
const LINIE_TYPEN = new Set<string>(['dornenfeld', 'oelgraben', 'sprengfalle', 'schlackengrund']);
const GEB_HOEHE: Partial<Record<GebTyp, number>> = { haupt: 23, werkstatt: 9, haus: 9, hof: 7, fischer: 7, aussenposten: 18, erzmine: 5, saegewerk: 6, schmelze: 9, schleiferei: 7, tor: 6, dornenfeld: 1, oelgraben: 1, sprengfalle: 1, siegel: 11,
  lavaschleuder: 11, schlackengrund: 5, feuerschlund: 14, samenschleuder: 11, wurzelkreis: 4, sonnenbluete: 13, boeenkanone: 9, sturmauge: 11, donnerglocke: 13, w_leuchtturm: 22, w_kornkammer: 11, w_sternwarte: 14, w_kolossus: 16, w_orgel: 14, w_runenschmiede: 12, w_sternenschild: 9, w_aetherquelle: 13, aetherbogen: 16, sonnenstrahl: 15, sternkanone: 14, plasmawerfer: 14, sturmturm: 16, lichtsaeule: 18, wachturm: 18, feuertopf: 14, fackel: 10, leuchtfeuer: 10, scheinwerfer: 11, kristallfeuer: 14, mauer: 6.5, holz: 8, stein: 7, kristall: 6,
  schuetzenturm: 16, repetierer: 18, laser: 20, kanone: 12, blitzspule: 15, brandturm: 19, leuchtpfeil: 21, doppelturm: 18, glutmoerser: 13 };
/** Höhe, aus der Strahlen und Blitze kommen */
function spitze(g: Geb): number { return g.y + (GEB_HOEHE[g.typ] || 10) - 1; }
/** Schrittlänge je Wesen (Blöcke je halbem Gangzyklus) */
const SCHRITT: Partial<Record<GegTyp, number>> = { moorwicht: 0.7, wolf: 1.3, troll: 1.6, steinwerfer: 1.8, schamane: 0.8, schildwaechter: 1.4, rissfuerst: 2.8 };
const WESEN_HOEHE: Record<GegTyp, number> = { moorwicht: 2.8, wolf: 3.1, troll: 5.6, drachling: 2.2, rochen: 1.6, aschegeist: 3, steinwerfer: 7, schamane: 4.4, schildwaechter: 6, rissfuerst: 16 };
/** Schadensstufe einer Mauer für das Modell */
const mauerStufe = (g: Geb) => (g.hp > g.max * 0.66 ? 0 : g.hp > g.max * 0.33 ? 1 : 2);

// ---------- Instanzen für viele gleiche Dinge, mit beweglichen Gliedern ----------
/** Glieder einer Figur: Beine und Arme schwingen um die X-Achse, Flügel um Z, Schwänze um Y */
type GliedArt = 'bein' | 'arm' | 'werkzeug' | 'fluegel' | 'schwanz';
interface Glied { art: GliedArt; seite: number; p: [number, number, number] }
/** ordnet jedem Voxel ein Glied zu (Index in der Liste, -1 = Rumpf) */
interface Bauplan { glieder: Glied[]; teil: (x: number, y: number, z: number) => number }
const B = (glieder: Glied[], teil: Bauplan['teil']): Bauplan => ({ glieder, teil });
/** Mensch (figur8): Beine unter der Hüfte, linker Arm, rechter Arm samt Werkzeug */
const MENSCH = B([
  { art: 'bein', seite: 1, p: [0, 6, 0] }, { art: 'bein', seite: -1, p: [0, 6, 0] },
  { art: 'arm', seite: -1, p: [0, 10.5, 0.5] }, { art: 'werkzeug', seite: 1, p: [0, 10.5, 0.5] }
], (x, y, z) => {
  if (y <= 5 && x !== 0 && (z <= 0 || y === 0) && Math.abs(x) <= 2) return x < 0 ? 0 : 1;
  if (z >= -1 && ((x === -3 && y >= 5 && y <= 10))) return 2;
  if (z >= -1 && ((x === 3 && y >= 5 && y <= 10) || x >= 4)) return 3;
  return -1;
});
/** Vierbeiner (Wolf): diagonaler Gang, Schwanz */
const WOLF = B([
  { art: 'bein', seite: 1, p: [0, 5, 5] }, { art: 'bein', seite: -1, p: [0, 5, 5] },
  { art: 'bein', seite: -1, p: [0, 5, -4] }, { art: 'bein', seite: 1, p: [0, 5, -4] },
  { art: 'schwanz', seite: 1, p: [0.5, 8.5, -7] }
], (x, y, z) => {
  if (y <= 4 && Math.abs(x) >= 2) return (z > 0 ? 0 : 2) + (x < 0 ? 0 : 1);
  if (z <= -8 && y >= 8) return 4;
  return -1;
});
const ZWEIBEIN = (huefte: number, bein: (x: number, y: number, z: number) => boolean, arm?: { y: number; z: number; teil: (x: number, y: number, z: number) => number }) => B([
  { art: 'bein', seite: 1, p: [0, huefte, 0.5] }, { art: 'bein', seite: -1, p: [0, huefte, 0.5] },
  ...(arm ? [{ art: 'arm', seite: -1, p: [0, arm.y, arm.z] } as Glied, { art: 'arm', seite: 1, p: [0, arm.y, arm.z] } as Glied] : [])
], (x, y, z) => { if (bein(x, y, z)) return x < 0 ? 0 : 1; if (arm) { const a = arm.teil(x, y, z); if (a >= 0) return 2 + a; } return -1; });
const FLIEGER = (ab: number, py: number, pz: number, schwanzAb: number) => B([
  { art: 'fluegel', seite: -1, p: [-ab + 0.5, py, pz] }, { art: 'fluegel', seite: 1, p: [ab - 0.5, py, pz] }, { art: 'schwanz', seite: 1, p: [0.5, 0, schwanzAb + 1] }
], (x, _y, z) => (x <= -ab ? 0 : x >= ab ? 1 : z <= schwanzAb ? 2 : -1));
const BAUPLAN: Record<string, Bauplan> = {
  mensch: MENSCH, wolf: WOLF,
  moorwicht: ZWEIBEIN(2, (x, y) => y <= 1 && x !== 0, { y: 5, z: 0.5, teil: (x, y, z) => (x === -3 && y <= 4 ? 0 : (x === 3 && y <= 4) || (x === 4 && z === 2) ? 1 : -1) }),
  troll: ZWEIBEIN(5, (x, y) => y <= 4 && Math.abs(x) >= 2, { y: 13, z: 0.5, teil: (x, y) => (x <= -7 || (x <= -6 && y <= 12) ? 0 : x >= 7 || (x >= 6 && y <= 12) ? 1 : -1) }),
  steinwerfer: ZWEIBEIN(5, (x, y) => y <= 4 && Math.abs(x) >= 2),
  schamane: ZWEIBEIN(4, (x, y, z) => y <= 3 && x !== 0 && z === 0 && Math.abs(x) <= 2),
  schildwaechter: ZWEIBEIN(5, (x, y, z) => y <= 4 && Math.abs(x) >= 2 && z <= 1),
  rissfuerst: ZWEIBEIN(7, (x, y, z) => y <= 6 && Math.abs(x) >= 3 && Math.abs(x) <= 6 && z <= 2 && z >= -2, { y: 18, z: 0.5, teil: (x, y) => (x <= -8 && y >= 5 ? 0 : x >= 8 && y >= 5 ? 1 : -1) }),
  drachling: FLIEGER(5, 2.5, 1, -8),
  rochen: FLIEGER(6, 0.5, 0, -10)
};
/** Bewegung einer Figur: Gangphase (Bogenmaß), Gangstärke 0–1, Hieb 0–1 (Werkzeug), Flügelschlag */
export interface Regung { phase: number; gang: number; hieb?: number; flug?: number }
const X_ACHSE = new THREE.Vector3(1, 0, 0), Y_ACHSE = new THREE.Vector3(0, 1, 0), Z_ACHSE = new THREE.Vector3(0, 0, 1);
class Schar {
  /** je Glied (Index 0 = Rumpf) die Netze der drei Töpfe */
  private teile: { glied: Glied | null; meshes: THREE.InstancedMesh[] }[] = [];
  n = 0;
  constructor(grid: Grid, readonly scale: number, readonly max: number, scene: THREE.Scene, schatten = true, plan?: Bauplan) {
    const gruppen: Grid[] = [grid];
    if (plan) {
      for (let i = 0; i < plan.glieder.length; i++) gruppen.push(new Grid());
      const rumpf = new Grid();
      for (const v of grid.m.values()) { const k = plan.teil(v.x, v.y, v.z); (k >= 0 ? gruppen[k + 1] : rumpf).m.set(grid.key(v.x, v.y, v.z), v); }
      gruppen[0] = rumpf;
    }
    gruppen.forEach((g, k) => {
      const meshes: THREE.InstancedMesh[] = [];
      meshVoxels(g, g.m.values()).forEach((T, i) => {
        if (!T) return;
        const m = new THREE.InstancedMesh(geometrie(T), [SOLID, GLOW, LAMP][i], max);
        m.castShadow = schatten && i === 0; m.receiveShadow = i === 0; m.frustumCulled = false; m.count = 0; m.visible = false;
        meshes.push(m); scene.add(m);
      });
      this.teile.push({ glied: k === 0 ? null : plan!.glieder[k - 1], meshes });
    });
  }
  private mat = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private p = new THREE.Vector3(); private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private lok = new THREE.Matrix4(); private dreh = new THREE.Matrix4(); private hin = new THREE.Matrix4(); private ges = new THREE.Matrix4();
  beginn() { this.n = 0; }
  setze(x: number, y: number, z: number, ry: number, rz = 0, rx = 0, groesse = 1, r?: Regung): void {
    if (this.n >= this.max) return;
    this.e.set(rx, ry, rz); this.q.setFromEuler(this.e); this.s.setScalar(this.scale * groesse); this.p.set(x, y, z);
    this.mat.compose(this.p, this.q, this.s);
    for (const t of this.teile) {
      let M = this.mat;
      if (t.glied && r) {
        const G = t.glied, ph = r.phase, sw = Math.sin(ph);
        let w = 0, achse = X_ACHSE;
        if (G.art === 'bein') w = G.seite * sw * 0.65 * r.gang;
        else if (G.art === 'arm') w = G.seite * sw * 0.5 * r.gang;
        else if (G.art === 'werkzeug') w = r.hieb ? -r.hieb * 1.7 : G.seite * sw * 0.5 * r.gang;
        else if (G.art === 'fluegel') { achse = Z_ACHSE; w = G.seite * (Math.sin(ph * 1.0) * 0.75 + 0.15) * (r.flug ?? 1); }
        else if (G.art === 'schwanz') { achse = Y_ACHSE; w = Math.sin(ph * 0.5) * 0.35; }
        if (w) {
          this.hin.makeTranslation(G.p[0], G.p[1], G.p[2]); this.dreh.makeRotationAxis(achse, w);
          this.lok.multiplyMatrices(this.hin, this.dreh); this.hin.makeTranslation(-G.p[0], -G.p[1], -G.p[2]); this.lok.multiply(this.hin);
          M = this.ges.multiplyMatrices(this.mat, this.lok);
        }
      }
      for (const m of t.meshes) m.setMatrixAt(this.n, M);
    }
    this.n++;
  }
  ende(): void { for (const t of this.teile) for (const m of t.meshes) { m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = true; } }
}

/** Wabenmuster für den Kristallschild: helle Sechseck-Kanten auf durchsichtigem Grund, an den Ecken heller */
function wabenTex(): THREE.CanvasTexture {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d')!;
  const s = 18, h = s * Math.sqrt(3);
  x.strokeStyle = 'rgba(200,240,255,0.85)'; x.lineWidth = 2; x.shadowColor = 'rgba(160,225,255,0.9)'; x.shadowBlur = 6;
  for (let row = -1; row < N / h + 2; row++) for (let col = -1; col < N / (s * 1.5) + 2; col++) {
    const cx = col * s * 1.5, cy = row * h + (col % 2 ? h / 2 : 0);
    x.beginPath(); for (let k = 0; k <= 6; k++) { const a = Math.PI / 3 * k; const px = cx + s * 0.92 * Math.cos(a), py = cy + s * 0.92 * Math.sin(a); if (k) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 3); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- Tiere am Tag (nur Darstellung, nicht in der Simulation) ----------
function rehModell(g: Grid): void {
  const fell = '#8a5a32', bauch = '#c9a06a', dunkel = '#5a3a22';
  for (const [x, z] of [[-2, 4], [1, 4], [-2, -4], [1, -4]]) { g.box(x, 0, z, x + 1, 5, z, dunkel); g.box(x, 6, z, x + 1, 7, z, fell); }
  g.box(-2, 8, -5, 2, 11, 5, fell, 0, 0.06); g.box(-1, 7, -4, 1, 7, 4, bauch);
  g.box(-1, 11, 4, 1, 15, 6, fell); g.box(-1, 14, 7, 1, 16, 9, fell); g.box(-1, 14, 10, 1, 15, 10, dunkel);
  g.set(-2, 17, 7, fell); g.set(2, 17, 7, fell); g.set(-1, 15, 9, '#1a120c'); g.set(1, 15, 9, '#1a120c');
  g.box(0, 10, -7, 0, 11, -6, '#efe6d6');
}
function vogelModell(g: Grid): void {
  g.box(-1, 0, -2, 1, 1, 2, '#3a3430'); g.set(0, 1, 3, '#3a3430'); g.set(0, 1, 4, '#d9a040');
  for (const s of [-1, 1]) for (let i = 2; i <= 6; i++) g.box(s * i, 1, -1, s * i, 1, 1 - (i > 4 ? 1 : 0), '#4a423c');
  g.box(0, 1, -4, 0, 1, -3, '#3a3430');
}
function fischModell(g: Grid): void {
  g.box(-1, 0, -3, 1, 1, 3, '#b8c4cc', 0, 0.12); g.box(0, 2, -1, 0, 2, 1, '#8a96a0'); g.box(-1, 0, -5, 1, 1, -4, '#8a96a0'); g.set(-1, 1, 2, '#1a1a1a'); g.set(1, 1, 2, '#1a1a1a');
}
const REH = B([{ art: 'bein', seite: 1, p: [0, 7, 4.5] }, { art: 'bein', seite: -1, p: [0, 7, 4.5] }, { art: 'bein', seite: -1, p: [0, 7, -3.5] }, { art: 'bein', seite: 1, p: [0, 7, -3.5] }],
  (x, y, z) => (y <= 7 && Math.abs(z) >= 4 ? (z > 0 ? 0 : 2) + (x < 0 ? 0 : 1) : -1));
const VOGEL = B([{ art: 'fluegel', seite: -1, p: [-1.5, 1, 0] }, { art: 'fluegel', seite: 1, p: [1.5, 1, 0] }], (x) => (x <= -2 ? 0 : x >= 2 ? 1 : -1));
type Reh = { art: number; x: number; z: number; ziel: [number, number]; warte: number; richtung: number; phase: number; gang: number; flieht: boolean; tempo: number };
type Schwarm = { x: number; z: number; y: number; w: number; r: number; v: number; n: number; flieht: number };
type Sprung = { x: number; z: number; y: number; t: number; dauer: number; richtung: number };
class Tierwelt {
  private rehe: Reh[] = []; private schwaerme: Schwarm[] = []; private spruenge: Sprung[] = [];
  private schars: (Schar | GlattSchar)[]; private vogelSchar: Schar | GlattSchar; private eule: boolean; private fischSchar: Schar; private sucheZeit = 0;
  /** Tierarten (Name der gebackenen Figur, Schrittlänge, Gehtempo, Fluchttempo, Schatten) */
  private arten: { name: string; schritt: number; tempo: number; flucht: number; max: number; schatten: boolean; g: number }[] = [];
  constructor(scene: THREE.Scene, private spiel: Spiel) {
    const mk = (fn: (g: Grid) => void) => { const g = new Grid(); fn(g); return g; };
    if (GLATT.an && tiereBereit() && tierTeile('deer_1')) {
      this.arten = [{ name: 'deer_1', schritt: 1.0, tempo: 1.1, flucht: 7, max: 8, schatten: true, g: 1 }, { name: 'deer_2', schritt: 0.9, tempo: 1.1, flucht: 7, max: 24, schatten: true, g: 1 }, { name: 'fox', schritt: 0.55, tempo: 1.3, flucht: 8, max: 6, schatten: true, g: 0.95 }, { name: 'rabbit', schritt: 0.28, tempo: 1.0, flucht: 8, max: 16, schatten: false, g: 0.72 },
        { name: 'squirrel', schritt: 0.15, tempo: 1.2, flucht: 7, max: 10, schatten: false, g: 0.55 }, { name: 'hedgehog', schritt: 0.1, tempo: 0.4, flucht: 1, max: 6, schatten: false, g: 0.95 }, { name: 'boar', schritt: 0.55, tempo: 1.2, flucht: 7, max: 12, schatten: true, g: 1 }];
      this.schars = this.arten.map((a) => new GlattSchar(tierTeile(a.name)!, a.max, scene, a.schatten));
    } else { this.arten = [{ name: 'reh', schritt: 0.6, tempo: 1.2, flucht: 6, max: 40, schatten: true, g: 1 }]; this.schars = [new Schar(mk(rehModell), 0.13, 40, scene, true, REH)]; }
    this.eule = GLATT.an && tiereBereit() && !!tierTeile('owl');
    this.vogelSchar = this.eule ? new GlattSchar(tierTeile('owl')!, 60, scene, false) : new Schar(mk(vogelModell), 0.1, 60, scene, false, VOGEL);
    this.fischSchar = new Schar(mk(fischModell), 0.09, 12, scene, false);
  }
  private frei(x: number, z: number): boolean { return trocken(x, z) && !this.spiel.bebaut(x, z) && this.spiel.erkundetAn(x, z); }
  /** offene Wiese: frei und ohne Baum oder Felsen (dort sieht man die Rehe) */
  private wiese(x: number, z: number): boolean {
    if (!this.frei(x, z)) return false;
    const X = Math.floor(x), Z = Math.floor(z), sp = spalte(X, Z); if (!sp || sp.a !== 'gras') return false;
    const d = deko(X, Z, sp); return !d || d.art === 'gras' || this.spiel.dekoZustand(X, Z) === 'weg';
  }
  bild(dt: number, t: number, ziel: THREE.Vector3, menge: number): void {
    const S = this.spiel, tag = S.phase === 'tag' || S.phase === 'morgen';
    const gefahr = (x: number, z: number) => !tag || S.gegner.some((e) => Math.abs(e.x - x) < 25 && Math.abs(e.z - z) < 25);
    // neue Tiere um den Blickpunkt, aber nicht zu nah an der Burg
    this.sucheZeit -= dt;
    if (this.sucheZeit <= 0 && tag && menge > 0) {
      this.sucheZeit = 2;
      const h = S.haupt, weitWeg = (x: number, z: number) => !h || Math.hypot(x - h.x - h.w / 2, z - h.z - h.d / 2) > 34;
      if (this.rehe.filter((r) => !r.flieht).length < 10 * menge) {
        const a = Math.random() * 6.28, d = 30 + Math.random() * 50, x = ziel.x + Math.cos(a) * d, z = ziel.z + Math.sin(a) * d;
        if (this.wiese(x, z) && weitWeg(x, z) && !gefahr(x, z)) {
          // Gruppe: Hirschfamilie, Fuchs, Hasen, Eichhörnchen, Igel oder Wildschweine (ohne gebackene Tiere nur Rehe)
          const wahl = this.arten.length > 1 ? [[0, 3], [2, 1], [3, 3], [4, 2], [5, 1], [6, 3], [1, 4]][Math.floor(Math.random() * 7)] : [0, 2 + Math.floor(Math.random() * 3)];
          for (let i = 0; i < wahl[1]; i++) {
            const rx = x + (Math.random() - 0.5) * 5, rz = z + (Math.random() - 0.5) * 5, art = wahl[0] === 0 ? (i === 0 ? 0 : 1) : wahl[0], A = this.arten[art] ?? this.arten[0];
            if (this.wiese(rx, rz)) this.rehe.push({ art: this.arten[art] ? art : 0, x: rx, z: rz, ziel: [rx, rz], warte: Math.random() * 4, richtung: Math.random() * 6.28, phase: Math.random() * 6, gang: 0, flieht: false, tempo: A.tempo * (0.8 + Math.random() * 0.5) });
          }
        }
      }
      if (this.schwaerme.length < 2 * menge) this.schwaerme.push({ x: ziel.x + (Math.random() - 0.5) * 80, z: ziel.z + (Math.random() - 0.5) * 80, y: ziel.y + 22 + Math.random() * 10, w: Math.random() * 6.28, r: 10 + Math.random() * 14, v: 0.25 + Math.random() * 0.2, n: 5 + Math.floor(Math.random() * 6), flieht: 0 });
      if (this.spruenge.length < 3 * menge) for (let k = 0; k < 6; k++) {
        const x = ziel.x + (Math.random() - 0.5) * 90, z = ziel.z + (Math.random() - 0.5) * 90, sp = spalte(Math.floor(x), Math.floor(z));
        if (sp && sp.a === 'w' && S.erkundetAn(x, z)) { this.spruenge.push({ x, z, y: sp.h + 1.6, t: -Math.random() * 3, dauer: 0.9 + Math.random() * 0.4, richtung: Math.random() * 6.28 }); break; }
      }
    }
    // Rehe: grasen, ziehen umher, fliehen vor Wesen und vor der Nacht
    for (const s of this.schars) s.beginn();
    for (const r of this.rehe) {
      const A = this.arten[r.art];
      if (!r.flieht && gefahr(r.x, r.z)) { r.flieht = true; const a = Math.atan2(r.z - ziel.z, r.x - ziel.x); r.ziel = [r.x + Math.cos(a) * 120, r.z + Math.sin(a) * 120]; r.tempo = A.flucht; }
      const dx = r.ziel[0] - r.x, dz = r.ziel[1] - r.z, d = Math.hypot(dx, dz); let geht = false;
      if (r.warte > 0) r.warte -= dt;
      else if (d < 0.3) { r.warte = 2 + Math.random() * 6; const a = Math.random() * 6.28, w = 3 + Math.random() * 8, nx = r.x + Math.cos(a) * w, nz = r.z + Math.sin(a) * w; if (this.wiese(nx, nz)) r.ziel = [nx, nz]; }
      else {
        const sp = Math.min(d, r.tempo * dt), nx = r.x + (dx / d) * sp, nz = r.z + (dz / d) * sp;
        if (r.flieht || this.frei(nx, nz)) { r.x = nx; r.z = nz; r.richtung = Math.atan2(dx, dz); geht = true; r.phase += (sp / A.schritt) * Math.PI; } else r.ziel = [r.x, r.z];
      }
      r.gang += ((geht ? 1 : 0) - r.gang) * Math.min(1, dt * 6);
      const kopf = !geht && r.warte > 0 && Math.sin(t * 0.7 + r.phase) > 0.2 ? 0.35 : 0; // grasen: nach vorn geneigt
      this.schars[r.art].setze(r.x, hoehe(r.x, r.z), r.z, r.richtung, 0, kopf, A.g, { phase: r.phase, gang: r.gang });
    }
    this.rehe = this.rehe.filter((r) => Math.hypot(r.x - ziel.x, r.z - ziel.z) < 140 && !(r.flieht && Math.hypot(r.x - ziel.x, r.z - ziel.z) > 90));
    for (const s of this.schars) s.ende();
    // Vögel: Schwärme kreisen, fliegen bei Gefahr davon
    this.vogelSchar.beginn();
    for (const s of this.schwaerme) {
      if (!tag || gefahr(s.x, s.z)) s.flieht += dt;
      s.w += s.v * dt; const weg = s.flieht * 30;
      for (let i = 0; i < s.n; i++) {
        const a = s.w + (i / s.n) * 0.9, rr = s.r + (i % 3) * 1.6, x = s.x + Math.cos(a) * rr + weg, z = s.z + Math.sin(a) * rr + weg * 0.4, y = s.y + Math.sin(t * 0.8 + i) * 1.2 + weg * 0.5;
        this.vogelSchar.setze(x, y, z, a + Math.PI, Math.sin(t + i) * 0.15, 0, this.eule ? 0.85 : 1, { phase: t * 9 + i * 1.7, gang: 0, flug: 0.9 });
      }
    }
    this.schwaerme = this.schwaerme.filter((s) => s.flieht < 6 && Math.hypot(s.x - ziel.x, s.z - ziel.z) < 160);
    this.vogelSchar.ende();
    // Fische springen aus dem Wasser
    this.fischSchar.beginn();
    for (const f of this.spruenge) {
      f.t += dt; if (f.t < 0 || f.t > f.dauer) continue;
      const u = f.t / f.dauer, h = Math.sin(u * Math.PI) * 1.4, vor = (u - 0.5) * 2.2;
      this.fischSchar.setze(f.x + Math.sin(f.richtung) * vor, f.y + h, f.z + Math.cos(f.richtung) * vor, f.richtung, 0, -(u - 0.5) * 2.2);
    }
    this.spruenge = this.spruenge.filter((f) => f.t <= f.dauer);
    this.fischSchar.ende();
  }
}

/** Trümmer, Funken und Rauch: kleine Würfel */
class Teilchen {
  private fest: THREE.InstancedMesh; private funken: THREE.InstancedMesh; private rauch: THREE.InstancedMesh;
  private teile: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dauer: number; s: number; art: 0 | 1 | 2; farbe: THREE.Color }[] = [];
  private mat = new THREE.Matrix4();
  constructor(scene: THREE.Scene) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.fest = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), 2000);
    this.funken = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ toneMapped: false }), 2000);
    this.rauch = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }), 800);
    for (const m of [this.fest, this.funken, this.rauch]) { m.count = 0; m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3); scene.add(m); }
    this.fest.castShadow = true;
  }
  /** art 0 = Trümmer, 1 = Funke (leuchtet), 2 = Rauch (steigt) */
  wurf(x: number, y: number, z: number, n: number, farben: string[], kraft = 4, art: 0 | 1 | 2 = 0, s = 0.22): void {
    for (let i = 0; i < n; i++) {
      if (this.teile.length > 2600) this.teile.shift();
      const a = Math.random() * Math.PI * 2, v = kraft * (0.4 + Math.random());
      const c = new THREE.Color(farben[i % farben.length]); if (art === 1) c.multiplyScalar(2.2);
      this.teile.push({ x, y, z, vx: Math.cos(a) * v * (art === 2 ? 0.15 : 1), vy: art === 2 ? 0.8 + Math.random() : kraft * (0.6 + Math.random()), vz: Math.sin(a) * v * (art === 2 ? 0.15 : 1),
        t: 0, dauer: art === 1 ? 0.35 + Math.random() * 0.4 : art === 2 ? 1.6 + Math.random() * 1.2 : 1.2 + Math.random() * 0.8, s: s * (0.6 + Math.random() * 0.8), art, farbe: c });
    }
  }
  schritt(dt: number): void {
    const n = [0, 0, 0], meshes = [this.fest, this.funken, this.rauch];
    for (const p of this.teile) {
      p.t += dt;
      if (p.art === 2) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy *= 0.99; }
      else {
        p.vy -= 18 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const boden = hoehe(p.x, p.z); if (p.y < boden + p.s / 2) { p.y = boden + p.s / 2; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      }
      const f = p.t / p.dauer, k = p.art === 2 ? (0.6 + f * 1.6) * (1 - f) : Math.max(0, 1 - Math.max(0, f - 0.6) / 0.4), s = p.s * k;
      this.mat.makeScale(s, s, s).setPosition(p.x, p.y, p.z);
      const m = meshes[p.art], i = n[p.art]++;
      if (i >= m.instanceMatrix.count) continue;
      m.setMatrixAt(i, this.mat); m.setColorAt(i, p.farbe);
    }
    this.teile = this.teile.filter((p) => p.t < p.dauer);
    meshes.forEach((m, i) => { m.count = Math.min(n[i], m.instanceMatrix.count); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  }
}

/** Lebensbalken: zwei Schichten flacher Rechtecke, immer zur Kamera gedreht */
class Balken {
  private grund: THREE.InstancedMesh; private fuell: THREE.InstancedMesh; private n = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private off = new THREE.Vector3(); private c = new THREE.Color();
  constructor(scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.grund = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#10141c', transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false }), 600);
    this.fuell = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ toneMapped: false, depthWrite: false }), 600);
    for (const b of [this.grund, this.fuell]) { b.count = 0; b.frustumCulled = false; b.renderOrder = 40; scene.add(b); }
    this.fuell.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(600 * 3), 3);
  }
  beginn(cam: THREE.Camera) { this.n = 0; this.q.copy(cam.quaternion); }
  setze(x: number, y: number, z: number, breite: number, anteil: number, farbe: string): void {
    if (this.n >= 600) return;
    const i = this.n++, h = Math.max(0.16, breite * 0.11);
    this.p.set(x, y, z); this.s.set(breite + 0.12, h + 0.12, 1); this.m.compose(this.p, this.q, this.s); this.grund.setMatrixAt(i, this.m);
    const w = Math.max(0.001, breite * anteil); this.off.set(-(breite - w) / 2, 0, 0.01).applyQuaternion(this.q);
    this.p.add(this.off); this.s.set(w, h, 1); this.m.compose(this.p, this.q, this.s); this.fuell.setMatrixAt(i, this.m); this.fuell.setColorAt(i, this.c.set(farbe).multiplyScalar(1.3));
  }
  ende(): void { for (const b of [this.grund, this.fuell]) { b.count = this.n; b.instanceMatrix.needsUpdate = true; } if (this.fuell.instanceColor) this.fuell.instanceColor.needsUpdate = true; }
}

/** Weg der Welle: wandernde Leuchtstriche am Boden */
class Wegvorschau {
  private mesh: THREE.InstancedMesh; private phase: THREE.InstancedBufferAttribute; private version = -1;
  readonly u = { uZeit: ZEIT, uStaerke: { value: 0 } };
  constructor(scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(0.5, 1.0); geo.rotateX(-Math.PI / 2);
    this.phase = new THREE.InstancedBufferAttribute(new Float32Array(2400), 1); geo.setAttribute('aPhase', this.phase);
    const mat = FABRIK.wegLeuchten(this.u);
    this.mesh = new THREE.InstancedMesh(geo, mat, 2400); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; scene.add(this.mesh);
  }
  setze(spiel: Spiel, staerke: number): void {
    this.u.uStaerke.value = staerke;
    this.mesh.visible = staerke > 0.01;
    if (!this.mesh.visible) return;
    const wege = spiel.wegVorschau(); if (spiel.feldVersion === this.version) return;
    this.version = spiel.feldVersion;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1); let n = 0;
    for (const w of wege) for (let i = 1; i < w.length && n < 2400; i++) {
      const [ax, az] = w[i - 1], [bx, bz] = w[i], x = (ax + bx) / 2, z = (az + bz) / 2;
      q.setFromAxisAngle(up, Math.atan2(bx - ax, bz - az));
      m.compose(new THREE.Vector3(x, hoehe(x, z) + 0.08, z), q, one); this.mesh.setMatrixAt(n, m); this.phase.setX(n, i); n++;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.phase.needsUpdate = true;
  }
}

const FARBEN: Record<GegTyp, string[]> = {
  moorwicht: ['#6f8a4a', '#5a4630', '#4f6136'], wolf: ['#2f2a3d', '#251f33', '#a070ff'], troll: ['#6f7a5e', '#4f7a3a', '#8c867f'], drachling: ['#9e2b25', '#d9813a', '#7a2420'], rochen: ['#3b4f6b', '#2c3b52', '#9fe7ff'],
  aschegeist: ['#3a3634', '#5a5048', '#ff7a2a'], steinwerfer: ['#7a6e5e', '#8c867f', '#5d5448'], schamane: ['#556b3a', '#7dff6a', '#e8dcc0'], schildwaechter: ['#5e4128', '#7a5532', '#4f8a3c'], rissfuerst: ['#2d2838', '#b07cff', '#efe2ff']
};
const SPAENE: Record<Res, string[]> = { holz: ['#c9a36a', '#8a6340', '#b48a5a'], stein: ['#a8a29a', '#8c867f'], kristall: ['#9fe7ff', '#d8fdff'], nahrung: ['#c9b04a', '#8fae4a', '#e0c060'], erz: ['#8a6a4a', '#5a5550'], stahl: ['#c0c8d0', '#9aa0a6'], balken: ['#c9a36a', '#8a6340'], linsen: ['#c8fbff', '#9fe7ff'] };

/** Alles, was sich bewegt oder gebaut wird: Gebäude, Wesen, Arbeiter, Bogenschützen, Geschosse, Teilchen, Balken, Vorschau. */
export class Objekte {
  private gebaeude = new Map<number, THREE.Group>();
  private sockel: Sockelrand;
  private wesen: Record<string, Schar | GlattSchar>; private wolfGroesse = 1;
  private arbeiter: Record<Res, Schar | GlattSchar>;
  private baumeister: Schar | GlattSchar; private schuetzen: Schar | GlattSchar;
  private traglast: Record<Res, THREE.InstancedMesh>;
  private pfeile: THREE.InstancedMesh; private steckpfeile: THREE.InstancedMesh; private toepfe: THREE.InstancedMesh; private brand: THREE.InstancedMesh;
  private steckend: { m: THREE.Matrix4; t: number }[] = []; private flecken: { x: number; y: number; z: number; t: number }[] = [];
  private teilchen: Teilchen; private dampf: Dampf; private dampfQuellenZeit = 0; private balken: Balken; private weg: Wegvorschau;
  private vorschau: THREE.Group | null = null; private vorschauTyp = '';
  private vorschauMat = { ok: new THREE.MeshBasicMaterial({ color: '#9fe0a0', transparent: true, opacity: 0.45, depthWrite: false }), nein: new THREE.MeshBasicMaterial({ color: '#ff7a6a', transparent: true, opacity: 0.45, depthWrite: false }) };
  private ring: THREE.Mesh; private lichtRing: THREE.Mesh; private auswahl: THREE.Mesh;
  private wackeln = new Map<number, number>(); private rueckstoss = new Map<number, number>();
  private zeit = 0; private gewaehlt: Geb | null = null;
  private ruinen = new Map<number, THREE.Group>();
  private buergerSchar: (Schar | GlattSchar)[]; private pfeilNetz: THREE.InstancedMesh; private steine: THREE.InstancedMesh;
  private buerger: { x: number; z: number; ziel: [number, number]; warte: number; art: number; tempo: number; richtung: number; weg?: [number, number][] | null; wi?: number }[] = [];
  /** goldene Pfeile über verbesserbaren Gebäuden zeigen */
  zeigePfeile = true;
  /** höchstens so viele Bürger zeigen (Leistung) */
  buergerMax = 150;
  private pfeilListe: Geb[] = []; private pfeilZeit = 0; private mauerStufen = new Map<number, number>();
  private feuer: Schar | GlattSchar; private panzer: Schar | GlattSchar;
  private strahlen: THREE.InstancedMesh; private blitze: { a: THREE.Vector3; b: THREE.Vector3; t: number }[] = []; private blitzMesh: THREE.InstancedMesh;
  private schild: THREE.Mesh; private schildHaut!: THREE.Mesh; private schildAn = 0; private kegel: THREE.Mesh[] = [];
  /** Wirkungen der Fähigkeiten: sich ausbreitende Leuchtringe (zeigen, wo etwas passiert) und Wetter über einem Großbau (Gewitter, Glut, Wurzeln) */
  private wellen: { x: number; y: number; z: number; r: number; t: number; dauer: number; farbe: THREE.Color }[] = []; private wellenMeshes: THREE.Mesh[] = [];
  private wetter: { x: number; y: number; z: number; r: number; t: number; dauer: number; art: 'gewitter' | 'glut' | 'wurzel'; takt: number }[] = [];
  private welle(x: number, y: number, z: number, r: number, farbe: string, dauer = 1.1, verz = 0): void { this.wellen.push({ x, y, z, r, t: -verz, dauer, farbe: new THREE.Color(farbe).multiplyScalar(1.2) }); if (this.wellen.length > 16) this.wellen.shift(); }
  private blitzStrahl(ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
    let p = new THREE.Vector3(ax, ay, az);
    for (let k = 1; k <= 5; k++) { const f = k / 5, q = new THREE.Vector3(ax + (bx - ax) * f, ay + (by - ay) * f, az + (bz - az) * f); if (k < 5) q.add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 2)); this.blitze.push({ a: p, b: q, t: 0 }); p = q; }
  }
  /** Großbau-Fähigkeit sichtbar machen: wo (Ring am Bau) und was (Welle, Gewitter, Glut …) */
  private grossWirkung(g: Geb): void {
    const [x, z] = gebMitte(g), y = g.y + 0.3, T = this.teilchen;
    this.welle(x, y, z, 6, '#ffe2a0', 0.8);
    switch (g.typ) {
      case 'donnerglocke': for (let i = 0; i < 3; i++) this.welle(x, y, z, 28, '#cfe8ff', 1.2, i * 0.25); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; T.wurf(x + Math.cos(a) * 26, hoehe(x + Math.cos(a) * 26, z + Math.sin(a) * 26) + 0.5, z + Math.sin(a) * 26, 2, ['#8a837b', '#a59f95'], 1.4, 2, 1.6); } break;
      case 'sturmauge': this.welle(x, y, z, 22, '#9fc4ff', 1.4); this.wetter.push({ x, y: g.y, z, r: 20, t: 0, dauer: 10, art: 'gewitter', takt: 0 }); break;
      case 'boeenkanone': for (let i = 0; i < 2; i++) this.welle(x, y, z, 22, '#e8f4ff', 0.9, i * 0.2); break;
      case 'samenschleuder': this.welle(x, y, z, 20, '#7dff6a', 1.3); break;
      case 'sonnenbluete': for (let i = 0; i < 2; i++) this.welle(x, y, z, 24, '#ffd470', 1.2, i * 0.3); break;
      case 'wurzelkreis': this.welle(x, y, z, 12, '#7dff9a', 1.2); this.wetter.push({ x, y: g.y, z, r: 11, t: 0, dauer: 6, art: 'wurzel', takt: 0 }); break;
      case 'schlackengrund': this.welle(x, y, z, 10, '#ff8a3a', 1.2); this.wetter.push({ x, y: g.y, z, r: 9, t: 0, dauer: 6, art: 'glut', takt: 0 }); break;
      default: this.welle(x, y, z, 14, '#ff9a4a', 1.0);
    }
  }
  private wirkungenSchritt(dt: number): void {
    // Ringe
    this.wellen = this.wellen.filter((r) => r.t < r.dauer);
    this.wellenMeshes.forEach((m, i) => {
      const r = this.wellen[i]; if (!r) { m.visible = false; return; }
      r.t += dt; const u = r.t / r.dauer; if (u < 0) { m.visible = false; return; }
      const e = 1 - Math.pow(1 - Math.min(1, u), 3); m.visible = true; m.position.set(r.x, r.y + 0.25, r.z); m.scale.setScalar(Math.max(0.5, r.r * (0.08 + 0.92 * e)));
      const mat = m.material as THREE.MeshBasicMaterial; mat.color.copy(r.farbe); mat.opacity = Math.pow(1 - Math.min(1, u), 1.4) * 0.65;
    });
    // Wetter
    for (const w of this.wetter) {
      w.t += dt; w.takt -= dt; const rand = () => { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * w.r; return [w.x + Math.cos(a) * d, w.z + Math.sin(a) * d]; };
      if (w.art === 'gewitter') {
        for (let i = 0; i < 2; i++) if (Math.random() < dt * 9) { const [x, z] = rand(); this.dampf.teil('rauch', x, w.y + 15 + Math.random() * 2, z, { vy: 0.15, vx: (Math.random() - 0.5) * 0.6, vz: (Math.random() - 0.5) * 0.6, dauer: 3.5, s0: 3, s1: 7, tint: 2, peak: 1.2 }); }
        if (w.takt <= 0) { w.takt = 0.25 + Math.random() * 0.35; const [x, z] = rand(); this.blitzStrahl(x + (Math.random() - 0.5) * 3, w.y + 15, z + (Math.random() - 0.5) * 3, x, hoehe(x, z), z); this.teilchen.wurf(x, hoehe(x, z) + 0.3, z, 4, ['#e6e0ff', '#ffffff'], 2, 1, 0.12); }
      } else if (w.art === 'glut') {
        if (Math.random() < dt * 30) { const [x, z] = rand(); this.dampf.teil('feuer', x, hoehe(x, z) + 0.3, z, { vy: 3 + Math.random() * 3, dauer: 0.8 + Math.random() * 0.5, s0: 0.6, s1: 2.2 }); }
        if (Math.random() < dt * 6) { const [x, z] = rand(); this.dampf.teil('rauch', x, hoehe(x, z) + 2, z, { vy: 1.6, dauer: 3, s0: 1, s1: 3.5, peak: 1 }); }
      } else if (w.takt <= 0) { w.takt = 1.2; this.welle(w.x, w.y + 0.3, w.z, w.r, '#7dff9a', 1.1); }
    }
    this.wetter = this.wetter.filter((w) => w.t < w.dauer);
  }

  /** Tiere um diesen Punkt (Blickpunkt der Kamera); Menge 0 = keine (niedrige Grafik) */
  tierZiel: THREE.Vector3 | null = null; tierMenge = 1; private tiere: Tierwelt;
  /** benannte Bewohner: Arbeiter-ID → Mützenfarbe (die Oberfläche legt fest, wer heute wer ist) */
  benannt = new Map<number, string>();
  private kappen: THREE.InstancedMesh;
  /** Lichtsäule über jedem offenen Riss: nachts weithin sichtbar, hell und pulsierend, solange Wesen herauskommen */
  private rissSaeulen: { name: string; x: number; z: number; huelle: THREE.Mesh; kern: THREE.Mesh; aktiv: number }[] = [];
  constructor(private scene: THREE.Scene, private spiel: Spiel) {
    this.sockel = new Sockelrand(scene);
    this.tiere = new Tierwelt(scene, spiel);
    const mk = (fn: (g: Grid) => void) => { const g = new Grid(); fn(g); return g; };
    const gs = (art: WesenArt, max: number, schatten = true) => new GlattSchar(glatteWesen(art), max, scene, schatten); // glatte Wesen (Foto-Look)
    // Schattenwolf: das fein gebackene Wolfsmodell (dunkel violett getönt, Leuchtaugen), etwas größer als ein echter Wolf
    const augen: [number, number, number][] = [[-0.07, 0.99, 0.78], [0.07, 0.99, 0.78]];
    const bakeWolf = (dunkel: boolean): GlattSchar | null => { if (!GLATT.an || !tiereBereit()) return null; const tl = tierTeile('wolf', dunkel ? [0.16, 0.14, 0.2] : [0.55, 0.5, 0.7], augen, dunkel ? '#6a3a9a' : '#ffd34a'); return tl ? new GlattSchar(tl, 150, scene, true) : null; };
    const wolfNeu = bakeWolf(false), wolfDunkelNeu = bakeWolf(true); this.wolfGroesse = wolfNeu ? 1.75 : 1;
    this.wesen = GLATT.an ? {
      moorwicht: gs('moorwicht', 500), wolf: wolfNeu ?? gs('wolf', 150), wolfDunkel: wolfDunkelNeu ?? gs('wolfDunkel', 150), troll: gs('troll', 60), drachling: gs('drachling', 60), rochen: gs('rochen', 40), aschegeist: gs('aschegeist', 60),
      steinwerfer: gs('steinwerfer', 60), schamane: gs('schamane', 40), schildwaechter: gs('schildwaechter', 60), rissfuerst: gs('rissfuerst', 6)
    } : {
      moorwicht: new Schar(mk((g) => moorwicht(g, 0, 0, 0, 0)), 0.2, 500, scene, true, BAUPLAN.moorwicht),
      wolf: new Schar(mk((g) => wolf(g, 0, 0, 0, 0)), 0.22, 150, scene, true, WOLF),
      wolfDunkel: new Schar(mk((g) => wolf(g, 0, 0, 0, 0, true)), 0.22, 150, scene, true, WOLF),
      troll: new Schar(mk((g) => troll(g, 0, 0, 0, 0)), 0.3, 60, scene, true, BAUPLAN.troll),
      drachling: new Schar(mk((g) => drachling(g)), 0.3, 60, scene, true, BAUPLAN.drachling),
      rochen: new Schar(mk((g) => nebelrochen(g)), 0.3, 40, scene, true, BAUPLAN.rochen),
      aschegeist: new Schar(mk((g) => aschegeist(g)), 0.25, 60, scene),
      steinwerfer: new Schar(mk((g) => steinwerfer(g)), 0.3, 60, scene, true, BAUPLAN.steinwerfer),
      schamane: new Schar(mk((g) => schamane(g)), 0.25, 40, scene, true, BAUPLAN.schamane),
      schildwaechter: new Schar(mk((g) => schildwaechter(g)), 0.28, 60, scene, true, BAUPLAN.schildwaechter),
      rissfuerst: new Schar(mk((g) => rissfuerst(g)), 0.45, 6, scene, true, BAUPLAN.rissfuerst)
    };
    const leute8 = (o: MenschOpt, max: number, sc: THREE.Scene, modell = '') => GLATT.an ? new GlattSchar((modell && personTeile(modell, o.werkzeug ?? '')) || glatterMensch(o), max, sc) : new Schar(mk((g) => figur8(g, 0, 0, 0, 0, o)), 0.125, max, sc, true, MENSCH);
    const leute = (kleid: string, werkzeug: string, haar: string): MenschOpt => ({ hose: '#3d3328', kleid, haut: '#e0b48c', haar, werkzeug });
    this.arbeiter = { holz: leute8(leute('#5d7f9e', 'axt', '#5a3d24'), 200, scene, 'peasant_3'), stein: leute8(leute('#8a4d3a', 'hacke', '#2e2620'), 200, scene, 'peasant_5'), kristall: leute8(leute('#6b5a8a', 'hacke', '#a0703a'), 100, scene, 'city_dwellers_1'),
      nahrung: leute8({ hose: '#5a4a30', kleid: '#8a9a4a', haut: '#e0b48c', helm: '#d9c27a', werkzeug: 'sack' }, 200, scene, 'peasant_6'),
      erz: leute8({ hose: '#3a3a44', kleid: '#5a5550', haut: '#d9a77c', helm: '#c9a043', werkzeug: 'hacke' }, 100, scene, 'peasant_5'),
      stahl: leute8({ hose: '#2f2a2a', kleid: '#7a3a2a', haut: '#d9a77c', haar: '#2e2620', schuerze: '#3a3030', werkzeug: 'hacke' }, 80, scene, 'peasant_1'),
      balken: leute8({ hose: '#3d3328', kleid: '#6b8a4a', haut: '#e0b48c', haar: '#8a5a2a', werkzeug: 'axt' }, 80, scene, 'peasant_3'),
      linsen: leute8({ hose: '#2f3a4a', kleid: '#5a6a9a', haut: '#e8c09a', haar: '#d9c27a', brille: true }, 80, scene, 'rich_citizens_1') };
    { // Mütze: flache Kappe mit Zipfel nach hinten
      const kappe = new THREE.BoxGeometry(0.72, 0.16, 0.62), schirm = new THREE.BoxGeometry(0.5, 0.06, 0.22), zipfel = new THREE.BoxGeometry(0.3, 0.2, 0.3); kappe.translate(0, 0, -0.06); schirm.translate(0, -0.05, 0.32); zipfel.translate(0, 0.17, -0.12);
      const geo = mergeGeometries([kappe, schirm, zipfel]) ?? kappe;
      this.kappen = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }), 8);
      this.kappen.count = 0; this.kappen.frustumCulled = false; this.kappen.castShadow = true;
      this.kappen.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(8 * 3), 3); scene.add(this.kappen);
    }
    this.buergerSchar = [
      leute8({ hose: '#3d3328', kleid: '#9c5f6a', haut: '#e8c09a', haar: '#3a2a1e', schuerze: '#d4c4a0' }, 60, scene, 'peasant_2'),
      leute8({ hose: '#2f3a4a', kleid: '#4f6b8a', haut: '#d9a77c', haar: '#8a5a2a' }, 60, scene, 'rich_citizens_3'),
      leute8({ hose: '#3d3328', kleid: '#b8733f', haut: '#c99a72', haar: '#d9c27a', bart: '#d9c27a' }, 60, scene, 'peasant_4'),
      leute8({ hose: '#3d3328', kleid: '#6b8a4a', haut: '#e0b48c', haar: '#3a2a1e' }, 60, scene, 'city_dwellers_2'),
      leute8({ hose: '#3d3328', kleid: '#3a5a2a', haut: '#e0b48c', haar: '#3a2a1e' }, 60, scene, 'rich_citizens_2'),
      leute8({ hose: '#2f2a2a', kleid: '#2a2a2a', haut: '#e0b48c', haar: '#d9c27a' }, 60, scene, 'rich_citizens_4')
    ];
    { // Ausbau-Pfeil: flacher goldener Pfeil mit runden Kanten (gefaste Extrusion), schimmert leicht
      const f = new THREE.Shape(); f.moveTo(-0.22, -0.95); f.lineTo(0.22, -0.95); f.lineTo(0.22, 0.05); f.lineTo(0.62, 0.05); f.lineTo(0, 0.85); f.lineTo(-0.62, 0.05); f.lineTo(-0.22, 0.05); f.closePath();
      const geo = new THREE.ExtrudeGeometry(f, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 3, curveSegments: 4 }); geo.translate(0, 0, -0.08);
      this.pfeilNetz = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#e9b64a', metalness: 0.75, roughness: 0.32, emissive: new THREE.Color('#7a4a10'), emissiveIntensity: 0.6 }), 120);
      this.pfeilNetz.count = 0; this.pfeilNetz.frustumCulled = false; this.pfeilNetz.castShadow = true; scene.add(this.pfeilNetz);
    }
    this.baumeister = leute8({ hose: '#3a3a44', kleid: '#b8733f', haut: '#d9a77c', helm: '#9aa0a6', werkzeug: 'hacke', schuerze: '#5a3d24' }, 80, scene, 'city_dwellers_1');
    this.schuetzen = leute8({ hose: '#3d3328', kleid: '#4f6b3a', haut: '#e0b48c', kapuze: '#3f5a30' }, 120, scene, 'peasant_3');
    const box = (x: number, y: number, z: number, farbe: string, leucht = false) => new THREE.InstancedMesh(new THREE.BoxGeometry(x, y, z), leucht ? new THREE.MeshBasicMaterial({ color: new THREE.Color(farbe).multiplyScalar(1.6), toneMapped: false }) : new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.9 }), 200);
    this.traglast = { holz: box(0.28, 0.28, 1.1, '#8a6038'), stein: box(0.5, 0.42, 0.5, '#a8a29a'), kristall: box(0.3, 0.5, 0.3, '#7fe9ff', true), nahrung: box(0.6, 0.45, 0.6, '#c9a04a'), erz: box(0.5, 0.4, 0.5, '#7a5a42'), stahl: box(0.3, 0.2, 0.6, '#c0c8d0'), balken: box(0.3, 0.3, 1.2, '#b48a5a'), linsen: box(0.3, 0.3, 0.3, '#c8fbff', true) };
    // Pfeile: hell und leicht leuchtend, damit man sie auch nachts verfolgen kann
    this.pfeile = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 1.5), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe9c0').multiplyScalar(1.25), toneMapped: false }), 500);
    this.steckpfeile = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.09, 1.2), new THREE.MeshStandardMaterial({ color: '#c9b48f' }), 300);
    this.steine = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.6, 0), new THREE.MeshStandardMaterial({ color: '#8c867f', roughness: 1, flatShading: true }), 100);
    this.steine.count = 0; this.steine.frustumCulled = false; this.steine.castShadow = true; scene.add(this.steine);
    this.toepfe = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff9a3c').multiplyScalar(2), toneMapped: false }), 100);
    const fg = new THREE.CircleGeometry(1, 20); fg.rotateX(-Math.PI / 2);
    this.brand = new THREE.InstancedMesh(fg, new THREE.MeshBasicMaterial({ color: '#1a1410', transparent: true, opacity: 0.55, depthWrite: false }), 80);
    for (const m of [...Object.values(this.traglast), this.pfeile, this.steckpfeile, this.toepfe, this.brand]) { m.count = 0; m.frustumCulled = false; scene.add(m); }
    this.teilchen = new Teilchen(scene); this.dampf = new Dampf(scene, hoehe); this.balken = new Balken(scene); this.weg = new Wegvorschau(scene);
    const ringGeo = new THREE.RingGeometry(0.97, 1, 96); ringGeo.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false }));
    this.lichtRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffb36a', transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false }));
    const sel = new THREE.PlaneGeometry(1, 1); sel.rotateX(-Math.PI / 2);
    this.auswahl = new THREE.Mesh(sel, new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.22, depthWrite: false }));
    for (const m of [this.ring, this.lichtRing, this.auswahl]) { m.visible = false; m.renderOrder = 30; scene.add(m); }
    for (const g of spiel.gebaeude) this.neuesGeb(g);
    // v0.3: Drachenfeuer nur beim Angriff, Panzer der späten Trolle, Strahlen, Blitze, Schild, Ruinen
    this.feuer = GLATT.an ? gs('drachenFeuer', 60, false) : new Schar(mk((g) => drachenFeuer(g)), 0.3, 60, scene, false);
    this.panzer = GLATT.an ? gs('trollPanzer', 60, false) : new Schar(mk((g) => trollPanzer(g)), 0.3, 60, scene, false);
    const strahlGeo = new THREE.BoxGeometry(0.16, 0.16, 1); strahlGeo.translate(0, 0, 0.5);
    for (const q of RISSE) {
      const y0 = hoehe(q.x, q.z), mk = (r: number, farbe: string) => {
        const geo = new THREE.CylinderGeometry(r * 0.55, r, 160, 20, 1, true); geo.translate(0, 80, 0);
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(farbe), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
        m.position.set(q.x + 0.5, y0 + 4, q.z + 0.5); m.frustumCulled = false; m.renderOrder = 15; m.visible = false; scene.add(m); return m;
      };
      this.rissSaeulen.push({ name: q.name, x: q.x, z: q.z, huelle: mk(3.2, '#8a5cff'), kern: mk(1.1, '#efe2ff'), aktiv: 0 });
    }
    this.strahlen = new THREE.InstancedMesh(strahlGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(1.5), toneMapped: false }), 120);
    this.strahlen.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(120 * 3), 3);
    this.blitzMesh = new THREE.InstancedMesh(strahlGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color('#c9c0ff').multiplyScalar(1.7), toneMapped: false }), 400);
    for (const m of [this.strahlen, this.blitzMesh]) { m.count = 0; m.frustumCulled = false; scene.add(m); }
    // Kristallschild: hohe Kuppel aus leuchtenden Waben (additiv), umschließt die ganze Burg; dazu feine Fläche und Bodenring
    this.schild = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ map: wabenTex(), color: '#9fe4ff', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.schildHaut = new THREE.Mesh(this.schild.geometry, new THREE.MeshBasicMaterial({ color: '#6fd0ff', transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.schild.add(this.schildHaut);
    for (let i = 0; i < 16; i++) { const g = new THREE.RingGeometry(0.955, 1, 96); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); m.visible = false; m.renderOrder = 24; scene.add(m); this.wellenMeshes.push(m); }
    this.schild.visible = false; this.schild.renderOrder = 25; scene.add(this.schild);
    for (const ru of spiel.ruinen) this.neueRuine(ru);
    for (const n of spiel.versiegelt) this.siegelAnRiss(n, false);
  }
  /** versiegelter Riss: großer Siegelstein mitten im Riss */
  private siegelAnRiss(name: string, neu: boolean): void {
    const q = RISSE.find((o) => o.name === name); if (!q) return;
    const m = GLATT.an ? glatterSiegelstein(false) : (() => { const g = new Grid(); siegelstein(g, false); return gridZuGruppe(g, 1.1); })(); m.position.set(q.x, hoehe(q.x, q.z), q.z); this.scene.add(m); this.ruinen.set(-1 - RISSE.indexOf(q), m);
    if (neu) this.teilchen.wurf(q.x, hoehe(q.x, q.z) + 8, q.z, 60, ['#efe2ff', '#b07cff', '#d4a640'], 7, 1, 0.3);
  }
  /** Fall der Feste: die Burg bebt, neigt sich, sinkt ruckweise ein, Brocken und Staub; am Ende bleibt ein Trümmerhaufen */
  private sturz: { m: THREE.Object3D; t: number; y0: number; x: number; z: number; w: number; d: number; neig: number; staub: number; haufen: boolean } | null = null;
  einsturz(): void {
    const h = this.spiel.haupt; if (!h) return; const m = this.gebaeude.get(h.id); if (!m) return;
    const [x, z] = gebMitte(h); this.sturz = { m, t: 0, y0: m.position.y, x, z, w: h.w, d: h.d, neig: h.id % 2 ? 1 : -1, staub: 0, haufen: false };
  }
  /** läuft der Einsturz noch? (für die Kamera) */
  get sturzZeit(): number { return this.sturz ? this.sturz.t : -1; }
  private sturzSchritt(dt: number): void {
    const S = this.sturz; if (!S) return;
    S.t += dt; const t = S.t, T = this.teilchen, H = 24;
    const steine = ['#a59f95', '#8f897f', '#6b4a2f', '#5a3d24', '#3a3836'];
    if (t < 0.7) { // Beben
      S.m.position.set(S.x + (Math.random() - 0.5) * 0.25, S.y0, S.z + (Math.random() - 0.5) * 0.25);
    } else if (t < 4.2) { // ruckweise Einsinken mit Neigung
      const f = (t - 0.7) / 3.5, ruck = f + Math.sin(f * 18) * 0.025;
      S.m.position.set(S.x + (Math.random() - 0.5) * 0.15, S.y0 - Math.pow(Math.max(0, ruck), 1.6) * H, S.z + (Math.random() - 0.5) * 0.15);
      S.m.rotation.z = S.neig * f * 0.16; S.m.rotation.x = -S.neig * f * 0.07;
    } else if (S.m.visible) { S.m.visible = false; }
    S.staub -= dt;
    if (t < 4.4 && S.staub <= 0) {
      S.staub = 0.12;
      const oben = S.m.position.y + Math.max(2, H - (S.y0 - S.m.position.y));
      for (let i = 0; i < 3; i++) T.wurf(S.x + (Math.random() - 0.5) * S.w, oben * (0.4 + Math.random() * 0.6), S.z + (Math.random() - 0.5) * S.d, 4, steine, 5, 0, 0.45);
      T.wurf(S.x + (Math.random() - 0.5) * S.w * 1.2, S.y0 + 0.5, S.z + (Math.random() - 0.5) * S.d * 1.2, 3, ['#8a837b', '#a59f95', '#6a625a'], 1.6, 2, 2.4);
    }
    if (t > 3.6 && !S.haufen) { // Trümmerhaufen bleibt
      S.haufen = true; const g = new Grid(); if (!GLATT.an) ruine(g, S.w, S.d, rng(97));
      const r = GLATT.an ? glatteRuine(S.w, S.d, 97) : gridZuGruppe(g, 0.5); r.position.set(S.x, S.y0, S.z); this.scene.add(r);
      T.wurf(S.x, S.y0 + 2, S.z, 90, steine, 7, 0, 0.5); T.wurf(S.x, S.y0 + 1, S.z, 30, ['#8a837b', '#6a625a'], 2, 2, 3);
    }
  }
  private neueRuine(ru: Ruine): void {
    const g = new Grid(); if (!GLATT.an) ruine(g, ru.w, ru.d, rng(ru.id * 7 + 3));
    const m = GLATT.an ? glatteRuine(ru.w, ru.d, ru.id * 7 + 3) : gridZuGruppe(g, 0.5); m.position.set(ru.x + ru.w / 2, ru.y, ru.z + ru.d / 2);
    this.scene.add(m); this.ruinen.set(ru.id, m);
  }
  /** feiner Lichtkegel eines Scheinwerfers (nur ein Hauch) */
  private kegelMesh(i: number): THREE.Mesh {
    if (!this.kegel[i]) {
      const geo = new THREE.ConeGeometry(1, 1, 24, 1, true); geo.translate(0, -0.5, 0); geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, FABRIK.kegel());
      m.renderOrder = 22; this.scene.add(m); this.kegel[i] = m;
    }
    return this.kegel[i];
  }

  /** Bauschicht 1–5 eines Gebäudes im Bau, 0 = fertig */
  private bauSchichten = new Map<number, number>();
  private bauSchicht(g: Geb): number { return Spiel.imBau(g) ? 1 + Math.min(4, Math.floor((g.umbau!.t / g.umbau!.dauer) * 5)) : 0; }
  private neuesGeb(g: Geb): void {
    const alt = this.gebaeude.get(g.id); if (alt) this.scene.remove(alt);
    const ms = g.typ === 'mauer' ? mauerStufe(g) : 0; this.mauerStufen.set(g.id, ms);
    const schicht = this.bauSchicht(g); this.bauSchichten.set(g.id, schicht);
    const m = gebModell(g.typ, (g.typ === 'mauer' || g.typ === 'tor') && this.spiel.erfindungen.has('stahlguss'), g.zweig, g.stufe, ms, this.spiel.volk, schicht, g.id % 3).clone();
    const [cx, cz] = gebMitte(g); m.position.set(cx, g.y, cz);
    m.userData.y = g.y; this.scene.add(m); this.gebaeude.set(g.id, m);
    if (GLATT.an && g.typ !== 'mauer' && g.typ !== 'tor' && !GEBAEUDE[g.typ].falle && !LINIE_TYPEN.has(g.typ)) this.sockel.setze({ id: g.id, x: g.x, z: g.z, w: g.w, d: g.d }); else this.sockel.entferne(g.id);
  }
  /** Ereignisse der Simulation umsetzen */
  ereignisse(liste: Ereignis[]): void {
    const T = this.teilchen;
    for (const e of liste) {
      if (e.art === 'gebaut') { this.neuesGeb(e.geb); const [x, z] = gebMitte(e.geb); T.wurf(x, e.geb.y, z, 14, ['#b9b2a6', '#8a6340', '#7b5636'], 3); T.wurf(x, e.geb.y, z, 8, ['#d8cfc0'], 1, 2, 0.8); }
      if (e.art === 'weg') { const m = this.gebaeude.get(e.geb.id); if (m) { this.scene.remove(m); this.gebaeude.delete(e.geb.id); this.sockel.entferne(e.geb.id); } const [x, z] = gebMitte(e.geb); T.wurf(x, e.geb.y + 2, z, e.zerstoert ? 70 : 20, ['#a59f95', '#8a6340', '#5a3d24', '#3a3836'], e.zerstoert ? 6 : 3); T.wurf(x, e.geb.y + 1, z, e.zerstoert ? 16 : 6, ['#6a625a', '#8a837b'], 1, 2, 1.4); }
      if (e.art === 'schaden' && e.geb.typ === 'mauer' && mauerStufe(e.geb) !== this.mauerStufen.get(e.geb.id) && this.gebaeude.has(e.geb.id)) { this.neuesGeb(e.geb); T.wurf(e.geb.x + 0.5, e.geb.y + 4, e.geb.z + 0.5, 10, ['#a59f95', '#8a837b'], 3); }
      if (e.art === 'schaden') { this.wackeln.set(e.geb.id, 0.25); const [x, z] = gebMitte(e.geb); T.wurf(x + (Math.random() - 0.5) * e.geb.w, e.geb.y + 1 + Math.random() * 3, z + (Math.random() - 0.5) * e.geb.d, 4, ['#a59f95', '#8a6340'], 2.5); }
      if (e.art === 'tod' && this.spiel.erkundetAn(e.x, e.z)) { T.wurf(e.x, e.y + 1, e.z, e.typ === 'troll' ? 44 : 20, FARBEN[e.typ], e.typ === 'troll' ? 5 : 4); T.wurf(e.x, e.y + 1, e.z, 6, ['#ffe2a0'], 3, 1, 0.15); }
      if (e.art === 'explosion') {
        T.wurf(e.x, e.y + 0.5, e.z, 34, ['#ffb347', '#ffe9a8', '#ff6a1a'], 7, 1, 0.32); T.wurf(e.x, e.y + 0.5, e.z, 12, ['#3d3836', '#5a5048'], 4); T.wurf(e.x, e.y + 0.6, e.z, 8, ['#4a4440', '#2f2a28'], 1.5, 2, 1.4);
        this.flecken.push({ x: e.x, y: e.y, z: e.z, t: 0 }); if (this.flecken.length > 80) this.flecken.shift();
      }
      if (e.art === 'treffer') T.wurf(e.x, e.y, e.z, 7, ['#ffe2a0', '#ffffff'], 3, 1, 0.14);
      if (e.art === 'fehl') {
        const m = new THREE.Matrix4().compose(new THREE.Vector3(e.x, e.y + 0.35, e.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.1 + Math.random() * 0.4, Math.random() * 6.28, 0)), new THREE.Vector3(1, 1, 1));
        this.steckend.push({ m, t: 0 }); if (this.steckend.length > 300) this.steckend.shift();
        T.wurf(e.x, e.y + 0.1, e.z, 3, ['#7b5636', '#5d8f3c'], 1.5);
      }
      if (e.art === 'hieb') T.wurf(e.x, e.y + 0.6, e.z, 4, SPAENE[e.res], 2.4, 0, 0.14);
      if (e.art === 'abwurf') T.wurf(e.x, e.y, e.z, 20, ['#9fe7ff', '#3b4f6b'], 3, 1, 0.2);
      if (e.art === 'schuss') this.rueckstoss.set(e.geb.id, 0.25);
      if (e.art === 'heilung') T.wurf(e.x, e.y, e.z, 2, ['#9dff8a', '#d0ffc0'], 1.2, 1, 0.12);
      if (e.art === 'riss') { T.wurf(e.x, hoehe(e.x, e.z) + 4, e.z, 60, ['#b07cff', '#efe2ff', '#8a5cff'], 7, 1, 0.3); T.wurf(e.x, hoehe(e.x, e.z) + 2, e.z, 20, ['#2d2838', '#3a3442'], 2, 2, 1.6); }
      if (e.art === 'brand') { const [x, z] = gebMitte(e.geb); T.wurf(x, e.geb.y + 3, z, 12, ['#ff8a2a', '#ffb347'], 3, 1, 0.2); }
      if (e.art === 'versiegelt') this.siegelAnRiss(e.name, true);
      if (e.art === 'sternschnuppe') { const y = hoehe(e.x, e.z); T.wurf(e.x, y + 1, e.z, 14, ['#c8fbff', '#ffffff', '#9fe7ff'], 3, 1, 0.18); }
      if (e.art === 'falle') T.wurf(e.x, e.y + 0.5, e.z, 20, ['#ffb347', '#ff6a1a', '#5a5048'], 6, 1, 0.25);
      if (e.art === 'umgebaut') { this.neuesGeb(e.geb); const [x, z] = gebMitte(e.geb); T.wurf(x, e.geb.y + 3, z, 24, ['#ffe2a0', '#d4a640', '#ffffff'], 4, 1, 0.16); T.wurf(x, e.geb.y, z, 10, ['#d8cfc0'], 1, 2, 0.9); }
      if (e.art === 'ruine') {
        if (e.neu) this.neueRuine(e.ruine);
        else { const m = this.ruinen.get(e.ruine.id); if (m) { this.scene.remove(m); this.ruinen.delete(e.ruine.id); } const x = e.ruine.x + e.ruine.w / 2, z = e.ruine.z + e.ruine.d / 2; T.wurf(x, e.ruine.y + 1, z, 8, ['#8a837b', '#d8cfc0'], 1, 2, 1); }
      }
      if (e.art === 'blitz') for (let i = 1; i < e.punkte.length; i++) {
        const [ax, ay, az] = e.punkte[i - 1], [bx, by, bz] = e.punkte[i];
        // Zickzack: drei Zwischenpunkte
        let p = new THREE.Vector3(ax, ay, az);
        for (let k = 1; k <= 4; k++) {
          const f = k / 4, q = new THREE.Vector3(ax + (bx - ax) * f, ay + (by - ay) * f, az + (bz - az) * f);
          if (k < 4) q.add(new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6));
          this.blitze.push({ a: p, b: q, t: 0 }); p = q;
        }
        T.wurf(bx, by, bz, 5, ['#e6e0ff', '#ffffff'], 2.5, 1, 0.12);
      }
      if (e.art === 'feuer') { const dx = e.tx - e.x, dz = e.tz - e.z, l = Math.hypot(dx, dz) || 1; this.dampf.stoss(new THREE.Vector3(e.x + dx / l * 1.4, e.y + 0.6, e.z + dz / l * 1.4), new THREE.Vector3(e.tx, e.ty, e.tz), 0.85); }
      if (e.art === 'faehigkeit' && e.name.startsWith('gb:')) { const g = this.spiel.gebaeude.find((o) => 'gb:' + o.id === e.name); if (g) this.grossWirkung(g); }
      if (e.art === 'faehigkeit') { const h = this.spiel.haupt; if (h && e.name === 'notreparatur') { const [x, z] = gebMitte(h); T.wurf(x, h.y + 4, z, 30, ['#ffe2a0', '#ffffff'], 4, 1, 0.16); } }
      if (e.art === 'reparatur' && e.fertig) { const [x, z] = gebMitte(e.geb); T.wurf(x, e.geb.y + 2, z, 16, ['#ffe2a0', '#ffffff'], 3, 1, 0.16); }
    }
  }
  /** Gang je Wesen: Phase wächst mit dem zurückgelegten Weg (keine rutschenden Füße), Stärke folgt der Bewegung */
  private gaenge = new Map<number, { x: number; z: number; phase: number; gang: number; bild: number }>(); private gangBild = 0;
  private gangVon(e: { id: number; x: number; z: number; typ: GegTyp }, dt: number): Regung {
    let g = this.gaenge.get(e.id);
    if (!g) { g = { x: e.x, z: e.z, phase: e.id, gang: 0, bild: this.gangBild }; this.gaenge.set(e.id, g); }
    if (dt > 0 && g.bild !== this.gangBild) {
      g.bild = this.gangBild;
      const d = Math.hypot(e.x - g.x, e.z - g.z); g.x = e.x; g.z = e.z;
      const schritt = SCHRITT[e.typ] || 1.2;
      if (d < 3) g.phase += (d / schritt) * Math.PI;
      g.gang += ((d / dt > 0.15 ? 1 : 0) - g.gang) * Math.min(1, dt * 8);
    }
    return g;
  }
  /** Anzeigeposition je Wesen: die Simulation rechnet 20-mal je Sekunde, hier wird dazwischen weich geglättet (flüssige Bewegung, sanftes Drehen); Flieger steigen über Gebäude hinweg */
  private anzeige = new Map<number, { x: number; y: number; z: number; r: number }>();
  private anzeigeVon(e: { id: number; x: number; y: number; z: number; richtung: number; flug?: boolean }, dt: number): { x: number; y: number; z: number; r: number } {
    let a = this.anzeige.get(e.id);
    let ziel = e.y;
    if (e.flug) { let top = 0; for (const g of this.spiel.gebaeude) { if (e.x > g.x - 4 && e.x < g.x + g.w + 4 && e.z > g.z - 4 && e.z < g.z + g.d + 4) top = Math.max(top, g.y + (GEB_HOEHE[g.typ] || 8) + 4); } ziel = Math.max(e.y, top); }
    if (!a) { a = { x: e.x, y: ziel, z: e.z, r: e.richtung }; this.anzeige.set(e.id, a); return a; }
    const k = 1 - Math.exp(-dt * 16), ky = 1 - Math.exp(-dt * (ziel > a.y ? 3.5 : 2)), kr = 1 - Math.exp(-dt * 10);
    a.x += (e.x - a.x) * k; a.z += (e.z - a.z) * k; a.y += (ziel - a.y) * (e.flug ? ky : k);
    let d = e.richtung - a.r; d = Math.atan2(Math.sin(d), Math.cos(d)); a.r += d * kr;
    return a;
  }
  /** jedes Bild: Wesen, Arbeiter, Schützen, Geschosse, Balken */
  bild(dt: number, licht: (x: number, z: number) => { wert: number; enthuellt: boolean }, nacht: boolean, kamera: THREE.Camera, wegStaerke: number): void {
    this.zeit += dt; this.gangBild++;
    const S = this.spiel, t = this.zeit;
    if (this.gangBild % 300 === 0) { const lebend = new Set(S.gegner.map((e) => e.id)); for (const id of this.gaenge.keys()) if (!lebend.has(id)) this.gaenge.delete(id); for (const id of this.anzeige.keys()) if (!lebend.has(id)) this.anzeige.delete(id); }
    this.balken.beginn(kamera);
    // ---- Lichtsäulen über den Rissen ----
    { const offen = new Set(S.offeneRisse().map((q) => q.name));
      for (const r of this.rissSaeulen) {
        const an = offen.has(r.name) && !S.versiegelt.has(r.name);
        let neu = 0; if (an) for (const e of S.gegner) if (!e.tot && e.seit < 4 && Math.abs(e.x - r.x) < 14 && Math.abs(e.z - r.z) < 14) neu++;
        r.aktiv += ((neu ? Math.min(1, 0.45 + neu * 0.08) : 0) - r.aktiv) * Math.min(1, dt * (neu ? 3 : 0.6));
        const puls = 0.8 + 0.2 * Math.sin(t * (2 + r.aktiv * 5)), grund = nacht ? 0.28 : 0.07;
        const a = an ? (grund + r.aktiv * (nacht ? 0.75 : 0.4)) * puls : 0;
        for (const [m, f] of [[r.huelle, 1], [r.kern, 1.6]] as [THREE.Mesh, number][]) {
          (m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, a * f); m.visible = a > 0.005;
          const b = 1 + r.aktiv * 0.5; m.scale.set(b, 1, b);
        }
      }
    }
    // ---- Wesen ----
    for (const s of Object.values(this.wesen)) s.beginn();
    this.feuer.beginn(); this.panzer.beginn();
    for (const e of S.gegner) {
      if (!S.erkundetAn(e.x, e.z)) continue;
      const an = this.anzeigeVon(e, dt), ge = { id: e.id, x: an.x, z: an.z, typ: e.typ };
      const lauf = Math.abs(Math.sin(this.gangVon(ge, 0).phase)) * 0.18;
      let schar = this.wesen[e.typ], dunkel = false;
      if (e.typ === 'wolf' && nacht) { const l = licht(e.x, e.z); if (l.wert < 0.3 && !l.enthuellt) { schar = this.wesen.wolfDunkel; dunkel = true; } }
      schar.setze(an.x, an.y + (e.flug ? 0 : lauf * this.gangVon(ge, dt).gang), an.z, an.r, e.flug ? Math.sin(t * 2 + e.id) * 0.08 : 0, e.typ === 'rochen' ? Math.sin(t * 1.6 + e.id) * 0.1 : 0, e.typ === 'wolf' ? this.wolfGroesse : 1,
        e.flug ? { phase: t * (e.typ === 'rochen' ? 2.2 : 7) + e.id, gang: 0, flug: e.typ === 'rochen' ? 0.35 : 1 } : this.gangVon(ge, dt));
      if (!GLATT.an && e.feuer > 0 && e.typ === 'drachling') this.feuer.setze(e.x, e.y, e.z, e.richtung, Math.sin(t * 2 + e.id) * 0.08, 0, 0.7 + Math.min(1, e.feuer) * 0.4);
      if (e.panzer && !dunkel) this.panzer.setze(an.x, an.y + lauf, an.z, an.r);
      if (e.brand > 0 && Math.random() < dt * 8) this.teilchen.wurf(e.x, e.y + WESEN_HOEHE[e.typ] * 0.6, e.z, 1, ['#ff8a2a', '#ffb347'], 0.8, 1, 0.16);
      if (e.bossSchild > 0 && Math.random() < dt * 30) { const a = Math.random() * 6.28; this.teilchen.wurf(e.x + Math.cos(a) * 4, e.y + 2 + Math.random() * 8, e.z + Math.sin(a) * 4, 1, ['#c9a2ff', '#efe2ff'], 0.4, 1, 0.2); }
      if (e.hp < e.max && !dunkel) this.balken.setze(e.x, e.y + WESEN_HOEHE[e.typ] + 0.4, e.z, e.typ === 'rissfuerst' ? 6 : e.typ === 'troll' || e.typ === 'steinwerfer' || e.typ === 'schildwaechter' ? 2.4 : 1.4, e.hp / e.max, e.typ === 'rissfuerst' ? '#b07cff' : '#e5735f');
    }
    for (const s of Object.values(this.wesen)) s.ende();
    this.feuer.ende(); this.panzer.ende();
    // ---- Arbeiter (Tag) und Baumeister bei Reparaturen ----
    for (const s of Object.values(this.arbeiter)) s.beginn();
    const kp = this.kappen; kp.count = 0;
    for (const m of Object.values(this.traglast)) m.count = 0;
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), eins = new THREE.Vector3(1, 1, 1);
    for (const a of S.arbeiter) {
      if (a.zustand === 'drin') continue;
      const g = S.gebaeude.find((o) => o.id === a.geb); if (!g) continue;
      const res = GEBAEUDE[g.typ].arbeit?.res ?? GEBAEUDE[g.typ].umwandeln!.nach, schar = this.arbeiter[res];
      const geht = a.zustand === 'hin' || a.zustand === 'zurueck' || a.zustand === 'heim';
      const hub = a.zustand === 'arbeit' ? Math.max(0, Math.sin(t * 9 + a.id)) * 0.35 : 0;
      schar.setze(a.x, a.y + (geht ? Math.abs(Math.sin(t * 9 + a.id)) * 0.07 : 0), a.z, a.richtung, 0, hub * 0.25, 1, { phase: t * 9 + a.id, gang: geht ? 1 : 0, hieb: hub / 0.35 });
      const farbe = this.benannt.get(a.id);
      if (farbe && kp.count < 8) { // farbige Mütze mit Zipfel: erkennbar, ohne aufzufallen
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.richtung); v.set(a.x, a.y + (GLATT.an ? 1.86 : 2.2) + (geht ? Math.abs(Math.sin(t * 9 + a.id)) * 0.07 : 0), a.z);
        mtx.compose(v, q, eins); kp.setMatrixAt(kp.count, mtx); kp.setColorAt(kp.count, new THREE.Color(farbe)); kp.count++;
      }
      if (a.traegt) {
        const tl = this.traglast[a.traegt];
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.richtung + (a.traegt === 'holz' ? Math.PI / 2 : 0));
        v.set(a.x, a.y + 2.0, a.z); mtx.compose(v, q, eins); tl.setMatrixAt(tl.count++, mtx);
      }
    }
    for (const s of Object.values(this.arbeiter)) s.ende();
    kp.instanceMatrix.needsUpdate = true; if (kp.instanceColor) kp.instanceColor.needsUpdate = true;
    for (const m of Object.values(this.traglast)) m.instanceMatrix.needsUpdate = true;
    this.bewegeBuerger(dt, t);
    if (this.tierZiel) this.tiere.bild(dt, t, this.tierZiel, this.tierMenge);
    // Pfeile über Gebäuden, die sich gerade verbessern lassen (nur am Tag)
    this.pfeilZeit -= dt; if (this.pfeilZeit <= 0) { this.pfeilZeit = 0.5; this.pfeilListe = S.phase === 'tag' && this.zeigePfeile ? S.gebaeude.filter((g) => g.typ !== 'mauer' && S.verbesserbar(g)) : []; }
    { let n = 0; const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), s4 = new THREE.Vector3(1, 1, 1);
      for (const g of this.pfeilListe) { if (!S.gebaeude.includes(g) || n >= 120) continue; const [cx, cz] = gebMitte(g); q4.setFromEuler(e4.set(0, t * 1.2 + g.id, 0)); this.pfeilNetz.setMatrixAt(n++, m4.compose(new THREE.Vector3(cx, g.y + (GEB_HOEHE[g.typ] || 8) + 3 + Math.sin(t * 2.5 + g.id) * 0.3, cz), q4, s4)); }
      this.pfeilNetz.count = n; this.pfeilNetz.instanceMatrix.needsUpdate = true; }
    for (const g of S.gebaeude) if (g.brand > 0) {
      const [cx, cz] = gebMitte(g), hh = (GEB_HOEHE[g.typ] || 8) * 0.6;
      if (Math.random() < dt * 14) this.teilchen.wurf(cx + (Math.random() - 0.5) * g.w * 0.8, g.y + hh * Math.random(), cz + (Math.random() - 0.5) * g.d * 0.8, 1, ['#ff8a2a', '#ffb347', '#ff6a1a'], 1.2, 1, 0.3);
      if (Math.random() < dt * 5) this.teilchen.wurf(cx, g.y + hh, cz, 1, ['#4a4440', '#2f2a28'], 0.6, 2, 1.4);
    }
    this.baumeister.beginn(); this.schuetzen.beginn();
    let ns = 0; const fw0 = new THREE.Vector3(0, 0, 1);
    for (const g of S.gebaeude) {
      const [cx, cz] = gebMitte(g);
      { const sch = this.bauSchicht(g); if (sch !== (this.bauSchichten.get(g.id) ?? 0)) this.neuesGeb(g); }
      if (g.rep || g.umbau) {
        for (let i = 0; i < (g.umbau ? 3 : 2); i++) {
          const a = i * Math.PI + g.id, x = cx + Math.cos(a) * (g.w / 2 + 0.8), z = cz + Math.sin(a) * (g.d / 2 + 0.8);
          const hb = Math.max(0, Math.sin(t * 8 + i * 2)); this.baumeister.setze(x, hoehe(x, z), z, Math.atan2(cx - x, cz - z), 0, hb * 0.1, 1, { phase: 0, gang: 0, hieb: hb });
          if (Math.random() < dt * 5) this.teilchen.wurf(x + (cx - x) * 0.3, g.y + 1.5, z + (cz - z) * 0.3, 2, ['#ffe2a0'], 2, 1, 0.1);
        }
        const fort = g.umbau ? g.umbau.t / g.umbau.dauer : g.rep!.t / g.rep!.dauer;
        this.balken.setze(cx, g.y + (GEB_HOEHE[g.typ] || 8) + 1, cz, Math.min(4, 1.5 + g.w * 0.3), fort, g.umbau ? '#e8c46a' : '#84d8e8');
      } else if (g.hp < g.max - 0.5 || g === this.gewaehlt) {
        const f = g.hp / g.max;
        this.balken.setze(cx, g.y + (GEB_HOEHE[g.typ] || 8) + 1, cz, Math.min(4, 1.5 + g.w * 0.3), f, f > 0.6 ? '#9fd99a' : f > 0.3 ? '#e3a54e' : '#e5735f');
        if (f < 0.5 && Math.random() < dt * (1 - f) * 6) this.teilchen.wurf(cx + (Math.random() - 0.5) * g.w * 0.6, g.y + (GEB_HOEHE[g.typ] || 8) * 0.7, cz + (Math.random() - 0.5) * g.d * 0.6, 1, ['#4a4440', '#3a3634'], 0.5, 2, 1.1);
      }
      if (g.typ === 'wachturm' || g.typ === 'schuetzenturm' || g.typ === 'brandturm' || g.typ === 'leuchtpfeil' || g.typ === 'doppelturm') {
        const r = this.rueckstoss.get(g.id) || 0, oben = g.typ === 'schuetzenturm' ? 10.5 : 10.5;
        this.schuetzen.setze(cx + Math.sin(g.zielen) * 1.6, g.y + oben, cz + Math.cos(g.zielen) * 1.6, g.zielen, 0, -r * 0.8);
      }
      if (GEBAEUDE[g.typ].kegel) { const o = this.gebaeude.get(g.id); if (o) o.rotation.y = g.zielen; }
      for (const id of g.strahlen) {
        const e = S.gegner.find((o) => o.id === id); if (!e || e.tot || ns >= 120) continue;
        const a = new THREE.Vector3(cx, spitze(g), cz), b = new THREE.Vector3(e.x, e.y + 1, e.z), l = a.distanceTo(b);
        q.setFromUnitVectors(fw0, b.clone().sub(a).normalize()); const dick = 0.8 + Math.sin(t * 40 + id) * 0.25;
        mtx.compose(a, q, new THREE.Vector3(dick, dick, l)); this.strahlen.setColorAt(ns, STRAHL_FARBE[g.typ] || STRAHL_FARBE.laser!); this.strahlen.setMatrixAt(ns++, mtx);
        if (Math.random() < dt * 10) this.teilchen.wurf(b.x, b.y, b.z, 1, ['#c8fbff', '#ffffff'], 1.5, 1, 0.12);
      }
    }
    this.baumeister.ende(); this.schuetzen.ende();
    this.strahlen.count = ns; this.strahlen.instanceMatrix.needsUpdate = true; if (this.strahlen.instanceColor) this.strahlen.instanceColor.needsUpdate = true;
    // Blitze: kurz aufflackernde Zickzack-Linien
    this.blitze = this.blitze.filter((b) => (b.t += dt) < 0.16);
    let nb = 0;
    for (const b of this.blitze) { if (nb >= 400) break; const l = b.a.distanceTo(b.b); q.setFromUnitVectors(fw0, b.b.clone().sub(b.a).normalize()); const d = 1.2 * (1 - b.t / 0.16) + 0.3; mtx.compose(b.a, q, new THREE.Vector3(d, d, l)); this.blitzMesh.setMatrixAt(nb++, mtx); }
    this.blitzMesh.count = nb; this.blitzMesh.instanceMatrix.needsUpdate = true;
    // Schild der Feste
    const h = S.haupt;
    if (h && h.schild > 0) { const [hx, hz] = gebMitte(h), r = Math.max(h.w, h.d) * 0.95 + 4, hh = (GEB_HOEHE.haupt || 23) + 3, a = Math.min(1, h.schild, (this.schildAn += dt * 2)); this.schild.visible = true; this.schild.position.set(hx, h.y, hz); this.schild.scale.set(r * (0.92 + 0.08 * a), hh * a, r * (0.92 + 0.08 * a)); const mat = this.schild.material as THREE.MeshBasicMaterial; mat.opacity = (0.26 + 0.08 * Math.sin(t * 2.4)) * a; if (mat.map) mat.map.offset.y = (t * 0.03) % 1; (this.schildHaut.material as THREE.MeshBasicMaterial).opacity = 0.05 * a; }
    else { this.schild.visible = false; this.schildAn = 0; }
    this.wirkungenSchritt(dt);
    // Kegel der Scheinwerfer (nur nachts, nur ein Hauch)
    let nk = 0;
    if (nacht) for (const g of S.gebaeude) {
      if (!GEBAEUDE[g.typ].kegel || g.umbau || nk >= 6) continue;
      const k = this.kegelMesh(nk++), [cx, cz] = gebMitte(g), r = GEBAEUDE[g.typ].licht, y = g.y + 10;
      k.visible = true; k.position.set(cx, y, cz);
      k.scale.set(Math.tan(GEBAEUDE[g.typ].kegel!) * r, Math.tan(GEBAEUDE[g.typ].kegel!) * r, r);
      k.lookAt(cx + Math.sin(g.zielen) * r, hoehe(cx + Math.sin(g.zielen) * r, cz + Math.cos(g.zielen) * r), cz + Math.cos(g.zielen) * r);
    }
    for (let i = nk; i < this.kegel.length; i++) this.kegel[i].visible = false;
    for (const [id, r] of this.rueckstoss) { const n = r - dt; if (n <= 0) this.rueckstoss.delete(id); else this.rueckstoss.set(id, n); }
    // ---- Geschosse ----
    let np = 0, nt = 0, nst = 0; const fw = new THREE.Vector3(0, 0, 1);
    for (const p of S.geschosse) {
      if (p.art === 'stein') { if (nst < 100 && p.t >= 0) { mtx.makeRotationFromEuler(new THREE.Euler(t * 4, t * 3, 0)).setPosition(p.x, p.y, p.z); this.steine.setMatrixAt(nst++, mtx); } continue; }
      if (p.art !== 'topf') {
        const f = Math.min(1, p.t / p.dauer), dy = (p.ty - p.sy) + Math.cos(Math.PI * f) * Math.PI * p.bogen;
        v.set(p.tx - p.sx, dy, p.tz - p.sz).normalize(); q.setFromUnitVectors(fw, v);
        mtx.compose(new THREE.Vector3(p.x, p.y, p.z), q, eins); this.pfeile.setMatrixAt(np++, mtx);
        if (Math.random() < 0.7) this.teilchen.wurf(p.x, p.y, p.z, 1, ['#ffe2a0'], 0.05, 1, 0.09);
      } else {
        mtx.makeRotationY(t * 6).setPosition(p.x, p.y, p.z); this.toepfe.setMatrixAt(nt++, mtx);
        this.teilchen.wurf(p.x, p.y, p.z, 1, ['#ffb347', '#ff6a1a'], 0.6, 1, 0.18);
        if (Math.random() < 0.5) this.teilchen.wurf(p.x, p.y, p.z, 1, ['#5a5048'], 0.2, 2, 0.6);
      }
    }
    this.steine.count = nst; this.steine.instanceMatrix.needsUpdate = true;
    this.pfeile.count = np; this.toepfe.count = nt; this.pfeile.instanceMatrix.needsUpdate = true; this.toepfe.instanceMatrix.needsUpdate = true;
    this.steckend = this.steckend.filter((s) => (s.t += dt) < 6);
    this.steckend.forEach((s, i) => this.steckpfeile.setMatrixAt(i, s.m)); this.steckpfeile.count = this.steckend.length; this.steckpfeile.instanceMatrix.needsUpdate = true;
    this.flecken = this.flecken.filter((f) => (f.t += dt) < 25);
    this.flecken.forEach((f, i) => { const s = 2.6 * Math.min(1, f.t * 4) * (1 - Math.max(0, f.t - 18) / 7); mtx.makeScale(s, 1, s).setPosition(f.x, f.y + 0.06 + i * 0.0005, f.z); this.brand.setMatrixAt(i, mtx); });
    this.brand.count = this.flecken.length; this.brand.instanceMatrix.needsUpdate = true;
    // getroffene Gebäude wackeln kurz
    for (const [id, w] of this.wackeln) {
      const o = this.gebaeude.get(id); if (!o) { this.wackeln.delete(id); continue; }
      const r = w - dt; o.position.y = o.userData.y + (r > 0 ? Math.sin(r * 60) * 0.06 : 0); o.rotation.z = r > 0 ? Math.sin(r * 47) * 0.01 : 0;
      if (r <= 0) this.wackeln.delete(id); else this.wackeln.set(id, r);
    }
    this.balken.ende();
    this.weg.setze(S, wegStaerke);
    this.sturzSchritt(dt);
    this.teilchen.schritt(dt);
    this.dampfQuellenZeit -= dt; if (this.dampfQuellenZeit <= 0) { this.dampfQuellenZeit = 0.5; this.dampf.setzeQuellen(this.dampfQuellen()); }
    this.dampf.schritt(dt, kamera, nacht);
  }
  /** Dauerquellen: Schornsteine und Kessel der fertigen Gebäude, Brände (Feuer und Ruß) */
  private dampfQuellen(): Quelle[] {
    const q: Quelle[] = [];
    for (const g of this.spiel.gebaeude) {
      if (Spiel.imBau(g) || g.umbau) continue;
      const [cx, cz] = gebMitte(g), n = Math.max(1, Math.min(3, g.stufe)), y = g.y;
      if (!this.spiel.erkundetAn(cx, cz)) continue;
      if (g.brand > 0) { const d = GEBAEUDE[g.typ]; q.push({ x: cx, y: y + 3, z: cz, art: 'feuer', rate: 10 + d.w, s: 1.2, breite: d.w * 0.6 }, { x: cx, y: y + 6, z: cz, art: 'rauch', rate: 6, s: 1.8, breite: d.w * 0.5 }); continue; }
      if (!GLATT.an) continue;
      if (g.typ === 'repetierer') q.push({ x: cx - 1.6, y: y + 9.5 + n + 2.4, z: cz - 2.0, art: 'dampf', rate: 4.5, s: 1.0 });
      else if (g.typ === 'feuertopf') q.push({ x: cx, y: y + 6.6 + 0.9 * n + 0.4 + 1.7, z: cz, art: 'dampf', rate: 3.5, s: 0.9, tint: 1 });
      else if (g.typ === 'schmelze') { const h = n >= 3 ? 5.8 : 4.2; q.push({ x: cx + 0.5, y: y + 2.1 + h, z: cz - 1.3, art: 'rauch', rate: 4.5, s: 0.9 }); if (n >= 2) q.push({ x: cx - 1.7, y: y + 1.1 + h, z: cz - 1.5, art: 'rauch', rate: 3, s: 0.8 }); }
      else if (g.typ === 'werkstatt') q.push({ x: cx + 1.4, y: y + 8.7, z: cz - 1.6, art: 'rauch', rate: 2.5, s: 0.8, tint: 0 });
      else if (g.typ === 'leuchtfeuer') q.push({ x: cx, y: y + 6.6 + 0.9 * n + 0.3 + 3.6, z: cz, art: 'rauch', rate: 2, s: 0.55 });
      else if (g.typ === 'brandturm') for (const [dx, dz] of [[-3.1, 3.1], [3.1, 3.1], [-3.1, -3.1], [3.1, -3.1]]) q.push({ x: cx + dx, y: y + 2.1, z: cz + dz, art: 'feuer', rate: 5, s: 0.8 }, { x: cx + dx, y: y + 3.2, z: cz + dz, art: 'rauch', rate: 1.2, s: 0.6 });
      else if (g.typ === 'glutmoerser') q.push({ x: cx - 1.6, y: y + (6.6 + 0.9 * n + 0.4 + 1.7) * 0.66, z: cz, art: 'dampf', rate: 3, s: 0.8, tint: 1 }, { x: cx + 1.6, y: y + (6.6 + 0.9 * n + 0.4 + 1.7) * 0.66, z: cz, art: 'dampf', rate: 3, s: 0.8, tint: 1 }, { x: cx, y: y + 6.9, z: cz + 0.6, art: 'rauch', rate: 2, s: 0.8 });
      else if (g.typ === 'feuerschlund') { const H = 8 + n; q.push({ x: cx, y: y + H + 0.8, z: cz, art: 'feuer', rate: 14, s: 1.6, breite: 1.6 }, { x: cx, y: y + H + 3.5, z: cz, art: 'rauch', rate: 4, s: 2.2 }); }
      else if (g.typ === 'schlackengrund') q.push({ x: cx, y: y + 3.0, z: cz, art: 'dampf', rate: 4, s: 1.2, tint: 1 }, { x: cx + 2.7, y: y + 5.2, z: cz, art: 'rauch', rate: 2.5, s: 0.9 });
      else if (g.typ === 'lavaschleuder') q.push({ x: cx + 2.3, y: y + 3.0, z: cz + 1.7, art: 'rauch', rate: 1.5, s: 0.6 }, { x: cx + 2.3, y: y + 3.0, z: cz - 1.7, art: 'rauch', rate: 1.5, s: 0.6 });
      else if (g.typ === 'sturmauge') q.push({ x: cx, y: y + 11 + n * 0.5, z: cz, art: 'rauch', rate: 3, s: 2.2, breite: 3 });
      else if (g.typ === 'fackel') q.push({ x: cx, y: y + 4.6 + 0.9 * n + 0.3 + 1.6, z: cz, art: 'rauch', rate: 1.2, s: 0.4 });
    }
    return q;
  }
  /** Einwohner ohne Arbeit schlendern am Tag zwischen Häusern, Burg, Hof und Werkstatt */
  private bewegeBuerger(dt: number, t: number): void {
    const S = this.spiel, tag = S.phase === 'tag', soll = tag ? Math.min(this.buergerMax, S.leerlauf()) : 0;
    const ziele = S.gebaeude.filter((g) => g.typ === 'haus' || g.typ === 'haupt' || g.typ === 'werkstatt' || g.typ === 'hof' || g.typ === 'fischer');
    const zielVon = (g: Geb): [number, number] => [g.x + g.w / 2 + (Math.random() - 0.5) * 2, g.z + g.d + 0.8 + Math.random()];
    while (this.buerger.length < soll && ziele.length) { const g = ziele[Math.floor(Math.random() * ziele.length)], [x, z] = zielVon(g); this.buerger.push({ x, z, ziel: zielVon(ziele[Math.floor(Math.random() * ziele.length)]), warte: Math.random() * 3, art: this.buerger.length % this.buergerSchar.length, tempo: 1.6 + Math.random() * 0.8, richtung: 0 }); }
    if (this.buerger.length > soll) this.buerger.length = soll;
    for (const s of this.buergerSchar) s.beginn();
    for (const b of this.buerger) {
      const dx = b.ziel[0] - b.x, dz = b.ziel[1] - b.z, d = Math.hypot(dx, dz);
      let geht = false;
      if (b.warte > 0) b.warte -= dt;
      else if (d < 0.4) { b.warte = 2 + Math.random() * 5; b.weg = undefined; if (ziele.length) b.ziel = zielVon(ziele[Math.floor(Math.random() * ziele.length)]); }
      else {
        // um Wasser und Lava herum: Wegpunkte, der letzte ist das Ziel
        if (b.weg === undefined) { b.weg = trockenerWeg(b.x, b.z, b.ziel[0], b.ziel[1]); b.wi = 0; if (b.weg && b.weg.length && !trocken(b.ziel[0], b.ziel[1])) b.ziel = b.weg[b.weg.length - 1]; }
        let tx = b.ziel[0], tz = b.ziel[1];
        if (b.weg && b.wi! < b.weg.length - 1) { [tx, tz] = b.weg[b.wi!]; if (Math.hypot(tx - b.x, tz - b.z) < 0.3) b.wi!++; }
        const ex = tx - b.x, ez = tz - b.z, ed = Math.hypot(ex, ez) || 1, sp = Math.min(ed, b.tempo * dt);
        b.x += ex / ed * sp; b.z += ez / ed * sp; b.richtung = Math.atan2(ex, ez); geht = true;
      }
      this.buergerSchar[b.art].setze(b.x, hoehe(b.x, b.z) + (geht ? Math.abs(Math.sin(t * 8 + b.tempo * 10)) * 0.07 : 0), b.z, b.richtung, 0, 0, 1, { phase: t * 8 + b.tempo * 10, gang: geht ? 1 : 0 });
    }
    for (const s of this.buergerSchar) s.ende();
  }
  hiebAn(x: number, y: number, z: number, res: Res): void { this.teilchen.wurf(x, y, z, 3, SPAENE[res], 2, 0, 0.12); }

  // ---------- Bauvorschau und Auswahl ----------
  zeigeVorschau(typ: GebTyp | null, x0 = 0, z0 = 0, ok = true, y = 0): void {
    if (!typ) { if (this.vorschau) this.vorschau.visible = false; if (!this.gewaehlt) this.ring.visible = this.lichtRing.visible = false; return; }
    if (this.vorschauTyp !== typ) {
      if (this.vorschau) this.scene.remove(this.vorschau);
      this.vorschau = gebModell(typ, false, undefined, 1, 0, this.spiel.volk).clone(); this.vorschauTyp = typ; this.scene.add(this.vorschau);
    }
    const v = this.vorschau!; v.visible = true;
    const def = GEBAEUDE[typ]; const cx = x0 + def.w / 2, cz = z0 + def.d / 2;
    v.position.set(cx, y, cz);
    v.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = ok ? this.vorschauMat.ok : this.vorschauMat.nein; });
    this.ringe(cx, y, cz, def.kampf?.reichweite || def.arbeit?.radius || 0, def.licht);
  }
  private ringe(x: number, y: number, z: number, reichweite: number, licht: number): void {
    this.ring.visible = reichweite > 0; this.ring.position.set(x, y + 0.15, z); this.ring.scale.setScalar(reichweite || 1);
    this.lichtRing.visible = licht > 4; this.lichtRing.position.set(x, y + 0.12, z); this.lichtRing.scale.setScalar(licht || 1);
  }
  private flaeche: THREE.Mesh | null = null;
  /** Vorschau für „Ebnen“: Fläche in Zielhöhe */
  /** Mauerverlauf beim Ziehen: je Block ein flaches Feld auf dem Boden, grün = baubar, rot = nicht */
  private linie: THREE.InstancedMesh | null = null;
  zeigeLinie(felder: [number, number, number, boolean][] | null): void {
    if (!this.linie) {
      // leicht erhöht und auch durch Bäume sichtbar, damit der Verlauf klar zu sehen ist
      const g = new THREE.BoxGeometry(0.84, 0.3, 0.84); g.translate(0.5, 0.15, 0.5);
      this.linie = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.72, depthWrite: false, depthTest: false, toneMapped: false }), 400);
      this.linie.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(400 * 3), 3);
      this.linie.frustumCulled = false; this.linie.renderOrder = 32; this.scene.add(this.linie);
    }
    const L = this.linie, m = new THREE.Matrix4(), gut = new THREE.Color('#7dffb4').multiplyScalar(1.3), schlecht = new THREE.Color('#ff5a46').multiplyScalar(1.3);
    const n = felder ? Math.min(400, felder.length) : 0;
    for (let i = 0; i < n; i++) { const [x, y, z, ok] = felder![i]; m.makeTranslation(x, y + 0.02, z); L.setMatrixAt(i, m); L.setColorAt(i, ok ? gut : schlecht); }
    L.count = n; L.visible = n > 0; L.instanceMatrix.needsUpdate = true; if (L.instanceColor) L.instanceColor.needsUpdate = true;
  }
  zeigeFlaeche(x0: number, z0: number, x1: number, z1: number, y: number, ok: boolean, sichtbar = true): void {
    if (!this.flaeche) { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0.5, -0.5, 0.5); this.flaeche = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false })); this.flaeche.renderOrder = 31; this.scene.add(this.flaeche); }
    const f = this.flaeche; f.visible = sichtbar; if (!sichtbar) return;
    const ax = Math.min(x0, x1), bx = Math.max(x0, x1) + 1, az = Math.min(z0, z1), bz = Math.max(z0, z1) + 1;
    f.position.set(ax, y + 0.05, az); f.scale.set(bx - ax, 0.6, bz - az);
    (f.material as THREE.MeshBasicMaterial).color.set(ok ? '#9fe0a0' : '#ff7a6a');
  }
  waehle(g: Geb | null): void {
    this.gewaehlt = g;
    if (!g) { this.auswahl.visible = false; if (!this.vorschau?.visible) this.ring.visible = this.lichtRing.visible = false; return; }
    const [cx, cz] = gebMitte(g); this.auswahl.visible = true; this.auswahl.position.set(cx, g.y + 0.1, cz); this.auswahl.scale.set(g.w + 0.6, 1, g.d + 0.6);
    const def = GEBAEUDE[g.typ]; this.ringe(cx, g.y, cz, def.kampf?.reichweite || def.arbeit?.radius || 0, def.licht);
  }
  ende(): void {
    this.sockel.alle();
    for (const m of this.gebaeude.values()) this.scene.remove(m);
    for (const m of this.ruinen.values()) this.scene.remove(m);
    for (const k of this.kegel) weg(k); weg(this.schild);
    for (const r of this.rissSaeulen) { weg(r.huelle); weg(r.kern); }
    const alle: THREE.Object3D[] = [];
    this.scene.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) alle.push(o); });
    for (const o of alle) weg(o);
    for (const m of [this.ring, this.lichtRing, this.auswahl]) weg(m);
    if (this.vorschau) this.scene.remove(this.vorschau);
  }
}
