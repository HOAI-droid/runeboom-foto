import * as THREE from 'three';
import { CH, WR } from '@runeboom/core';
import { NAT, NAT_SCHRITT, naturInstanz, naturNetz, naturSchluessel, istModellBaum } from './natur.ts';
import { baumNetz, baumModellId, baumModelle } from './baeume.ts';
import { ATLAS, imposterBereit, imposterZelle, imposterKreuz } from './imposter.ts';
import { FABRIK, UHR, UEB_DAUER, SCHRUMPF_K, SCHRUMPF_MAX, MORPH_K, instFassung } from './grafik.ts';
import { OKT, OKT_FARBE, OKT_NORMAL, oktBereit, oktModell, oktFlaeche } from './oktimposter.ts';

/**
 * Welt-Bewuchs: alle Bäume, Felsen und Pflanzen der ganzen Welt, einmal beim Start erzeugt (Instanzlisten je Kachel aus dem Hintergrund-Rechner)
 * und danach nur bei echten Änderungen (gefällt, Siedlung, Straße, Ebnen) je Kachel erneuert. Nichts taucht beim Zoomen oder Schwenken auf oder verschwindet:
 * - Bäume und Felsen haben eine nahe (volle) und eine ferne Fassung (Fernbild bzw. grober Fels mit gleichem Umriss). Welche gilt, entscheidet je Instanz
 *   die Größe auf dem Bildschirm; gewechselt wird erst, wenn das Ding klein ist, und immer weich über ein gegenläufiges Pixelmuster (aUeb, Shader in grafik.ts/knoten.ts).
 * - Kleine Dinge (Blumen, Farne, Schilf, Kiesel) haben eine Fassung und schrumpfen in der Ferne stufenlos, bis sie nur noch wenige Bildpunkte groß sind (aInst).
 * Gruppiert in Regionen zu 256 × 256 m (wenige Zeichenaufrufe, Sichtprüfung je Netz); die nahen Fassungen liegen in gemeinsamen Sammlungen.
 */
const RG = 256, KJR = RG / CH, ZJ = 4;
/** Regionsschlüssel (auch für negative Indizes) */
const rk = (rx: number, rz: number): number => (rx + 50) * 100 + (rz + 50);
/** Bildpunkte (Höhe), ab denen die nahe Fassung gilt: Bäume, Felsen */
const PX_BAUM = 85, PX_FELS = 13;
/** kleinste Bildpunkte, bis zu denen Kleines sichtbar bleibt (darunter ganz geschrumpft) */
const PX_KLEIN = 2.5;
/** typische Größe (m) je Art bei Größe 1, für Schrumpfen und Bildgröße */
const GROESSE: Record<number, number> = { [NAT.fels]: 1.4, [NAT.blume]: 0.45, [NAT.farn]: 0.9, [NAT.bluete]: 0.8, [NAT.schilf]: 1.3, [NAT.gras]: 0.5, [NAT.kristall]: 3, [NAT.stumpf]: 0.8, [NAT.setzling]: 1.5, [NAT.tot]: 6 };
const KLEIN = new Set<number>([NAT.blume, NAT.farn, NAT.bluete, NAT.schilf, NAT.gras]);
/** Anteil von SCHRUMPF_MAX je Art: Schilf und Kiesel weit sichtbar, Blumen, Farne, Gras näher (viele Dreiecke) */
const WEITE: Record<number, number> = { [NAT.schilf]: 1, [NAT.fels]: 1, [NAT.bluete]: 1, [NAT.blume]: 0.75, [NAT.farn]: 0.75 }; // Blütenkissen fallen auf, sie dürfen nicht spät „wachsen“
const weite = (art: number): number => WEITE[art] ?? 0.45;

