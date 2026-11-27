import * as THREE from 'three';
import { bodenHoehe, fbm, WR } from '@runeboom/core';
import { FABRIK, BAU_MASKE_DATEN, BAU_MASKE_TEX } from './grafik.ts';
import { bodenTex } from './texturen.ts';

/**
 * Natürlicher Übergang zwischen Gebäude und Boden: um jeden Bau liegt ein unregelmäßiger, weich auslaufender Erdsaum (Decke auf dem Gelände),
 * dazu verstreute Steine und Brocken; Gras wird dort ausgespart (Maske `BAU_MASKE_TEX`, vom Grasmaterial gelesen) und wächst erst weiter draußen,
 * mit weichem Rand. Der Rand ist durch Rauschen unregelmäßig, nie ein gleichmäßiger Streifen.
 */
export interface Fussabdruck { id: number; x: number; z: number; w: number; d: number }
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Abstand zum Grundriss, durch Rauschen unregelmäßig (negativ/klein = innen) */
function abstand(f: Fussabdruck, px: number, pz: number): number {
  const dx = Math.max(f.x - px, 0, px - (f.x + f.w)), dz = Math.max(f.z - pz, 0, pz - (f.z + f.d));
  return Math.hypot(dx, dz) + (fbm(px, pz, 0.55, f.id * 31 + 7) - 0.5) * 1.9 + (fbm(px, pz, 1.7, f.id * 17 + 3) - 0.5) * 0.6;
}
let ERDE: THREE.Material | null = null, STEIN: THREE.Material | null = null;
const erde = (): THREE.Material => ERDE ??= FABRIK.licht({ vertexColors: true, map: bodenTex(), transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }, 1.2);
const stein = (): THREE.Material => STEIN ??= FABRIK.licht({ vertexColors: true, roughness: 0.95, metalness: 0 }, 1.2);
const rz = (a: number, b: number, c: number): number => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };

