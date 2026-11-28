import * as THREE from 'three';
import { baumModelle, baumRoh } from './baeume.ts';

/**
 * Fernbilder der Baummodelle: Beim Laden wird jedes Modell einmal von der Seite auf eine Leinwand gemalt (Laubkarten mit ihrer Blatttextur,
 * dahinter das Holz) und in einen Atlas gelegt. Ferne Bäume sind dann nur noch gekreuzte Flächen mit diesem Bild (12 Dreiecke je Baum, eine Kachel = ein Zeichenaufruf)
 * und sehen auch weit weg nach echten Bäumen aus. Gemalt wird mit der Leinwand (2D), nicht mit der Grafikkarte: gleich für WebGL und WebGPU.
 */
export interface Zelle { u0: number; v0: number; u1: number; v1: number; breite: number; hoehe: number; y0: number; farbe: [number, number, number] }
const ZELLEN = new Map<string, Zelle>();
export let ATLAS: THREE.CanvasTexture | null = null;
export const imposterBereit = (): boolean => ATLAS !== null && ZELLEN.size > 0;
export const imposterZelle = (id: string): Zelle | undefined => ZELLEN.get(id);

const CW = 256, CH2 = 320, SP = 4;
function bildPixel(img: CanvasImageSource): [number, number, number] {
  const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d')!; x.drawImage(img, 0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
}
export function imposterBauen(): void {
  const liste = baumModelle(); if (!liste.length) return;
  const zeilen = Math.ceil(liste.length / SP), cv = document.createElement('canvas'); cv.width = SP * CW; cv.height = zeilen * CH2; const c = cv.getContext('2d')!;
  liste.forEach((m, i) => {
    const roh = baumRoh(m.id); if (!roh) return;
    const ox = (i % SP) * CW, oy = Math.floor(i / SP) * CH2, s = Math.min((CW - 12) / (2 * m.breite), (CH2 - 12) / (m.hoehe + 0.25)), y0 = -0.25 - 6 / s;
    const px = (x: number) => ox + CW / 2 + x * s, py = (y: number) => oy + CH2 - 6 - (y + 0.25) * s;
    // Holz: Dreiecke in der mittleren Rindenfarbe, von hinten nach vorn
    const HP = roh.holz.getAttribute('position'), HI = roh.holz.index!, rinde = bildPixel(roh.texH.image as CanvasImageSource);
    c.fillStyle = `rgb(${rinde[0] * roh.farbeH[0] * 0.8 | 0},${rinde[1] * roh.farbeH[1] * 0.8 | 0},${rinde[2] * roh.farbeH[2] * 0.8 | 0})`; c.strokeStyle = c.fillStyle; c.lineWidth = 0.6;
    for (let t = 0; t < HI.count; t += 3) { c.beginPath(); for (let k = 0; k < 3; k++) { const v = HI.getX(t + k); c[k ? 'lineTo' : 'moveTo'](px(HP.getX(v)), py(HP.getY(v))); } c.closePath(); c.fill(); c.stroke(); }
    // Laub: Karten nach Tiefe (z) sortiert, hinten zuerst; jede Karte mit ihrer Blatttextur in die Eckpunkte verzerrt
    const LP = roh.laub.getAttribute('position'), LU = roh.laub.getAttribute('uv'), img = roh.texL.image as CanvasImageSource & { width: number; height: number }, iw = img.width, ih = img.height;
    const nk = LP.count / 4, ord = [...Array(nk).keys()].slice(0, 1500).sort((a, b) => (LP.getZ(a * 4) + LP.getZ(a * 4 + 2)) - (LP.getZ(b * 4) + LP.getZ(b * 4 + 2)));
    const gr = 1.0 + Math.max(0, nk / 1500 - 1) * 0.12; // weniger gezeichnete Karten etwas größer
    for (const k of ord) {
      const a = k * 4, cx = (LP.getX(a) + LP.getX(a + 2)) / 2, cy = (LP.getY(a) + LP.getY(a + 2)) / 2;
      const A = [px(cx + (LP.getX(a) - cx) * gr), py(cy + (LP.getY(a) - cy) * gr)], B = [px(cx + (LP.getX(a + 1) - cx) * gr), py(cy + (LP.getY(a + 1) - cy) * gr)], D = [px(cx + (LP.getX(a + 3) - cx) * gr), py(cy + (LP.getY(a + 3) - cy) * gr)];
      const u0 = LU.getX(a) * iw, v0 = (1 - LU.getY(a)) * ih, u1 = LU.getX(a + 1) * iw, v1 = (1 - LU.getY(a + 1)) * ih, u3 = LU.getX(a + 3) * iw, v3 = (1 - LU.getY(a + 3)) * ih;
      // Affine Abbildung Textur → Bild aus drei Punktpaaren (0, 1, 3)
      const du1 = u1 - u0, dv1 = v1 - v0, du3 = u3 - u0, dv3 = v3 - v0, det = du1 * dv3 - du3 * dv1; if (Math.abs(det) < 1e-6) continue;
      const ex = B[0] - A[0], ey = B[1] - A[1], fx = D[0] - A[0], fy = D[1] - A[1];
      const m11 = (ex * dv3 - fx * dv1) / det, m21 = (fx * du1 - ex * du3) / det, m12 = (ey * dv3 - fy * dv1) / det, m22 = (fy * du1 - ey * du3) / det;
      c.setTransform(m11, m12, m21, m22, A[0] - m11 * u0 - m21 * v0, A[1] - m12 * u0 - m22 * v0); c.drawImage(img, 0, 0);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    const W = CW / s, H = CH2 / s, farbe = roh.farbeL;
    ZELLEN.set(m.id, { u0: (ox + 2) / cv.width, u1: (ox + CW - 2) / cv.width, v1: 1 - (oy + 2) / cv.height, v0: 1 - (oy + CH2 - 2) / cv.height, breite: W, hoehe: H, y0, farbe });
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; ATLAS = t;
}

/** Gekreuzte Flächen (drei, beidseitig, Normalen leicht nach oben) in den Maßen einer Zelle: Mitte bei 0, y von y0 bis y0 + Höhe; Farbverlauf unten dunkler, oben heller */
export function imposterKreuz(z: Zelle): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], hw = z.breite / 2, y1 = z.y0 + z.hoehe;
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI / 3, rx = Math.cos(a), rz = Math.sin(a), nx = -rz, nz = rx;
    for (const seite of [1, -1]) {
      const b0 = pos.length / 3, tx = nx * seite * 0.55, tz = nz * seite * 0.55, nl = Math.hypot(tx, 0.83, tz);
      for (const [sx, y, u, v, sh] of [[-1, z.y0, z.u0, z.v0, 0.74], [1, z.y0, z.u1, z.v0, 0.74], [1, y1, z.u1, z.v1, 1.14], [-1, y1, z.u0, z.v1, 1.14]] as number[][]) { pos.push(rx * hw * sx, y, rz * hw * sx); nor.push(tx / nl, 0.83 / nl, tz / nl); uv.push(u, v); col.push(sh * z.farbe[0], sh * z.farbe[1], sh * z.farbe[2]); }
      if (seite > 0) idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); else idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
