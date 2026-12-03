import * as THREE from 'three';
import { CH, WR, NZ, NN, h3, bodenHoehe, eckeHoehe } from '@runeboom/core';
import { zuGruppe, becken, weg, WASSER, LAVA, ZEIT, FABRIK, GRAS_FOKUS, LICHT_U, UEB_KANAELE, WALD_MASKE, uebFassung } from './grafik.ts';
import { baueNatur, type BaumInstanzen } from './natur.ts';
import { ATLAS, imposterBereit, imposterZelle, imposterKreuz } from './imposter.ts';
import { baumModellId, baumNetz } from './baeume.ts';
import { bauChunk, uebersicht, type ChunkDaten, type UebersichtDaten } from './chunk.ts';
import { Bewuchs } from './bewuchs.ts';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bodenTex, bodenDetailTex } from './texturen.ts';
import { WEG_FOTO } from './boden.ts';
import WeltRechner from './welt.worker.ts?worker&inline';

/**
 * Die Welt auf dem Bildschirm: Kacheln (32 × 32) werden im Hintergrund gebaut, die nächsten zuerst;
 * weiter weg zeigt eine grobe Übersicht die ganze Welt; über dem Unerkundeten liegt Bodennebel.
 */
/** Bodengewichte aB1–aB5 und Straßenband aWeg in EINEM verschränkten Puffer: WebGPU erlaubt nur 8 Vertex-Puffer je Netz
 *  (Lage, Normale, Farbe, UV + Gewichte); getrennte Attribute würden die Grenze sprengen und der Boden bliebe ohne Fotoböden */
function bodenGewichteSetzen(geo: THREE.BufferGeometry, b: { b1?: Float32Array; b2?: Float32Array; b3?: Float32Array; b4?: Float32Array; b5?: Float32Array; weg?: Float32Array }): void {
  const teile = [b.b1!, b.b2!, b.b3!, b.b4!, b.b5!, b.weg!], n = teile[0].length / 4, d = new Float32Array(n * 24);
  for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) { const q = teile[k], o = i * 24 + k * 4, j = i * 4; d[o] = q[j]; d[o + 1] = q[j + 1]; d[o + 2] = q[j + 2]; d[o + 3] = q[j + 3]; }
  const ib = new THREE.InterleavedBuffer(d, 24);
  ['aB1', 'aB2', 'aB3', 'aB4', 'aB5', 'aWeg'].forEach((name, k) => geo.setAttribute(name, new THREE.InterleavedBufferAttribute(ib, 4, k * 4)));
}
export class WeltAnsicht {
  readonly gruppe = new THREE.Group();
  /** Bewuchs der ganzen Welt (einmal erzeugt; bewuchs.ts) */
  readonly bewuchs = new Bewuchs();
  private naturOffen: number[] | null = null; private naturInArbeit = new Set<number>(); private naturNeu = new Set<number>();
  uebersicht: UebersichtDaten | null = null;
  private NCH = (2 * WR) / CH;
  /** geladene Kacheln; stufe 1 = Boden ohne Pflanzen (fern), 2 = Bäume in ganzen Voxeln (mittel), 3 = alles (nah) */
  private geladen = new Map<number, { grp: THREE.Group; extra: THREE.Object3D[]; cx: number; cz: number; stufe: number; gras: THREE.Object3D[]; lodNah: THREE.Object3D[]; lodFern: THREE.Object3D[]; lodWeit: THREE.Object3D[]; klein: THREE.Object3D[]; lodZ?: number; kleinAn?: boolean; baeume: BaumInstanzen[]; baumLod?: number; baumUeb?: { von: number; nach: number }; offen?: boolean }>();
  private inArbeit = new Set<number>();
  private rechner: Worker[] = [];
  private frei: Worker[] = [];
  private gen = 1;
  private maske = new Uint8Array(this.NCH * this.NCH);
  private maskeTex = new THREE.DataTexture(this.maske, this.NCH, this.NCH, THREE.RedFormat, THREE.UnsignedByteType);
  private uebersichtMesh: THREE.Mesh | null = null;
  private neuBauen = new Set<number>();
  private nebelSchichten: THREE.Mesh[] = [];
  private nebelMaske = new Uint8Array(NN * NN);
  private nebelTex = new THREE.DataTexture(this.nebelMaske, NN, NN, THREE.RedFormat, THREE.UnsignedByteType);
  readonly NEBEL_U = { uZeit: ZEIT, uMaske: { value: this.nebelTex }, uFarbe: { value: new THREE.Color('#efe9dd') }, uDichte: { value: 0.24 }, uDunst: { value: 0 } };
  private UEBER: THREE.Material;
  private BODEN: THREE.Material;
  private dampfMat: THREE.Material[] | null = null;
  onUebersicht: () => void = () => {};
  /** Änderungen am Bewuchs einer Kachel (gefällte Bäume, abgebaute Felsen) */
  aenderungen: (cx: number, cz: number) => [number, number, string][] = () => [];
  /** geebnete Höhen in und um eine Kachel */
  hoehen: (cx: number, cz: number) => [number, number, number][] = () => [];
  private trampel: number[] = []; private bauten: number[] = []; private trampelKarte = new Map<string, { cx: number; cz: number; sig: string }>();
  private siedlungKacheln(l: number[], b: number[]): Map<string, { cx: number; cz: number; sig: string }> {
    const m = new Map<string, { cx: number; cz: number; sig: string }>(), add = (x0: number, x1: number, z0: number, z1: number, sig: string): void => {
      for (let cx = Math.floor(x0 / CH); cx <= Math.floor(x1 / CH); cx++) for (let cz = Math.floor(z0 / CH); cz <= Math.floor(z1 / CH); cz++) { const k = cx + ',' + cz, e = m.get(k); if (e) e.sig += sig; else m.set(k, { cx, cz, sig }); }
    };
    for (let i = 0; i < l.length; i += 5) add(Math.min(l[i], l[i + 2]) - 3, Math.max(l[i], l[i + 2]) + 3, Math.min(l[i + 1], l[i + 3]) - 3, Math.max(l[i + 1], l[i + 3]) + 3, l.slice(i, i + 5).map((v) => Math.round(v * 10)).join(',') + ';');
    for (let i = 0; i < b.length; i += 5) add(b[i] - 5, b[i] + b[i + 2] + 5, b[i + 1] - 5, b[i + 1] + b[i + 3] + 5, 'b' + b.slice(i, i + 5).join(',') + ';');
    return m;
  }
  /** Trampelpfade und Gebäudegrundrisse (trampel.ts) setzen; betroffene, schon gebaute Kacheln werden neu gebaut */
  setzeTrampel(l: number[], bauten: number[] = [], neuBauen = true): void {
    const alt = this.trampelKarte; this.trampel = l; this.bauten = bauten; this.trampelKarte = this.siedlungKacheln(l, bauten);
    if (!neuBauen) return;
    for (const [k, e] of this.trampelKarte) if (alt.get(k)?.sig !== e.sig) this.kachelNeu(e.cx, e.cz);
    for (const [k, e] of alt) if (!this.trampelKarte.has(k)) this.kachelNeu(e.cx, e.cz);
  }
  /** Straßen von den Rissen zur Burg (Spiel.strassen); Kacheln, die eine Straße berühren, werden neu gebaut */
  private strassen: number[][] = []; private strassenSig = '';
  setzeStrassen(l: number[][], neuBauen = true): void {
    const sig = l.map((p) => p.length + ':' + p.slice(0, 4).join(',')).join('|'); if (sig === this.strassenSig) return;
    const alt = this.strassen; this.strassen = l; this.strassenSig = sig; this.strassenWald(); this.strassenFern();
    if (!neuBauen) return;
    const ks = new Set<number>(); for (const p of [...alt, ...l]) for (let i = 0; i < p.length; i += 2) for (const dx of [-4, 4]) for (const dz of [-4, 4]) ks.add(Math.floor((p[i] + dx) / CH) * 1000 + Math.floor((p[i + 1] + dz) / CH));
    for (const k of ks) { const cx = Math.round(k / 1000); this.kachelNeu(cx, k - cx * 1000); }
  }
  /** Straßen in der Fernsicht: Band über der Übersicht (unter geladenen Kacheln ausgeblendet, dort zeichnet der Boden sie selbst) */
  private strassenNetz: THREE.Mesh | null = null;
  private strassenFern(): void {
    if (this.strassenNetz) { weg(this.strassenNetz); this.strassenNetz = null; }
    if (!WEG_FOTO.tex || !this.strassen.length) return;
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], hb = 1.35, L = 1.5 * 2.7 * 1.72;
    const hoeheUeb = (x: number, z: number): number => { const gx = (x + WR) / 4, gz = (z + WR) / 4, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, e = (a: number, b: number) => eckeHoehe(-WR + a * 4, -WR + b * 4); return (e(i, j) * (1 - fx) + e(i + 1, j) * fx) * (1 - fz) + (e(i, j + 1) * (1 - fx) + e(i + 1, j + 1) * fx) * fz; };
    for (const p of this.strassen) {
      let s0 = 0; const n = p.length / 2, b = pos.length / 3;
      for (let k = 0; k < n; k++) {
        const a = Math.max(0, k - 1), c = Math.min(n - 1, k + 1), dx = p[c * 2] - p[a * 2], dz = p[c * 2 + 1] - p[a * 2 + 1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, x = p[k * 2], z = p[k * 2 + 1];
        if (k) s0 += Math.hypot(x - p[k * 2 - 2], z - p[k * 2 - 1]);
        for (const sgn of [-1, 1]) { const qx = x + nx * hb * sgn, qz = z + nz * hb * sgn; pos.push(qx, Math.max(bodenHoehe(qx, qz), hoeheUeb(qx, qz)) + 0.35, qz); nor.push(0, 1, 0); uv.push(s0 / L, sgn < 0 ? 0.2 : 0.8); }
        if (k) { const v = b + k * 2; idx.push(v - 2, v, v - 1, v - 1, v, v + 1); }
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeBoundingSphere();
    const mat = this.STRASSE_MAT ??= FABRIK.licht({ map: WEG_FOTO.tex, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 1.2, this.maskeTex, 0.25);
    this.strassenNetz = new THREE.Mesh(geo, mat); this.strassenNetz.receiveShadow = true; this.gruppe.add(this.strassenNetz);
  }
  private STRASSE_MAT?: THREE.Material;
  /** grober Wald (Fernsicht): Bäume auf den Straßen ausblenden, wie in den Kacheln (chunk.ts) */
  private strassenWald(): void {
    if (!this.wald) return; const gesehen = new Set<number>();
    for (const p of this.strassen) for (let i = 0; i + 3 < p.length; i += 2) {
      const x0 = p[i], z0 = p[i + 1], x1 = p[i + 2], z1 = p[i + 3], l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(l / 0.7));
      for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) { const bx = Math.floor(x) + dx, bz = Math.floor(z) + dz, key = bx * 4096 + bz; if (gesehen.has(key) || Math.hypot(bx + 0.5 - x, bz + 0.5 - z) > 2.3) continue; gesehen.add(key); this.grobDeko(bx, bz, false); } }
    }
  }
  private strassenFuer(cx: number, cz: number): number[] {
    const aus: number[] = [], x0 = cx * CH - 8, x1 = (cx + 1) * CH + 8, z0 = cz * CH - 8, z1 = (cz + 1) * CH + 8;
    for (const p of this.strassen) { let drin = false; for (let i = 0; i < p.length && !drin; i += 2) drin = p[i] >= x0 && p[i] <= x1 && p[i + 1] >= z0 && p[i + 1] <= z1; if (drin) aus.push(p.length / 2, ...p); }
    return aus;
  }
  private pfade(cx: number, cz: number): number[] {
    const aus: number[] = [], x0 = cx * CH - 3, x1 = (cx + 1) * CH + 3, z0 = cz * CH - 3, z1 = (cz + 1) * CH + 3, l = this.trampel;
    for (let i = 0; i < l.length; i += 5) if (Math.max(l[i], l[i + 2]) >= x0 && Math.min(l[i], l[i + 2]) <= x1 && Math.max(l[i + 1], l[i + 3]) >= z0 && Math.min(l[i + 1], l[i + 3]) <= z1) aus.push(l[i], l[i + 1], l[i + 2], l[i + 3], l[i + 4]);
    return aus;
  }
  private bautenFuer(cx: number, cz: number): number[] {
    const aus: number[] = [], x0 = cx * CH - 6, x1 = (cx + 1) * CH + 6, z0 = cz * CH - 6, z1 = (cz + 1) * CH + 6, b = this.bauten;
    for (let i = 0; i < b.length; i += 5) if (b[i] + b[i + 2] >= x0 && b[i] <= x1 && b[i + 1] + b[i + 3] >= z0 && b[i + 1] <= z1) aus.push(b[i], b[i + 1], b[i + 2], b[i + 3], b[i + 4]);
    return aus;
  }
  /** grober Wald: jeder Baum der Welt als einfacher Stamm + Krone, sofort sichtbar */
  /** in Bereiche zu 256 × 256 geteilt, damit nur Sichtbares gezeichnet wird; wirft keine Schatten (nah stehen die feinen Bäume) */
  private wald: { teile: { mesh: THREE.InstancedMesh; orig: Float32Array }[]; index: Map<number, { ms: number[]; j: number }> } | null = null;
  private frustum = new THREE.Frustum(); private pm = new THREE.Matrix4();