interface Ding { id?: string; dreh?: number; sy?: number; y0?: number; x: number; y: number; z: number; h: number; m: Float32Array; c: Float32Array; nah: boolean; seit: number; baum: boolean; nebel: boolean; fern: FernNetz; slot: number; pool: string }
interface FernNetz { mesh: THREE.InstancedMesh; ueb: THREE.InstancedBufferAttribute; dinge: Ding[]; schmutzig: boolean; x0: number; z0: number; groesst: number }
interface Region { rx: number; rz: number; gruppe: THREE.Group; fern: FernNetz[]; klein: { mesh: THREE.InstancedMesh; groesst: number; weite: number; x0: number; z0: number }[]; dinge: Ding[]; x0: number; z0: number }
interface Pool { meshes: THREE.InstancedMesh[]; uebs: (THREE.InstancedBufferAttribute | THREE.InterleavedBufferAttribute)[]; kap: number; glieder: Ding[]; schatten: boolean; quellen: { geo: THREE.BufferGeometry; mat: THREE.Material }[] }

/** Geometrie teilen (gleiche Puffer), dazu eigene Instanz-Attribute */
const MORPH_PUFFER = new WeakMap<THREE.BufferGeometry, THREE.InterleavedBuffer>();
function teilGeo(src: THREE.BufferGeometry, extra: Record<string, THREE.BufferAttribute>): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.index = src.index;
  for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
  if (src.attributes.aMorphP && !(src.attributes.aMorphP as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) { // Morphziel Lage + Normale in einem Puffer (WebGPU: höchstens 8 Vertex-Puffer)
    let ib = MORPH_PUFFER.get(src); if (!ib) { const P = src.attributes.aMorphP.array, N = src.attributes.aMorphN.array, n = P.length / 3, d = new Float32Array(n * 6); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { d[i * 6 + k] = P[i * 3 + k]; d[i * 6 + 3 + k] = N[i * 3 + k]; } ib = new THREE.InterleavedBuffer(d, 6); MORPH_PUFFER.set(src, ib); }
    g.setAttribute('aMorphP', new THREE.InterleavedBufferAttribute(ib, 3, 0)); g.setAttribute('aMorphN', new THREE.InterleavedBufferAttribute(ib, 3, 3));
  }
  for (const [n, a] of Object.entries(extra)) g.setAttribute(n, a);
  if (!src.boundingSphere) src.computeBoundingSphere(); g.boundingSphere = src.boundingSphere!.clone(); if (src.boundingBox) g.boundingBox = src.boundingBox.clone();
  return g;
}

export class Bewuchs {
  readonly gruppe = new THREE.Group();
  /** Instanzlisten je Kachel (Kachelkoordinaten, NAT_SCHRITT Werte je Instanz) */
  private kacheln = new Map<number, Float32Array>();
  private regionen = new Map<number, Region>();
  private schmutzig = new Set<number>();
  private pools = new Map<string, Pool>();
  private poolNeu = new Set<string>();
  /** wie viele Kacheln insgesamt erwartet werden (für bereit) */
  private erwartet = ((2 * WR) / CH) ** 2;
  private impMat: THREE.Material | null = null; private oktMat: THREE.Material | null = null;
  private hoehe = new Map<string, number>();
  /** Liegt die Kachel ganz im Nebel? (aus weltansicht.ts) */
  nebel: (cx: number, cz: number) => boolean = () => false;
  constructor() { this.gruppe.name = 'bewuchs'; }

  /** alle Kacheln da und gebaut? */
  fertig(): boolean { return this.kacheln.size >= this.erwartet && this.schmutzig.size === 0; }
  anzahl(): number { return this.kacheln.size; }
  /** Instanzliste einer Kachel setzen (erster Bau oder nach einer Änderung); die Region wird beim nächsten planen neu gebaut */
  setzeKachel(cx: number, cz: number, natur: Float32Array): void {
    this.kacheln.set(cx * 1000 + cz, natur);
    this.schmutzig.add(rk(Math.floor(cx / KJR), Math.floor(cz / KJR)));
  }

  private modellHoehe(art: number, v: number): number {
    const id = baumModellId(art, v) ?? ''; let h = this.hoehe.get(id);
    if (h === undefined) { h = baumModelle().find((m) => m.id === id)?.hoehe ?? 8; this.hoehe.set(id, h); }
    return h;
  }