export class Sockelrand {
  private teile = new Map<number, { f: Fussabdruck; grp: THREE.Group }>();
  constructor(private scene: THREE.Scene) {}
  setze(f: Fussabdruck): void {
    this.entferne(f.id, false);
    const grp = new THREE.Group(), R = 2.8, step = 0.5, x0 = Math.floor(f.x - R), z0 = Math.floor(f.z - R), nx = Math.ceil((f.w + 2 * R) / step), nz = Math.ceil((f.d + 2 * R) / step);
    const pos: number[] = [], col: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], a: number[] = [], c = new THREE.Color(), c0 = new THREE.Color('#3b2f23'), c1 = new THREE.Color('#6d5b45');
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const px = x0 + i * step, pz = z0 + j * step, d = abstand(f, px, pz), al = 1 - smooth(0.55, 2.3, d); a.push(al);
      pos.push(px, bodenHoehe(px, pz) + 0.05, pz); nor.push(0, 1, 0); uv.push(px / 6, pz / 6);
      c.copy(c0).lerp(c1, smooth(0, 2.2, d) * 0.7 + 0.3 * rz(px, pz, f.id)).multiplyScalar(1.7 + 0.5 * rz(px * 3, pz * 3, 1)); col.push(c.r, c.g, c.b, al);
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const k = i * (nz + 1) + j, k2 = (i + 1) * (nz + 1) + j; if (a[k] + a[k + 1] + a[k2] + a[k2 + 1] > 0.01) idx.push(k, k + 1, k2, k + 1, k2 + 1, k2); }
    if (idx.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = new THREE.Mesh(g, erde()); m.receiveShadow = true; m.renderOrder = 1; grp.add(m);
    }
    // Steine und Brocken im Saum: viele kleine, wenige größere, nahe am Rand dichter
    const sp: THREE.BufferGeometry[] = [], n = Math.min(46, Math.round((f.w + f.d) * 2.2));
    for (let q = 0; q < n; q++) {
      const t = rz(f.id, q, 1) * 2 * (f.w + f.d), seite = t < f.w ? 0 : t < f.w + f.d ? 1 : t < 2 * f.w + f.d ? 2 : 3, u = t < f.w ? t : t < f.w + f.d ? t - f.w : t < 2 * f.w + f.d ? t - f.w - f.d : t - 2 * f.w - f.d, aus = (rz(f.id, q, 2) ** 1.6) * 1.7 - 0.1;
      let px = f.x, pz = f.z; if (seite === 0) { px += u; pz += -aus; } else if (seite === 1) { px += f.w + aus; pz += u; } else if (seite === 2) { px += f.w - u; pz += f.d + aus; } else { px += -aus; pz += f.d - u; }
      const r = 0.07 + 0.3 * rz(f.id, q, 3) ** 2.4, g = new THREE.IcosahedronGeometry(1, 0), ry = rz(f.id, q, 4) * 6.283;
      g.scale(r * (1.1 + 0.5 * rz(f.id, q, 5)), r * 0.62, r * (0.9 + 0.5 * rz(f.id, q, 6))); g.rotateY(ry); const y0 = bodenHoehe(px, pz) + r * 0.2; g.translate(px, y0, pz);
      const k = 0.55 + 0.55 * rz(f.id, q, 7), tint = rz(f.id, q, 8) > 0.7 ? [0.95, 1.05, 0.7] : [1, 0.97, 0.9], cs = new Float32Array(g.attributes.position.count * 3); // einzelne bemooste Steine
      for (let v = 0; v < g.attributes.position.count; v++) { const sh = 0.8 + 0.4 * Math.min(1, Math.max(-1, (g.attributes.position.getY(v) - y0) / (r * 0.62))); cs[3 * v] = 0.36 * k * sh * tint[0]; cs[3 * v + 1] = 0.34 * k * sh * tint[1]; cs[3 * v + 2] = 0.3 * k * sh * tint[2]; }
      g.setAttribute('color', new THREE.BufferAttribute(cs, 3)); g.deleteAttribute('uv'); sp.push(g.index ? g.toNonIndexed() : g);
    }
    if (sp.length) { for (const g of sp) { g.computeVertexNormals(); } const m = new THREE.Mesh(mergeFlach(sp), stein()); m.castShadow = false; m.receiveShadow = true; grp.add(m); }
    this.scene.add(grp); this.teile.set(f.id, { f, grp }); this.maske();
  }
  entferne(id: number, maskeNeu = true): void { const t = this.teile.get(id); if (!t) return; this.scene.remove(t.grp); t.grp.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); this.teile.delete(id); if (maskeNeu) this.maske(); }
  /** Graslücke: je Bau bis 3 m um den Grundriss, unregelmäßig und weich (0 = Gras wächst, 255 = kein Gras) */
  private maske(): void {
    BAU_MASKE_DATEN.fill(0);
    for (const { f } of this.teile.values()) {
      const R = 3.6;
      for (let px = Math.floor(f.x - R); px <= Math.ceil(f.x + f.w + R); px++) for (let pz = Math.floor(f.z - R); pz <= Math.ceil(f.z + f.d + R); pz++) {
        const ix = px + WR, iz = pz + WR; if (ix < 0 || iz < 0 || ix >= 2 * WR || iz >= 2 * WR) continue;
        const w = Math.round(255 * (1 - smooth(1.0, 3.3, abstand(f, px + 0.5, pz + 0.5)))), i = iz * 2 * WR + ix; if (w > BAU_MASKE_DATEN[i]) BAU_MASKE_DATEN[i] = w;
      }
    }
    BAU_MASKE_TEX.needsUpdate = true;
  }
  alle(): void { for (const id of [...this.teile.keys()]) this.entferne(id, false); this.maske(); }
}
function mergeFlach(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0; for (const g of gs) n += g.attributes.position.count; const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
  for (const g of gs) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.BufferAttribute(N, 3)); r.setAttribute('color', new THREE.BufferAttribute(C, 3)); return r;
}