  constructor(private scene: THREE.Scene, private seed: number, private erkundet: Uint8Array) {
    this.maskeTex.magFilter = this.maskeTex.minFilter = THREE.NearestFilter; this.maskeTex.needsUpdate = true;
    this.nebelTex.magFilter = this.nebelTex.minFilter = THREE.LinearFilter;
    const mt = this.maskeTex;
    this.UEBER = FABRIK.licht({ vertexColors: true, map: bodenDetailTex(), roughness: 0.96 }, 1.2, mt, 0.25, 0, 0, false, true); // wie der nahe Boden: Fotoböden (grobe Mip-Stufen), damit am Rand der Kacheln nichts springt
    this.BODEN = FABRIK.licht({ vertexColors: true, map: bodenDetailTex(), roughness: 0.97, metalness: 0 }, 1.2, undefined, 0.5, 0, 0, false, true);
    const zahl = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 1));
    try { for (let i = 0; i < zahl; i++) { const w = new WeltRechner(); w.onmessage = (e) => this.antwort(w, e.data); w.postMessage({ art: 'seed', seed }); this.rechner.push(w); this.frei.push(w); } }
    catch (e) { console.warn('Kein Hintergrund-Rechner, baue auf der Seite', e); }
    scene.add(this.gruppe); this.gruppe.add(this.bewuchs.gruppe);
    this.bewuchs.nebel = (cx, cz) => this.imNebel({ cx, cz });
    this.auftrag({ art: 'uebersicht' });
  }
  ende(): void { this.bewuchs.ende(); for (const w of this.rechner) w.terminate(); this.gen++; weg(this.gruppe); for (const n of this.nebelSchichten) weg(n); }

  private auftrag(msg: { art: string; cx?: number; cz?: number; stufe?: number }): boolean {
    const m: any = { ...msg, gen: this.gen }; if (m.art === 'chunk') m.teile = 'boden'; if (m.art === 'chunk' || m.art === 'natur') { m.aend = this.aenderungen(m.cx, m.cz); m.hoehen = this.hoehen(m.cx, m.cz); m.pfade = this.pfade(m.cx, m.cz); m.bauten = this.bautenFuer(m.cx, m.cz); m.strassen = this.strassenFuer(m.cx, m.cz); }
    const w = this.frei.pop(); if (w) { w.postMessage(m); return true; }
    if (!this.rechner.length) { setTimeout(() => { if (m.art === 'natur') { this.naturFertig(m.cx!, m.cz!, bauChunk(m.cx!, m.cz!, m.aend, 3, m.pfade, m.bauten, m.strassen, 'natur').natur); return; } if (m.art === 'chunk') this.chunkFertig(m.cx!, m.cz!, bauChunk(m.cx!, m.cz!, m.aend, m.stufe ?? 3, m.pfade, m.bauten, m.strassen, 'boden'), m.stufe ?? 3); else this.uebersichtFertig(uebersicht()); }, 0); return true; }
    return false;
  }
  private antwort(w: Worker, m: any): void {
    this.frei.push(w);
    if (m.gen !== this.gen) return;
    if (m.art === 'chunk') this.chunkFertig(m.cx, m.cz, m.r, m.stufe ?? 3);
    if (m.art === 'uebersicht') this.uebersichtFertig(m.u);
    if (m.art === 'natur') for (const e of m.teil) this.naturFertig(e.cx, e.cz, e.natur);
    this.naturPumpe();
  }
  private chunkFertig(cx: number, cz: number, r: ChunkDaten, stufe = 3): void {
    const k = cx * 1000 + cz; this.inArbeit.delete(k);
    // im Bild: neue Kachel blendet ein, eine alte Fassung blendet aus (kein Aufpoppen); außerhalb sofort
    const alt = this.geladen.get(k), weich = !!alt && this.kachelImBild(alt); // im Bild: alte Fassung blendet aus, neue ein (kein Aufpoppen)
    if (alt) { alt.extra.forEach(weg); if (!weich) weg(alt.grp); }
    if (this.neuBauen.has(k)) { this.neuBauen.delete(k); setTimeout(() => this.kachelNeu(cx, cz), 0); }
    const grp = new THREE.Group(); grp.position.set(cx * CH, 0, cz * CH); let bodenM: THREE.Mesh | null = null;
    const netz = zuGruppe(r.grob, 1); if (stufe < 3) netz.traverse((o) => { o.castShadow = false; }); grp.add(netz);
    if (r.boden) { // glatter Boden (Foto-Look)
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(r.boden.p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(r.boden.n, 3)); geo.setAttribute('color', new THREE.BufferAttribute(r.boden.c, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(r.boden.uv, 2)); if (r.boden.b1) bodenGewichteSetzen(geo, r.boden); geo.setIndex(new THREE.BufferAttribute(r.boden.i, 1));
      geo.computeBoundingSphere(); const m = new THREE.Mesh(geo, this.BODEN); m.castShadow = stufe >= 3; m.receiveShadow = true; grp.add(m); bodenM = m;
    }
    const gras: THREE.Object3D[] = [], lodNah: THREE.Object3D[] = [], lodFern: THREE.Object3D[] = [], lodWeit: THREE.Object3D[] = [], klein: THREE.Object3D[] = [];
    const baeume: BaumInstanzen[] = [];
    if (r.natur.length) for (const o of baueNatur(r.natur, stufe >= 3, baeume)) { grp.add(o); if (o.userData.gras) gras.push(o); if (o.userData.lod === 'nah') lodNah.push(o); else if (o.userData.lod === 'fern') lodFern.push(o); else if (o.userData.lod === 'weit') lodWeit.push(o); if (o.userData.klein) klein.push(o); }
    const extra: THREE.Object3D[] = [];
    if (r.wasser.length) extra.push(becken(r.wasser, WASSER)); if (r.lava.length) { extra.push(becken(r.lava, LAVA)); if (stufe >= 2 && this.detail >= 0.7) for (const [lage, hoch] of [[0, 0.55], [1, 1.5]]) { const d = becken(r.lava, (this.dampfMat ??= [FABRIK.dampf(0), FABRIK.dampf(1)])[lage]); d.position.y = hoch; d.renderOrder = 6; extra.push(d); } } // Dampf: zwei Schichten über der Lava
    for (const e of extra) this.gruppe.add(e);
    this.gruppe.add(grp); for (const b of baeume) for (let i = 0; i < b.m.length; i += 16) { b.m[i + 12] += cx * CH; b.m[i + 14] += cz * CH; } // Kachel → Welt
    const eintrag = { grp, extra, cx, cz, stufe, gras, lodNah, lodFern, lodWeit, klein, baeume } as WeltAnsicht['geladen'] extends Map<number, infer E> ? E : never;
    this.geladen.set(k, eintrag);
    // Bäume: im Bild übernimmt die neue Kachel die bisherige Darstellung (alte Kachel oder Fernbild), planen() blendet dann weich um; außerhalb gleich die richtige Stufe
    eintrag.baumLod = this.kachelImBild(eintrag) ? (alt ? (alt.baumUeb?.nach ?? alt.baumLod ?? -1) : -1) : this.baumZiel(eintrag, -2);
    if (this.lz) this.sichtKachel(eintrag, this.lz, this.ld, false, [], [], true);
    // Überblendungen sammeln und je Bild gemeinsam starten (planen), damit viele Kacheln auf einmal nicht die vier Kanäle verdrängen
    if (weich) { this.warte.ein.push(grp); this.warte.aus.push(alt!.grp); this.warte.ende.push(() => weg(alt!.grp)); }
    else if (!alt && this.kachelImBild(eintrag)) { for (const c of grp.children) if (c !== bodenM && c.visible) { this.warte.ein.push(c); c.visible = false; c.userData.warteSicht = true; } } // neue Kachel im Bild: Pflanzen und Felsen blenden ein (der Boden ist sofort da, sonst schiene nichts durch)
    this.maskeSetzen(this.geladen.get(k)!); this.poolBauen();
  }
  /** Ganzwelt-Wald (Bildkarten) nur dort, wo die Kachel keine 3D-Bäume zeigt; Übersichtsboden unter jeder geladenen Kachel aus */
  private maskeSetzen(g: { cx: number; cz: number; stufe: number; baumLod?: number }, wert?: number): void {
    this.maske[(g.cz + this.NCH / 2) * this.NCH + (g.cx + this.NCH / 2)] = wert ?? (g.stufe >= 2 && (g.baumLod ?? -1) >= 0 ? (g.stufe >= 3 ? 255 : 210) : 128); this.maskeTex.needsUpdate = true;
  }
  /** Liegt die ganze Kachel noch im Nebel? Dort reichen die Fernbilder des Ganzwelt-Walds (nur Kronen ragen heraus) */
  private imNebel(g: { cx: number; cz: number }): boolean {
    const i0 = (g.cx * CH + WR) / NZ, j0 = (g.cz * CH + WR) / NZ, n = CH / NZ;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (this.erkundet[(i0 + a) * NN + j0 + b]) return false;
    return true;
  }
  /** Bäume einer Kachel: 0 = 3D (eine einzige, feine Fassung), -1 = Fernbild des Ganzwelt-Walds. 3D genau dann, wenn die Kachel vollständig gebaut ist
   *  (Stufe 3, fester Umkreis unabhängig vom Zoom); der Wechsel am Rand blendet weich über. Im Nebel immer Fernbild. */
  private baumZiel(g: { cx: number; cz: number; stufe?: number }, _alt: number): number {
    return this.imNebel(g) || (g.stufe ?? 3) < 3 ? -1 : 0; // Bäume gehören zur vollständigen Kachel: gleiche Grenze, kein eigener Umkreis
  }
  /** Bäume dieser Kacheln wechseln weich die Fassung: alte Instanzen (oder das Fernbild über die Wald-Maske) blenden aus, neue ein; danach zurück in die Sammlung */
  private baumUmblenden(liste: (WeltAnsicht['geladen'] extends Map<number, infer E> ? E : never)[]): void {
    const ziele = liste.map((g) => this.baumZiel(g, g.baumLod ?? -1)), ein: THREE.InstancedMesh[] = [], aus: THREE.InstancedMesh[] = [];
    const sammeln = (lod: number, nachGruppe: Map<string, { b: BaumInstanzen[] }>, g: typeof liste[number]): void => { if (lod < 0) return; for (const b of g.baeume) { const k = b.art + '/' + b.v + '/' + lod; let e = nachGruppe.get(k); if (!e) nachGruppe.set(k, e = { b: [] }); e.b.push(b); } };
    const alt = new Map<string, { b: BaumInstanzen[] }>(), neu = new Map<string, { b: BaumInstanzen[] }>();
    liste.forEach((g, i) => { g.baumUeb = { von: g.baumLod ?? -1, nach: ziele[i] }; sammeln(g.baumUeb.von, alt, g); sammeln(g.baumUeb.nach, neu, g); });
    const netze = (m: Map<string, { b: BaumInstanzen[] }>, ziel: THREE.InstancedMesh[]): void => {
      for (const [k, e] of m) {
        const [art, v, lod] = k.split('/').map(Number), netz = baumNetz(art, v, lod === 0 ? true : lod === 1 ? false : 'weit'); if (!netz) continue;
        const n = e.b.reduce((s, b) => s + b.m.length / 16, 0); if (!n) continue;
        for (const [geo, mat] of [[netz.holz, netz.matHolz], [netz.laub, netz.matLaub]] as [THREE.BufferGeometry, THREE.Material][]) {
          const im = new THREE.InstancedMesh(geo, mat, n); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
          let o = 0; for (const b of e.b) { (im.instanceMatrix.array as Float32Array).set(b.m, o * 16); (im.instanceColor.array as Float32Array).set(b.c, o * 3); o += b.m.length / 16; }
          im.frustumCulled = false; im.castShadow = lod === 0; im.receiveShadow = true; im.userData.geteilt = true; this.gruppe.add(im); ziel.push(im);
        }
      }
    };
    netze(alt, aus); netze(neu, ein);
    // Fernbild: vom 3D-Baum zum Bild blendet das Bild ein, vom Bild zum 3D-Baum aus (Pixelmuster passend zu den 3D-Fassungen)
    const maske = (u: number): void => { for (const g of liste) { const w = g.baumUeb; if (!w) continue; if (w.von < 0 && w.nach >= 0) this.maskeSetzen(g, WALD_MASKE.aus(u)); else if (w.von >= 0 && w.nach < 0) this.maskeSetzen(g, WALD_MASKE.ein(u)); } };
    maske(0);
    this.ueberblenden(ein, aus, () => {
      for (const m of [...ein, ...aus]) { this.gruppe.remove(m); m.dispose(); }
      for (const g of liste) { if (!g.baumUeb) continue; g.baumLod = g.baumUeb.nach; g.baumUeb = undefined; this.maskeSetzen(g); }
      this.poolBauen();
    }, 0.9, false, maske);
  }
  /** gemeinsame Baum-Sammlungen: je Modell (Art/Variante) und Detailstufe ein Instanznetz für Holz und Laub – wenige Zeichenaufrufe, unabhängig von der Kachelzahl */
  private pool = new Map<string, { holz: THREE.InstancedMesh; laub: THREE.InstancedMesh; kap: number }>();
  private lz: THREE.Vector3 | null = null;
  private poolBauen(): void {
    const zahl = new Map<string, number>(), key = (b: BaumInstanzen, lod: number) => b.art + '/' + b.v + '/' + lod;
    for (const g of this.geladen.values()) if ((g.baumLod ?? -1) >= 0 && !g.baumUeb) for (const b of g.baeume) { const k = key(b, g.baumLod!); zahl.set(k, (zahl.get(k) ?? 0) + b.m.length / 16); }
    for (const [k, n] of zahl) {
      let p = this.pool.get(k); if (p && p.kap >= n) continue;
      if (p) { this.gruppe.remove(p.holz, p.laub); p.holz.dispose(); p.laub.dispose(); }
      const [art, v, lod] = k.split('/').map(Number), netz = baumNetz(art, v, lod === 0 ? true : lod === 1 ? false : 'weit'); if (!netz) continue;
      const kap = Math.ceil(n * 1.5) + 16;
      const mk = (geo: THREE.BufferGeometry, mat: THREE.Material): THREE.InstancedMesh => { const m = new THREE.InstancedMesh(geo, mat, kap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(kap * 3), 3); m.frustumCulled = false; m.castShadow = lod === 0; m.receiveShadow = true; m.count = 0; m.userData.geteilt = true; this.gruppe.add(m); return m; };
      p = { holz: mk(netz.holz, netz.matHolz), laub: mk(netz.laub, netz.matLaub), kap }; this.pool.set(k, p);
    }
    const voll = new Map<string, number>();
    for (const g of this.geladen.values()) if ((g.baumLod ?? -1) >= 0 && !g.baumUeb) for (const b of g.baeume) {
      const k = key(b, g.baumLod!), p = this.pool.get(k); if (!p) continue; const o = voll.get(k) ?? 0;
      for (const m of [p.holz, p.laub]) { (m.instanceMatrix.array as Float32Array).set(b.m, o * 16); (m.instanceColor!.array as Float32Array).set(b.c, o * 3); }
      voll.set(k, o + b.m.length / 16);
    }
    for (const [k, p] of this.pool) { const n = voll.get(k) ?? 0; for (const m of [p.holz, p.laub]) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; } }
  }
  private uebersichtFertig(u: UebersichtDaten): void {
    this.uebersicht = u;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(u.p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(u.n, 3)); geo.setAttribute('color', new THREE.BufferAttribute(u.c, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(u.uv, 2)); if (u.b1) { bodenGewichteSetzen(geo, u); } geo.setIndex(new THREE.BufferAttribute(u.i, 1));
    this.uebersichtMesh = new THREE.Mesh(geo, this.UEBER); this.uebersichtMesh.receiveShadow = true; this.gruppe.add(this.uebersichtMesh);
    void this.baueWald; // ersetzt durch den Welt-Bewuchs (bewuchs.ts)
    this.baueNebel(); this.onUebersicht();
  }
  /** freie Rechner mit Bewuchs-Aufträgen füllen (auch direkt, sobald ein Rechner fertig ist – nicht erst im nächsten Bild) */
  private naturPumpe(): void {
    while (this.naturOffen?.length && this.frei.length) {
      // bis zu 16 Kacheln je Auftrag (weniger Rundreisen zum Hauptfaden)
      const teil: { cx: number; cz: number; aend: unknown; hoehen: unknown; pfade: unknown; bauten: unknown; strassen: unknown }[] = [];
      while (this.naturOffen.length && teil.length < 16) {
        const k = this.naturOffen.shift()!, cx = Math.round(k / 1000), cz = k - cx * 1000;
        if (this.naturInArbeit.has(k)) { this.naturNeu.add(k); continue; }
        this.naturInArbeit.add(k); teil.push({ cx, cz, aend: this.aenderungen(cx, cz), hoehen: this.hoehen(cx, cz), pfade: this.pfade(cx, cz), bauten: this.bautenFuer(cx, cz), strassen: this.strassenFuer(cx, cz) });
      }
      if (!teil.length) break;
      const w = this.frei.pop()!; w.postMessage({ art: 'natur', gen: this.gen, teil });
    }
    if (!this.rechner.length && this.naturOffen?.length) { const k = this.naturOffen.shift()!, cx = Math.round(k / 1000), cz = k - cx * 1000; this.naturFertig(cx, cz, bauChunk(cx, cz, this.aenderungen(cx, cz), 3, this.pfade(cx, cz), this.bautenFuer(cx, cz), this.strassenFuer(cx, cz), 'natur').natur); }
  }
  private naturFertig(cx: number, cz: number, natur: Float32Array): void {
    const k = cx * 1000 + cz; this.naturInArbeit.delete(k); this.bewuchs.setzeKachel(cx, cz, natur);
    if (this.naturNeu.has(k)) { this.naturNeu.delete(k); this.naturOffen?.unshift(k); }
  }
  /** Kachel neu bauen (z. B. nach dem Fällen eines Baums); die alte bleibt stehen, bis die neue fertig ist. Der Bewuchs der Kachel wird immer erneuert. */
  kachelNeu(cx: number, cz: number): void {
    const k = cx * 1000 + cz;
    if (this.naturInArbeit.has(k)) this.naturNeu.add(k); else if (this.naturOffen && !this.naturOffen.includes(k)) this.naturOffen.unshift(k);
    if (this.inArbeit.has(k)) { this.neuBauen.add(k); return; }
    if (!this.geladen.has(k)) return;
    if (this.auftrag({ art: 'chunk', cx, cz, stufe: this.geladen.get(k)!.stufe })) this.inArbeit.add(k); else this.neuBauen.add(k);
  }
  private baueWald(liste: Float32Array): void {
    const n = liste.length / 4;
    const mat = FABRIK.licht({ roughness: 0.92, vertexColors: true }, 1.2, this.maskeTex, -1);
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    // Kronen aus der Ferne: weich ausgebeulte Eiform statt Würfel (etwa 50 Dreiecke), unten dunkler, oben heller
    let kron: THREE.BufferGeometry = new THREE.SphereGeometry(0.5, 6, 4); kron.deleteAttribute('uv'); kron.deleteAttribute('normal'); kron = mergeVertices(kron, 1e-4);
    { const p = kron.getAttribute('position'), cc = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.16 * Math.sin(x * 11 + z * 7) * Math.cos(y * 9 + x * 5); p.setXYZ(i, x * f, y * f + 0.5, z * f); const k = 0.62 + 0.55 * Math.min(1, Math.max(0, y + 0.5)); cc[3 * i] = cc[3 * i + 1] = cc[3 * i + 2] = k; }
      kron.setAttribute('color', new THREE.BufferAttribute(cc, 3)); kron.computeVertexNormals(); }
    { const b = box.getAttribute('position'), cc = new Float32Array(b.count * 3).fill(1); box.setAttribute('color', new THREE.BufferAttribute(cc, 3)); }
    const BER = 512, NB = Math.ceil((2 * WR) / BER), bereich = (x: number, z: number) => Math.min(NB - 1, Math.max(0, Math.floor((x + WR) / BER))) * NB + Math.min(NB - 1, Math.max(0, Math.floor((z + WR) / BER)));
    const zahl = new Array(NB * NB).fill(0);
    for (let i = 0; i < n; i++) zahl[bereich(liste[i * 4], liste[i * 4 + 2])]++;
    const m = new THREE.Matrix4(), c = new THREE.Color(), index = new Map<number, { ms: number[]; j: number }>();
    // Maße je Art: Stammhöhe, Kronenbreite, Kronenhöhe, Farben
    const ART: Record<number, [number, number, number, string, string]> = {
      0: [4.2, 5.6, 5.0, '#5e4128', '#4a7a36'], 1: [1.5, 3.8, 10.5, '#4d3522', '#2c5636'], 2: [4.2, 5.4, 4.8, '#5e4128', '#bf6a2a'],
      3: [4.2, 5.4, 4.8, '#5e4128', '#5b4e8a'], 4: [0, 2.6, 1.8, '#5e4128', '#4f8a3c'], 5: [6, 0, 0, '#3b302a', '#3b302a'], 9: [0, 2.6, 1.6, '#7d776f', '#8c867f']
    };
    // Laub- und Nadelbäume als Fernbilder (imposter.ts, gekreuzte Flächen mit gemaltem Baum), übrige Arten (Büsche, tote Bäume, Felsen) als Eiformen
    const impArten = [0, 1, 2, 3], impZiel: Record<number, number> = { 0: 9, 1: 12, 2: 8.5, 3: 8 }, impZellen = new Map<number, ReturnType<typeof imposterZelle>>();
    if (imposterBereit()) for (const a of impArten) { const id = baumModellId(a, 0); const z = id ? imposterZelle(id) : undefined; if (z) impZellen.set(a, z); }
    const impMat = impZellen.size ? FABRIK.licht({ map: ATLAS!, vertexColors: true, alphaTest: 0.45, alphaToCoverage: true, roughness: 0.95, metalness: 0 }, 1.2, this.maskeTex, -1) : null;
    const impGeo = new Map<number, THREE.BufferGeometry>(); for (const [a, z] of impZellen) impGeo.set(a, imposterKreuz(z!));
    const zahlEi = new Array(NB * NB).fill(0), zahlImp = new Map<number, number>();
    for (let i = 0; i < n; i++) { const a = liste[i * 4 + 3], b = bereich(liste[i * 4], liste[i * 4 + 2]); if (impZellen.has(a)) zahlImp.set(b * 16 + a, (zahlImp.get(b * 16 + a) ?? 0) + 1); else zahlEi[b]++; }
    const alle: { mesh: THREE.InstancedMesh; orig: Float32Array }[] = [], eier = zahlEi.map((z: number) => { const stamm = new THREE.InstancedMesh(box, mat, Math.max(1, z)), krone = new THREE.InstancedMesh(kron, mat, Math.max(1, z)); stamm.count = krone.count = 0; stamm.receiveShadow = krone.receiveShadow = true; return { stamm, krone, si: -1, ki: -1 }; });
    const impM = new Map<number, THREE.InstancedMesh>();
    for (let i = 0; i < n; i++) {
      const x = liste[i * 4] + 0.5, y = liste[i * 4 + 1], z = liste[i * 4 + 2] + 0.5, a = liste[i * 4 + 3], b = bereich(liste[i * 4], liste[i * 4 + 2]), v = 0.85 + h3(x, 3, z) * 0.3, key = (Math.floor(x) + 600) * 2048 + (Math.floor(z) + 600);
      const zz = impZellen.get(a);
      if (zz) {
        let mi = impM.get(b * 16 + a); if (!mi) { mi = new THREE.InstancedMesh(impGeo.get(a)!, impMat!, zahlImp.get(b * 16 + a)!); mi.count = 0; mi.receiveShadow = true; impM.set(b * 16 + a, mi); }
        const j = mi.count++, s = impZiel[a] * v / (zz.hoehe * 0.96), br = 0.85 + h3(x, 5, z) * 0.3;
        m.makeRotationY(h3(x, 6, z) * 6.283).scale(new THREE.Vector3(s * br, s, s * br)).setPosition(x, y, z); mi.setMatrixAt(j, m);
        mi.setColorAt(j, c.setRGB(0.9 + h3(x, 4, z) * 0.2, 0.9 + h3(x, 7, z) * 0.2, 0.9 + h3(x, 8, z) * 0.2)); index.set(key, { ms: [-b * 16 - a - 1], j }); continue;
      }
      const t = eier[b], j = t.stamm.count++; t.krone.count++;
      if (a >= 10) { // ferner Fels einer Berggruppe: flache, unregelmäßige Kuppe in Felsfarbe, halb im Boden
        const g = (a - 10) * 10, br = g * (1.5 + h3(x, 6, z) * 0.4), ho = g * (0.95 + h3(x, 7, z) * 0.3);
        m.makeScale(0, 0.001, 0).setPosition(x, y, z); t.stamm.setMatrixAt(j, m); t.stamm.setColorAt(j, c.set('#000000'));
        m.makeRotationY(h3(x, 8, z) * 6.283).scale(new THREE.Vector3(br, ho, br * (0.8 + h3(x, 9, z) * 0.3))).setPosition(x, y - ho * 0.35, z); t.krone.setMatrixAt(j, m); t.krone.setColorAt(j, c.set('#8f817a').multiplyScalar(0.85 + h3(x, 4, z) * 0.25));
        index.set(key, { ms: [-1000000 - b], j }); continue;
      }
      const [sh, kb, kh, sc, kc] = ART[a] || ART[0];
      m.makeScale(a === 9 ? 0 : 0.55, sh * v || 0.001, a === 9 ? 0 : 0.55).setPosition(x, y, z); t.stamm.setMatrixAt(j, m); t.stamm.setColorAt(j, c.set(sc));
      m.makeScale(kb * v || 0.001, kh * v || 0.001, kb * v || 0.001).setPosition(x, y + (a === 9 ? 0 : sh * v - (a === 1 ? 0 : 2.4)), z); t.krone.setMatrixAt(j, m); t.krone.setColorAt(j, c.set(kc).multiplyScalar(0.9 + h3(x, 4, z) * 0.2));
      index.set(key, { ms: [-1000000 - b], j });
    }
    // Netze eintragen; die Kennung in index (ms) wird durch die Position in teile ersetzt
    const pos = new Map<number, number>();
    const trage = (kenn: number, mesh: THREE.InstancedMesh): void => { mesh.computeBoundingSphere(); this.gruppe.add(mesh); pos.set(kenn, alle.length); alle.push({ mesh, orig: (mesh.instanceMatrix.array as Float32Array).slice() }); };
    eier.forEach((t, b) => { if (!t.stamm.count) return; trage(-2000000 - b * 2, t.stamm); trage(-2000000 - b * 2 - 1, t.krone); });
    for (const [k, mesh] of impM) { const b = Math.floor(k / 16), a = k % 16; trage(-b * 16 - a - 1, mesh); }
    for (const e of index.values()) { const k = e.ms[0]; if (k <= -1000000) { const b = -(k + 1000000); e.ms = [pos.get(-2000000 - b * 2)!, pos.get(-2000000 - b * 2 - 1)!]; } else e.ms = [pos.get(k)!]; }
    const teile = alle;
    this.wald = { teile, index };
    this.strassenWald();
  }
  /** groben Baum an (x, z) aus- oder wieder einblenden */
  grobDeko(x: number, z: number, sichtbar: boolean): void {
    const w = this.wald; if (!w) return;
    const e = w.index.get((Math.floor(x) + 600) * 2048 + (Math.floor(z) + 600)); if (!e) return;
    for (const mi of e.ms) {
      const t = w.teile[mi], a = t.mesh.instanceMatrix.array as Float32Array;
      if (sichtbar) a.set(t.orig.subarray(e.j * 16, e.j * 16 + 16), e.j * 16); else new THREE.Matrix4().makeScale(0, 0, 0).toArray(a, e.j * 16);
      t.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  /** Kacheln um den Blickpunkt anfordern (Sichtbares zuerst), ferne freigeben */
  private vorZiel = new THREE.Vector3(); private vorZeit = 0; private vorV = new THREE.Vector2();
  /** Blickpunkt mit Bewegungsrichtung: Kacheln werden dort geladen, wohin die Kamera gerade fährt (Puffer gegen aufpoppende Landschaft) */
  private vorausschau(ziel: THREE.Vector3): THREE.Vector3 {
    const jetzt = performance.now() / 1000, dt = jetzt - this.vorZeit;
    if (dt > 0.05 && dt < 2) { const vx = (ziel.x - this.vorZiel.x) / dt, vz = (ziel.z - this.vorZiel.z) / dt; this.vorV.x += (vx - this.vorV.x) * 0.5; this.vorV.y += (vz - this.vorV.y) * 0.5; }
    if (dt > 0.05) { this.vorZiel.copy(ziel); this.vorZeit = jetzt; }
    if (dt >= 2) this.vorV.set(0, 0);
    const l = Math.hypot(this.vorV.x, this.vorV.y), s = l > 0.5 ? Math.min(70, l * 1.5) / l : 0;
    return new THREE.Vector3(ziel.x + this.vorV.x * s, ziel.y, ziel.z + this.vorV.y * s);
  }
  planen(ziel0: THREE.Vector3, dist: number, kamera?: THREE.Camera): void {
    const ziel = this.vorausschau(ziel0);
    this.warteStarten();
    LICHT_U.uBlick.value.set(ziel0.x, ziel0.z); this.dunstZoom = 1 - THREE.MathUtils.smoothstep(dist, 110, 320) * 0.85;
    if (kamera) { this.pm.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pm); }
    // Feste Zoomstufen mit Puffer: nah Gras + feine Bäume, weiter weg kein Gras, dafür Bäume (Fernbilder) in größerem Umkreis.
    // Die Radien hängen nur an der Stufe, nicht am stufenlosen Zoom – so wird beim Zoomen nichts ständig neu gebaut oder umgeschaltet.
    const s = this.zoomStufe(dist), Z = WeltAnsicht.ZR, det = Math.min(1, this.detail);
    { const nahR = Z.nah[0] * det, r0 = 12 + 0.1 * dist, r1 = Math.min(nahR * 0.7, 30 + 0.4 * dist); GRAS_FOKUS.value.set(ziel.x, ziel.z, r0, Math.max(r0 + 20, r1));
      this.lz = ziel.clone(); const zoomWechsel = s !== this.letzterZoom;
      // Bewuchs: Fassung je Baum/Fels nach Bildgröße (bewuchs.ts); Kacheln tragen nur noch Boden
      void this.baumUmblenden; void this.poolBauen;
      if (kamera) this.bewuchs.planen(kamera);
      // Felsen, Pflanzen und Gras je Kachel; beim Zoomwechsel blendet alles Sichtbare weich über (gegenläufiges Pixelmuster)
      this.letzterZoom = s; this.ld = dist;
      const ein: THREE.Object3D[] = [], aus: THREE.Object3D[] = [];
      for (const g of this.geladen.values()) this.sichtKachel(g, ziel, dist, zoomWechsel, ein, aus, false);
      if (ein.length || aus.length) this.ueberblenden(ein, aus);
    }
    const kugel = new THREE.Sphere(new THREE.Vector3(), CH * 0.75);
    const R = Z.laden[s] * Math.max(0.8, det), NCH = this.NCH;
    const wunsch: { cx: number; cz: number; d: number; k: number; stufe: number }[] = [];
    const NAH = Z.nah[s] * Math.max(0.6, det), MITTEL = Z.mittel[s] * Math.max(0.8, det);
    // Herabstufen nur weit draußen (feste Grenzen, unabhängig vom Zoom): einmal fein gebaute Kacheln bleiben, bis man wegfährt
    const BLEIB3 = NAH + 40, BLEIB2 = NAH + 40; // einmal vollständig gebaute Kacheln bleiben es, bis man deutlich wegfährt
    const c0x = Math.floor(ziel.x / CH), c0z = Math.floor(ziel.z / CH), n = Math.ceil(R / CH) + 1;
    for (let cx = c0x - n; cx <= c0x + n; cx++) for (let cz = c0z - n; cz <= c0z + n; cz++) {
      if (cx < -NCH / 2 || cz < -NCH / 2 || cx >= NCH / 2 || cz >= NCH / 2) continue;
      const d = Math.hypot((cx + 0.5) * CH - ziel.x, (cz + 0.5) * CH - ziel.z); if (d > R) continue;
      const k = cx * 1000 + cz; if (this.inArbeit.has(k)) continue;
      const soll = 3, da = this.geladen.get(k); void MITTEL; void NAH;
      if (da && (da.stufe === soll || (da.stufe > soll && d <= (da.stufe === 3 ? BLEIB3 : BLEIB2)))) continue;
      kugel.center.set((cx + 0.5) * CH, 8, (cz + 0.5) * CH);
      // fehlende Kacheln zuerst, Detailwechsel danach
      const imB = !kamera || this.frustum.intersectsSphere(kugel); wunsch.push({ cx, cz, d: (imB ? d : d * 2.5 + 60) + (da ? (imB ? 30 : 400) : 0), k, stufe: soll }); // im Bild zuerst, auch Verfeinerungen
    }
    wunsch.sort((a, b) => a.d - b.d);
    for (const w of wunsch) { if (!this.auftrag({ art: 'chunk', cx: w.cx, cz: w.cz, stufe: w.stufe })) break; this.inArbeit.add(w.k); }
    // Welt-Bewuchs: beim ersten Aufruf alle Kacheln der Welt einreihen (nächste zuerst), dann freie Rechner damit füllen
    if (!this.naturOffen) { const l: { k: number; d: number }[] = []; for (let cx = -NCH / 2; cx < NCH / 2; cx++) for (let cz = -NCH / 2; cz < NCH / 2; cz++) l.push({ k: cx * 1000 + cz, d: Math.hypot((cx + 0.5) * CH - ziel.x, (cz + 0.5) * CH - ziel.z) }); this.naturOffen = l.sort((a, b) => a.d - b.d).map((e) => e.k); }
    this.naturPumpe();
    if (this.geladen.size > 280) {
      const alle = [...this.geladen.values()].map((g) => ({ g, d: Math.hypot((g.cx + 0.5) * CH - ziel.x, (g.cz + 0.5) * CH - ziel.z) })).sort((a, b) => b.d - a.d);
      for (const { g, d } of alle.slice(0, this.geladen.size - 280)) {
        if (d < R + 40) break;
        weg(g.grp); g.extra.forEach(weg); this.geladen.delete(g.cx * 1000 + g.cz); this.poolNeu = true;
        this.maske[(g.cz + NCH / 2) * NCH + (g.cx + NCH / 2)] = 0; this.maskeTex.needsUpdate = true;
      }
    }
  }
  private poolNeu = false; private letzterZoom = -1; private ld = 120;
  private warte = { ein: [] as THREE.Object3D[], aus: [] as THREE.Object3D[], ende: [] as (() => void)[] };
  private warteStarten(): void {
    const w = this.warte; if (!w.ein.length && !w.aus.length) return;
    this.warte = { ein: [], aus: [], ende: [] };
    for (const o of w.ein) if (o.userData.warteSicht) { o.visible = true; delete o.userData.warteSicht; }
    this.ueberblenden(w.ein.filter((o) => o.parent), w.aus.filter((o) => o.parent), () => { for (const f of w.ende) f(); }, 0.9, true);
  }
  private kachelImBild(g: { cx: number; cz: number }): boolean { const k = new THREE.Sphere(new THREE.Vector3((g.cx + 0.5) * CH, 8, (g.cz + 0.5) * CH), CH * 0.8); return this.frustum.intersectsSphere(k); }
  /** Sichtbarkeit von Felsen (fein/grob), Blumen/Farnen und Gras einer Kachel. Wechsel im Bild beim Zoomen: über die Überblendung (Listen ein/aus);
   *  sonst Wechsel im Bild nur in Richtung „feiner nah an der Bildmitte“, alles andere erst außerhalb des Bildschirms. neu: frisch gebaute Kachel, direkt setzen. */
  private sichtKachel(g: WeltAnsicht['geladen'] extends Map<number, infer E> ? E : never, ziel: THREE.Vector3, dist: number, zoomWechsel: boolean, ein: THREE.Object3D[], aus: THREE.Object3D[], neu: boolean): void {
    // offen: ein früherer Wechsel konnte nicht ausgeführt werden (Teile waren gerade in einer Überblendung) – wird wie ein Zoomwechsel nachgeholt
    // eine Fassung für alles: die feine bleibt, die grobe nie (kein Umschalten im Bild)
    if (neu) { for (const o of g.lodNah) o.visible = true; for (const o of g.lodFern) o.visible = false; for (const o of g.lodWeit) o.visible = false; g.lodZ = 0; }
    void ziel; void dist; void zoomWechsel; void ein; void aus; const blockiert = false;
    // kleine Pflanzen (Ufergras, Farne, Blumen) bleiben sichtbar, solange die Kachel sie hat – kein Ein- und Ausblenden beim Zoomen
    g.offen = blockiert;
  }
  // ---------- Überblendung: alte und neue Fassung kurz zugleich, gegenläufiges Pixelmuster (keine Lücken, kein Durchscheinen) ----------
  private jobs: { kanal: number; t: number; dauer: number; ein: THREE.Mesh[]; aus: THREE.Mesh[]; orig: Map<THREE.Mesh, THREE.Material | THREE.Material[]>; ende?: () => void; schritt?: (u: number) => void }[] = [];
  private inUeb = new Set<THREE.Object3D>();
  private netze(l: THREE.Object3D[], nurSichtbare = false): THREE.Mesh[] { const r: THREE.Mesh[] = []; for (const o of l) (nurSichtbare ? o.traverseVisible.bind(o) : o.traverse.bind(o))((m: THREE.Object3D) => { if ((m as THREE.Mesh).isMesh && !this.inUeb.has(m)) r.push(m as THREE.Mesh); }); return r; }
  /** ein: wird sichtbar (blendet ein), aus: verschwindet (blendet aus, danach unsichtbar); ende: nach der Überblendung */
  ueberblenden(einL: THREE.Object3D[], ausL: THREE.Object3D[], ende?: () => void, dauer = 0.8, gruppen = false, schritt?: (u: number) => void): void {
    let frei = [0, 1, 2, 3].find((k) => !this.jobs.some((j) => j.kanal === k));
    if (frei === undefined) { const j = this.jobs.shift()!; this.jobEnde(j); frei = j.kanal; }
    const job = { kanal: frei, t: 0, dauer, ein: this.netze(einL, gruppen), aus: this.netze(ausL, gruppen), orig: new Map<THREE.Mesh, THREE.Material | THREE.Material[]>(), ende, schritt };
    for (const [liste, ausblenden] of [[job.ein, false], [job.aus, true]] as [THREE.Mesh[], boolean][]) for (const m of liste) {
      if (Array.isArray(m.material)) { if (!ausblenden) m.visible = true; continue; }
      const f = uebFassung(m.material, frei, ausblenden); job.orig.set(m, m.material); if (f) m.material = f; this.inUeb.add(m); if (!ausblenden) m.visible = true;
    }
    UEB_KANAELE[frei].value = 0; this.jobs.push(job);
  }
  private jobEnde(j: WeltAnsicht['jobs'][number]): void {
    for (const [m, mat] of j.orig) { m.material = mat; this.inUeb.delete(m); }
    for (const m of j.aus) m.visible = false; UEB_KANAELE[j.kanal].value = 1; j.schritt?.(1); j.ende?.();
  }
  /** jedes Bild aufrufen */
  ueberblendSchritt(dt: number): void {
    this.bewuchs.schritt();
    if (!this.jobs.length) return;
    for (const j of this.jobs) { j.t += dt; const u = Math.min(1, j.t / j.dauer), w = u * u * (3 - 2 * u); UEB_KANAELE[j.kanal].value = w; j.schritt?.(w); }
    const fertig = this.jobs.filter((j) => j.t >= j.dauer); if (!fertig.length) return;
    this.jobs = this.jobs.filter((j) => j.t < j.dauer); for (const j of fertig) this.jobEnde(j);
  }
  geladenAnzahl(): number { return this.geladen.size; }
  /** zum Messen: Teile aus- und einblenden */
  messSichtbar(nebel: boolean, wald: boolean, kacheln: boolean): void {
    for (const n of this.nebelSchichten) n.visible = nebel;
    if (this.wald) for (const t of this.wald.teile) t.mesh.visible = wald && t.mesh.count > 0;
    this.bewuchs.gruppe.visible = wald;
    for (const g of this.geladen.values()) { g.grp.visible = kacheln; for (const e of g.extra) e.visible = kacheln; }
  }
  /** bis zu dieser Entfernung vom Blickpunkt Kacheln mit Bäumen und Pflanzen */
  /** Radien je Zoomstufe (nah, mittel, weit, sehr weit): feine Kacheln, Kacheln mit Fernbild-Bäumen, Ladegrenze, feine Baumfassung */
  private static ZR = { nah: [150, 150, 150, 150], mittel: [150, 150, 150, 150], laden: [210, 210, 210, 210], fels: [40, 0, 0, 0] }; // ein Umkreis mit vollständigen Kacheln (alles da: Bäume, Felsen, Ufer), dahinter nur Boden und Fernbild-Wald
  private zoom = 0;
  /** Zoomstufe mit 10 % Puffer an jeder Grenze, damit nichts beim leichten Zoomen hin- und herspringt */
  private zoomStufe(dist: number): number { const G = [85, 180, 420]; let s = this.zoom; while (s < 3 && dist > G[s] * 1.1) s++; while (s > 0 && dist < G[s - 1] * 0.9) s--; this.zoom = s; return s; }
  nahRadius(dist: number): number { return WeltAnsicht.ZR.nah[this.zoomStufe(dist)] * Math.max(0.6, Math.min(1, this.detail)); }
  /** bis hierhin Bäume in ganzen Voxeln, danach der grobe Wald */
  mittelRadius(dist: number): number { return this.nahRadius(dist); }
  /** Detailfaktor (hoch 1, mittel 0,8, niedrig 0,6) */
  detail = 1;
  /** Ist alles Sichtbare fertig gebaut? (Übersicht da, keine fehlende Kachel im Blickfeld) */
  bereit(ziel: THREE.Vector3, dist: number, kamera: THREE.Camera): boolean {
    if (!this.uebersicht || !this.bewuchs.fertig()) return false; // erst wenn der Bewuchs der ganzen Welt steht
    this.pm.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pm);
    const kugel = new THREE.Sphere(new THREE.Vector3(), CH * 0.75), NCH = this.NCH;
    const R = WeltAnsicht.ZR.laden[this.zoomStufe(dist)] * Math.max(0.8, Math.min(1, this.detail));
    const c0x = Math.floor(ziel.x / CH), c0z = Math.floor(ziel.z / CH), n = Math.ceil(R / CH) + 1;
    for (let cx = c0x - n; cx <= c0x + n; cx++) for (let cz = c0z - n; cz <= c0z + n; cz++) {
      if (cx < -NCH / 2 || cz < -NCH / 2 || cx >= NCH / 2 || cz >= NCH / 2) continue;
      if (Math.hypot((cx + 0.5) * CH - ziel.x, (cz + 0.5) * CH - ziel.z) > R) continue;
      kugel.center.set((cx + 0.5) * CH, 8, (cz + 0.5) * CH);
      if (!this.frustum.intersectsSphere(kugel)) continue;
      const da = this.geladen.get(cx * 1000 + cz); if (!da) return false;
      { const dd = Math.hypot((cx + 0.5) * CH - ziel.x, (cz + 0.5) * CH - ziel.z); if ((da.stufe < 3 && dd <= this.nahRadius(dist)) || (da.stufe < 2 && dd <= this.mittelRadius(dist))) return false; }
    }
    return true;
  }

  // ---------- Bodennebel ----------
  /** Zahl der Nebelschichten (hoch 5, sonst 3); weniger Schichten sind je Schicht dichter */
  nebelLagen = 5;
  private nebelMaterial(k: number, n: number): THREE.Material {
    // gleiche Gesamtdichte wie mit 8 Schichten: 1 - (1 - a)^8 = 1 - (1 - a')^n
    return FABRIK.nebel(this.NEBEL_U, n > 1 ? (k * 7) / (n - 1) : 0, 8 / n);
  }
  private baueNebel(): void {
    if (!this.uebersicht) return;
    const { boden, N } = this.uebersicht, f = N / NN, V = NN + 1;
    const grund = new Float32Array(V * V), land = new Float32Array(V * V);
    for (let i = 0; i < V; i++) for (let j = 0; j < V; j++) {
      let sum = 0, zahl = 0;
      for (let a = -f; a < f; a++) for (let b = -f; b < f; b++) { const ci = i * f + a, cj = j * f + b; if (ci < 0 || cj < 0 || ci >= N || cj >= N) continue; const h = boden[ci * N + cj]; if (h > -900) { sum += h; zahl++; } }
      grund[i * V + j] = zahl ? Math.min(sum / zahl, 15) : 6; land[i * V + j] = zahl ? 1 : 0;
    }
    const idx: number[] = [];
    for (let i = 0; i < NN; i++) for (let j = 0; j < NN; j++) { const a = i * V + j, b = (i + 1) * V + j; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const n = this.nebelLagen, landAttr = new THREE.BufferAttribute(land, 1);
    for (let k = 0; k < n; k++) {
      const pos = new Float32Array(V * V * 3), lage = n > 1 ? (k * 7) / (n - 1) : 0;
      for (let i = 0; i < V; i++) for (let j = 0; j < V; j++) { const o = (i * V + j) * 3; pos[o] = -WR + i * NZ; pos[o + 1] = grund[i * V + j] + 0.6 + lage * 0.95; pos[o + 2] = -WR + j * NZ; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aLand', landAttr); geo.setIndex(idx);
      const m = new THREE.Mesh(geo, this.nebelMaterial(k, n)); m.renderOrder = 10 + k; m.frustumCulled = false; this.scene.add(m); this.nebelSchichten.push(m);
    }
    this.nebelAktualisieren();
  }
  nebelAktualisieren(): void {
    for (let i = 0; i < NN; i++) for (let j = 0; j < NN; j++) this.nebelMaske[j * NN + i] = this.erkundet[i * NN + j] ? 255 : 0;
    this.nebelTex.needsUpdate = true; this.bewuchs.nebelNeu();
  }
  /** Farbe des Bodennebels und Dunst über Erkundetem (0 = keiner; in niedriger Grafik immer aus) */
  /** Dunstschwaden über Erkundetem: beim Rauszoomen schwächer (von hoch oben blickt man durch viel mehr Schwaden, das Bild würde weißlich) */
  private dunstZoom = 1;
  nebelFarbe(c: THREE.Color, dunst = 0): void { this.NEBEL_U.uFarbe.value.copy(c); this.NEBEL_U.uDunst.value = this.detail < 0.7 ? 0 : dunst * this.dunstZoom; }

  /** Farbbild der Übersichtskarte (N × N), Unerkundetes als Dunst */
  kartenBild(ctx: CanvasRenderingContext2D): void {
    const u = this.uebersicht; if (!u) return;
    const { farbe, hoch, N } = u, img = ctx.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = (j * N + i) * 4, f = (j * N + i) * 3, land = hoch[i * N + j] > -900;
      const ni = Math.floor(i / (N / NN)), nj = Math.floor(j / (N / NN)), sicht = this.erkundet[ni * NN + nj];
      if (!land) { img.data.set([13, 19, 32, 255], o); continue; }
      if (!sicht) { const k = 165 + h3(ni, 0, nj) * 20; img.data.set([farbe[f] * 0.28 + k * 0.72, farbe[f + 1] * 0.28 + k * 0.72, farbe[f + 2] * 0.28 + (k + 6) * 0.72, 255], o); continue; }
      img.data.set([farbe[f], farbe[f + 1], farbe[f + 2], 255], o);
    }
    ctx.putImageData(img, 0, 0);
  }
}