  private regionBauen(rx: number, rz: number): void {
    const k = rk(rx, rz), alt = this.regionen.get(k);
    // Zustand der alten Dinge merken (nahe Fassung bleibt nah, ohne neu einzublenden)
    const warNah = new Set<string>(); if (alt) { for (const d of alt.dinge) if (d.nah) warNah.add(d.pool + '@' + Math.round(d.x * 10) + ',' + Math.round(d.z * 10)); this.regionWeg(alt); }
    const gruppe = new THREE.Group(), fernGr = new Map<string, { ding: Ding[]; geo: THREE.BufferGeometry; mat: THREE.Material; okt: boolean; x0: number; z0: number }>(), kleinGr = new Map<string, { i: number[]; geo: THREE.BufferGeometry; mat: THREE.Material; klein: boolean; x0: number; z0: number }>();
    const dinge: Ding[] = [], m4 = new THREE.Matrix4(), farbe = new THREE.Color(), kleinDaten: { liste: Float32Array; i: number; ox: number; oz: number }[] = [];
    const okt = oktBereit() && OKT_FARBE && OKT_NORMAL, oktMat = okt ? (this.oktMat ??= FABRIK.licht({ map: OKT_FARBE!, alphaTest: 0.5, roughness: 0.9, metalness: 0, userData: { okt: { nrm: OKT_NORMAL!, g: [OKT.NA, OKT.NE, OKT.EL0, OKT.EL1], z: [OKT.C / OKT.W, OKT.C / OKT.H] } } }, 1.2, undefined, 0.5, 0.5)) : null;
    const fernBaum = imposterBereit() && ATLAS ? (this.impMat ??= FABRIK.licht({ map: ATLAS, vertexColors: true, alphaTest: 0.45, alphaToCoverage: true, roughness: 0.95, metalness: 0 }, 1.2, undefined, 0.5, 0.5)) : null;
    for (let cx = rx * KJR; cx < (rx + 1) * KJR; cx++) for (let cz = rz * KJR; cz < (rz + 1) * KJR; cz++) {
      const liste = this.kacheln.get(cx * 1000 + cz); if (!liste) continue;
      const ox = cx * CH, oz = cz * CH, nebel = this.nebel(cx, cz);
      for (let i = 0; i < liste.length; i += NAT_SCHRITT) {
        const art = liste[i], v = liste[i + 6], g = liste[i + 5], key = naturSchluessel(art, v);
        const baum = istModellBaum(art), fels = art === NAT.fels && g >= 0.25; // auch Ufersteine bekommen die feine Fassung (nur Kiesel bleiben grob)
        if (baum || fels) {
          naturInstanz(liste, i, ox, oz, m4, farbe);
          const sy = Math.hypot(m4.elements[4], m4.elements[5], m4.elements[6]), h = baum ? this.modellHoehe(art, +key.split('/')[1]) * sy : (GROESSE[art] ?? 1) * g;
          let fk: string, geo: THREE.BufferGeometry | undefined, mat: THREE.Material | undefined;
          const zelle = (Math.floor(cx / ZJ) & 0xff) * 256 + (Math.floor(cz / ZJ) & 0xff) + '|'; // ferne Fassungen in Zellen zu 128 m (Sichtprüfung, Ausblenden)
          let id: string | undefined;
          if (baum) { id = baumModellId(art, +key.split('/')[1]); const z = id ? imposterZelle(id) : undefined;
            if (okt && id && oktModell(id)) { fk = zelle + 'okt'; geo = OKT_GEO ??= oktFlaeche(); mat = oktMat!; } // alle Bäume einer Zelle in einem Netz
            else { fk = zelle + 'i:' + id; if (z && fernBaum) { geo = IMP_GEO.get(id!) ?? IMP_GEO.set(id!, imposterKreuz(z)).get(id!)!; mat = fernBaum; } } }
          else { fk = zelle + 'f:' + key; const n = naturNetz(art, v, true); if (n) { geo = n.geo; mat = n.mat; } }
          const d: Ding = { x: liste[i + 1] + ox, y: liste[i + 2] + h * 0.45, z: liste[i + 3] + oz, h, m: m4.toArray(new Float32Array(16)), c: new Float32Array([farbe.r, farbe.g, farbe.b]), nah: false, seit: -1e6, baum, nebel, fern: null as unknown as FernNetz, slot: -1, pool: (baum ? 'b:' : 'f:') + key };
          d.id = id; d.dreh = liste[i + 4]; d.sy = sy; d.y0 = liste[i + 2];
          if (geo && mat) { let e = fernGr.get(fk); if (!e) fernGr.set(fk, e = { ding: [], geo, mat, okt: fk.endsWith('okt'), x0: Math.floor(cx / ZJ) * ZJ * CH, z0: Math.floor(cz / ZJ) * ZJ * CH }); e.ding.push(d); } else d.slot = -2; // ohne ferne Fassung: immer nah
          if (warNah.has(d.pool + '@' + Math.round(d.x * 10) + ',' + Math.round(d.z * 10))) { d.nah = true; d.seit = -1e6; }
          dinge.push(d);
        } else {
          const kl = KLEIN.has(art) || art === NAT.fels, n = naturNetz(art, v, art === NAT.fels); if (!n) continue; // Kiesel: grobe Felsform (bei ihrer Größe kein Unterschied)
          const zk = (Math.floor(cx / ZJ) & 0xff) * 256 + (Math.floor(cz / ZJ) & 0xff) + '|' + key; // Kleines in Zellen zu 128 m: feinere Ausblendung
          let e = kleinGr.get(zk); if (!e) kleinGr.set(zk, e = { i: [], geo: n.geo, mat: n.mat, klein: kl, x0: Math.floor(cx / ZJ) * ZJ * CH, z0: Math.floor(cz / ZJ) * ZJ * CH });
          e.i.push(kleinDaten.length); kleinDaten.push({ liste, i, ox, oz });
        }
      }
    }
    // ferne Fassungen: je Modell bzw. Felsvariante ein Netz, Überblendung je Instanz über aUeb
    const fern: FernNetz[] = [];
    for (const [, e] of fernGr) {
      const n = e.ding.length, ueb = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2), mat = instFassung(e.mat, 2, false) ?? e.mat;
      const extra: Record<string, THREE.BufferAttribute> = { aUeb: ueb }, aPos = e.okt ? new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4) : null, aOkt = e.okt ? new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4) : null;
      if (aPos && aOkt) { extra.aPos = aPos; extra.aOkt = aOkt; }
      const mesh = new THREE.InstancedMesh(teilGeo(e.geo, extra), mat, n); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      let groesst = 0;
      const fn: FernNetz = { mesh, ueb, dinge: e.ding, schmutzig: false, x0: e.x0, z0: e.z0, groesst: 0 };
      e.ding.forEach((d, s) => {
        if (aPos && aOkt) { const om = oktModell(d.id!)!; aPos.setXYZW(s, d.x, d.y0! + om.cy * d.sy!, d.z, d.sy!); aOkt.setXYZW(s, om.u0, om.v0, om.s2, d.dreh!); } // Fernbild: Mitte, Größe, Atlasfeld, Drehung (Instanzmatrix bleibt Einheit)
        else (mesh.instanceMatrix.array as Float32Array).set(d.m, s * 16);
        (mesh.instanceColor!.array as Float32Array).set(d.c, s * 3); ueb.setXY(s, d.seit, d.nah ? 1 : -1); d.fern = fn; d.slot = s; groesst = Math.max(groesst, d.h);
      });
      fn.groesst = e.okt || e.ding[0]?.baum ? Infinity : groesst;
      if (e.okt) mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(e.x0 + ZJ * CH / 2, 30, e.z0 + ZJ * CH / 2), ZJ * CH * 0.75 + 30); else mesh.computeBoundingSphere(); mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.geteilt = true; mesh.userData.teil = 'fern'; gruppe.add(mesh); fern.push(fn);
    }
    // kleine und übrige Dinge: eine Fassung; Kleines schrumpft in der Ferne (aInst = Mitte, Größe)
    const klein: Region['klein'] = [];
    for (const [zk, e] of kleinGr) {
      const key = zk.split('|')[1], n = e.i.length, inst = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), art = +key.split('/')[0], basis = GROESSE[art] ?? 1, mat = (e.klein ? instFassung(e.mat, 0, weite(art)) : null) ?? e.mat;
      const mesh = new THREE.InstancedMesh(teilGeo(e.geo, e.klein ? { aInst: inst } : {}), mat, n); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      let groesst = 0;
      e.i.forEach((j, s) => { const q = kleinDaten[j]; naturInstanz(q.liste, q.i, q.ox, q.oz, m4, farbe); mesh.setMatrixAt(s, m4); mesh.setColorAt(s, farbe); const gr = basis * q.liste[q.i + 5]; groesst = Math.max(groesst, gr); inst.setXYZW(s, q.liste[q.i + 1] + q.ox, q.liste[q.i + 2] + gr * 0.4, q.liste[q.i + 3] + q.oz, gr); });
      mesh.computeBoundingSphere(); mesh.castShadow = !e.klein; mesh.receiveShadow = true; mesh.userData.geteilt = true; mesh.userData.teil = 'klein:' + art; gruppe.add(mesh);
      klein.push({ mesh, groesst: e.klein ? groesst : Infinity, weite: weite(art), x0: e.x0, z0: e.z0 });
    }
    const r: Region = { rx, rz, gruppe, fern, klein, dinge, x0: rx * RG, z0: rz * RG };
    this.gruppe.add(gruppe); this.regionen.set(k, r);
    for (const d of dinge) if (d.nah || d.slot === -2) { d.nah = true; this.poolNimm(d); }
  }
  private regionWeg(r: Region): void {
    this.gruppe.remove(r.gruppe);
    for (const f of r.fern) f.mesh.dispose(); for (const k of r.klein) k.mesh.dispose();
    const weg = new Set(r.dinge);
    for (const [key, p] of this.pools) { const n = p.glieder.length; p.glieder = p.glieder.filter((d) => !weg.has(d)); if (p.glieder.length !== n) this.poolNeu.add(key); }
    this.regionen.delete(rk(r.rx, r.rz));
  }

  // ---------- nahe Fassungen: gemeinsame Sammlungen je Modell bzw. Felsvariante ----------
  private poolNimm(d: Ding): void {
    let p = this.pools.get(d.pool);
    if (!p) {
      const [typ, rest] = [d.pool.slice(0, 2), d.pool.slice(2)], [art, v] = rest.split('/').map(Number), quellen: Pool['quellen'] = [];
      if (typ === 'b:') { const n = baumNetz(art, v, true); if (n) quellen.push({ geo: n.holz, mat: n.matHolz }, { geo: n.laub, mat: n.matLaub }); }
      else { const n = naturNetz(art, v); if (n) quellen.push(n); }
      p = { meshes: [], uebs: [], kap: 0, glieder: [], schatten: true, quellen }; this.pools.set(d.pool, p);
    }
    p.glieder.push(d); this.poolNeu.add(d.pool);
  }
  private poolFuellen(key: string): void {
    const p = this.pools.get(key)!, n = p.glieder.length;
    if (n > p.kap) { // wachsen
      for (const m of p.meshes) { this.gruppe.remove(m); m.dispose(); }
      p.kap = Math.ceil(n * 1.5) + 16; p.meshes = []; p.uebs = [];
      for (const q of p.quellen) {
        const morph = !!q.geo.getAttribute('aMorphP'), mat = instFassung(q.mat, 1, false, morph) ?? q.mat;
        // Geomorphing: Überblendung, Mitte/Größe, Drehung/Maßstab in EINEM Instanzpuffer (WebGPU: höchstens 8 Vertex-Puffer je Netz)
        const ib = morph ? new THREE.InstancedInterleavedBuffer(new Float32Array(p.kap * 10), 10) : null, ueb = ib ? new THREE.InterleavedBufferAttribute(ib, 2, 0) : new THREE.InstancedBufferAttribute(new Float32Array(p.kap * 2), 2);
        const extra: Record<string, THREE.BufferAttribute> = { aUeb: ueb as THREE.BufferAttribute }; if (ib) { extra.aMorph = new THREE.InterleavedBufferAttribute(ib, 4, 2) as unknown as THREE.BufferAttribute; extra.aDreh = new THREE.InterleavedBufferAttribute(ib, 4, 6) as unknown as THREE.BufferAttribute; }
        const m = new THREE.InstancedMesh(teilGeo(q.geo, extra), mat, p.kap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(p.kap * 3), 3);
        m.frustumCulled = false; m.castShadow = p.schatten; m.receiveShadow = true; m.userData.geteilt = true; m.userData.teil = 'nah:' + key.split('/')[0]; this.gruppe.add(m); p.meshes.push(m); p.uebs.push(ueb);
      }
    }
    p.meshes.forEach((m, j) => {
      const ma = m.instanceMatrix.array as Float32Array, ca = m.instanceColor!.array as Float32Array, ue = p.uebs[j];
      const am = m.geometry.getAttribute('aMorph') as THREE.InterleavedBufferAttribute | undefined, ad = m.geometry.getAttribute('aDreh') as THREE.InterleavedBufferAttribute | undefined;
      p.glieder.forEach((d, s) => {
        ma.set(d.m, s * 16); ca.set(d.c, s * 3); ue.setXY(s, d.seit, d.nah ? 1 : -1);
        if (am && ad) { const e = d.m; am.setXYZW(s, d.x, d.y, d.z, d.h); ad.setXYZW(s, d.dreh ?? 0, Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])); }
      });
      if (am && ad) { am.needsUpdate = true; ad.needsUpdate = true; }
      m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; p.uebs[j].needsUpdate = true;
    });
  }

  /** je Bild: Uhr für die Überblendungen */
  schritt(): void { UHR.value = (performance.now() / 1000) % 20000; }

  /** Fassungen nach Bildgröße wählen, geänderte Regionen neu bauen (regelmäßig aus weltansicht.planen) */
  planen(kamera: THREE.Camera): void {
    this.schritt();
    let gebaut = 0;
    for (const k of [...this.schmutzig]) {
      const rx = Math.floor(k / 100) - 50, rz = (k % 100) - 50;
      // erster Bau erst, wenn alle Kacheln der Region da sind (sonst würde sie beim Laden viele Male neu gebaut); je Aufruf höchstens zwei Regionen
      if (!this.regionen.has(k)) { let alle = true; for (let cx = rx * KJR; cx < (rx + 1) * KJR && alle; cx++) for (let cz = rz * KJR; cz < (rz + 1) * KJR; cz++) if (!this.kacheln.has(cx * 1000 + cz)) { alle = false; break; } if (!alle) continue; }
      if (gebaut >= 2) break;
      this.schmutzig.delete(k); this.regionBauen(rx, rz); gebaut++;
    }
    const cam = new THREE.Vector3().setFromMatrixPosition(kamera.matrixWorld), fov = (kamera as THREE.PerspectiveCamera).fov ?? 32;
    const f = (globalThis.innerHeight || 800) / (2 * Math.tan((fov * Math.PI) / 360)); SCHRUMPF_K.value = f / PX_KLEIN; MORPH_K.value.set(f / 28, f / PX_FELS); // Felsen: ab 28 Bildpunkten gleiten die Details stufenlos weg, bei PX_FELS ist die Form genau die grobe
    const jetzt = UHR.value, reichB = 16 * f / (PX_BAUM * 0.85), reichF = 4.5 * f / (PX_FELS * 0.85), hatBild = imposterBereit();
    for (const r of this.regionen.values()) {
      const dx = Math.max(r.x0 - cam.x, 0, cam.x - (r.x0 + RG)), dz = Math.max(r.z0 - cam.z, 0, cam.z - (r.z0 + RG)), dn = Math.hypot(dx, dz, Math.max(0, cam.y - 40));
      const zd = (x0: number, z0: number): number => Math.hypot(Math.max(x0 - cam.x, 0, cam.x - (x0 + ZJ * CH)), Math.max(z0 - cam.z, 0, cam.z - (z0 + ZJ * CH)), Math.max(0, cam.y - 40));
      for (const k of r.klein) if (k.groesst !== Infinity) k.mesh.visible = zd(k.x0, k.z0) < Math.min(k.groesst * SCHRUMPF_K.value, SCHRUMPF_MAX.value * k.weite); // ganz geschrumpft: gar nicht zeichnen (je Zelle zu 128 m)
      for (const fn of r.fern) if (fn.groesst !== Infinity) fn.mesh.visible = zd(fn.x0, fn.z0) < fn.groesst * f / 1.5; // ferne Felsen erst unter 1,5 Bildpunkten weglassen
      if (dn > Math.max(reichB, reichF) && !r.dinge.some((d) => d.nah && d.slot !== -2)) continue;
      for (const d of r.dinge) {
        if (d.slot === -2) continue;
        const dist = Math.hypot(d.x - cam.x, d.y - cam.y, d.z - cam.z), px = (d.h * f) / Math.max(1, dist), grenze = (d.baum ? PX_BAUM : PX_FELS) * (d.nah ? 0.85 : 1);
        const soll = px >= grenze || (d.baum && !hatBild); // auch im Nebel nach Bildgröße (sonst sähe man aus dem Nebel heraus große Fernbilder)
        if (soll === d.nah) continue;
        d.nah = soll; d.seit = jetzt; d.fern.ueb.setXY(d.slot, jetzt, soll ? 1 : -1); d.fern.schmutzig = true;
        if (soll) { if (!this.pools.get(d.pool)?.glieder.includes(d)) this.poolNimm(d); else this.poolNeu.add(d.pool); }
        else this.poolNeu.add(d.pool); // bleibt zum Ausblenden in der Sammlung, bis die Überblendung vorbei ist
      }
      for (const fn of r.fern) if (fn.schmutzig) { fn.ueb.needsUpdate = true; fn.schmutzig = false; }
    }
    // ausgeblendete nahe Fassungen nach der Überblendung entfernen
    for (const [key, p] of this.pools) { const n = p.glieder.length; p.glieder = p.glieder.filter((d) => d.nah || jetzt - d.seit < UEB_DAUER + 0.1); if (p.glieder.length !== n) this.poolNeu.add(key); }
    for (const key of this.poolNeu) this.poolFuellen(key); this.poolNeu.clear();
  }
  /** Messung: Dreiecke je Teil (sichtbare Netze, ohne Sichtprüfung) */
  messen(): Record<string, number> {
    const r: Record<string, number> = {};
    this.gruppe.traverseVisible((o) => { const m = o as THREE.InstancedMesh; if (!m.isInstancedMesh) return; const g = m.geometry, t = (g.index ? g.index.count : g.getAttribute('position').count) / 3; const k = (m.userData.teil as string) ?? '?'; r[k] = (r[k] ?? 0) + Math.round(t * m.count); });
    return r;
  }
  /** Nebel neu prüfen (nach dem Erkunden): Bäume in nun erkundeten Kacheln dürfen nah werden */
  nebelNeu(): void { for (const r of this.regionen.values()) for (const d of r.dinge) if (d.nebel) d.nebel = this.nebel(Math.floor(d.x / CH), Math.floor(d.z / CH)); }
  ende(): void { for (const r of [...this.regionen.values()]) this.regionWeg(r); for (const p of this.pools.values()) for (const m of p.meshes) m.dispose(); this.pools.clear(); }
}
const IMP_GEO = new Map<string, THREE.BufferGeometry>();
let OKT_GEO: THREE.BufferGeometry | null = null;
