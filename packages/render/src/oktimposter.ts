import * as THREE from 'three';
import { baumModelle, baumBackDaten } from './baeume.ts';

/**
 * Fernbilder der Baummodelle aus vielen Blickrichtungen („Oktaeder-Imposter“, hier als Raster aus Himmelsrichtung × Höhenwinkel):
 * Beim Laden wird jedes Modell mit der Grafikkarte aus NA × NE Richtungen in einen gemeinsamen Atlas gerendert – einmal die Farbe (unbeleuchtet)
 * und einmal die Normalen. Ferne Bäume sind dann eine zur Kamera gedrehte Fläche, die die vier passendsten Ansichten mischt und mit den
 * gebackenen Normalen beleuchtet wird wie der echte Baum (Sonne, Nacht, Jahreszeit). Der Wechsel 3D ↔ Fernbild fällt so nicht auf.
 * Shader: OKT_GLSL in grafik.ts (WebGL) und okt() in knoten.ts (WebGPU).
 */
export const OKT = {
  /** Himmelsrichtungen und Höhenwinkel (Bogenmaß; die Kamera schaut aus etwa 20°–75° Höhe) */
  NA: 20, NE: 3, EL0: 0.36, EL1: 1.24,
  /** Zellgröße in Bildpunkten, Atlasgröße */
  C: 96, W: 0, H: 0
};
export interface OktModell { u0: number; v0: number; s2: number; cy: number }
const MODELLE = new Map<string, OktModell>();
export let OKT_FARBE: THREE.Texture | null = null;
export let OKT_NORMAL: THREE.Texture | null = null;
export const oktBereit = (): boolean => OKT_FARBE !== null && MODELLE.size > 0;
export const oktModell = (id: string): OktModell | undefined => MODELLE.get(id);

/** Alpha der Blatttextur als Graubild (für alphaMap, liest den Grünkanal) */
function alphaBild(tex: THREE.Texture): THREE.Texture {
  const img = tex.image as CanvasImageSource & { width: number; height: number }, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) { const a = d.data[i + 3]; d.data[i] = d.data[i + 1] = d.data[i + 2] = a; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = tex.flipY; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return t;
}
/** Normalen (Modellraum) als Ecken-Farbe, damit ein unbeleuchtetes Material sie ins Bild schreibt */
function normalFarben(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const h = new THREE.BufferGeometry(); h.index = g.index; h.setAttribute('position', g.getAttribute('position')); h.setAttribute('uv', g.getAttribute('uv'));
  const n = g.getAttribute('normal'), c = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) { c[3 * i] = n.getX(i) * 0.5 + 0.5; c[3 * i + 1] = n.getY(i) * 0.5 + 0.5; c[3 * i + 2] = n.getZ(i) * 0.5 + 0.5; }
  h.setAttribute('color', new THREE.BufferAttribute(c, 3)); return h;
}

/** Atlas backen (einmal nach baeumeLaden); renderer = WebGL- oder WebGPU-Renderer. zelle = Bildpunkte je Ansicht */
export async function oktBacken(renderer: THREE.WebGLRenderer, zelle = 96): Promise<void> {
  const liste = baumModelle(); if (!liste.length) return;
  const { NA, NE } = OKT, C = zelle, bw = NA * C, bh = NE * C, spalten = 2, zeilen = Math.ceil(liste.length / spalten), W = spalten * bw, H = zeilen * bh;
  OKT.C = C; OKT.W = W; OKT.H = H;
  const gpu = !!(renderer as unknown as { isWebGPURenderer?: boolean }).isWebGPURenderer, RT = (gpu ? THREE.RenderTarget : THREE.WebGLRenderTarget) as typeof THREE.RenderTarget;
  const ziel = (srgb: boolean, f = 1): THREE.RenderTarget => { const rt = new RT(W * f, H * f, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); rt.texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return rt; };
  const rtF = ziel(true), rtN = ziel(false);
  const fak = (_rt: THREE.RenderTarget): number => 1;
  const szene = new THREE.Scene(), kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  const r = renderer as unknown as { setRenderTarget(t: THREE.RenderTarget | null): void; render(s: THREE.Scene, c: THREE.Camera): void; setClearColor(c: number, a: number): void; getClearColor(t: THREE.Color): THREE.Color; getClearAlpha(): number; clear(): void; autoClear: boolean };
  const oben = gpu;
  const altFarbe = r.getClearColor(new THREE.Color()), altAlpha = r.getClearAlpha(), altAuto = r.autoClear;
  r.setClearColor(0x000000, 0);
  for (const rt of [rtF, rtN]) { rt.scissorTest = false; rt.viewport.set(0, 0, W * fak(rt), H * fak(rt)); r.setRenderTarget(rt); r.clear(); }
  r.autoClear = false;
  liste.forEach((m, i) => {
    const d = baumBackDaten(m.id); if (!d) return;
    // Ausschnitt aus den echten Maßen: Kugel um die Mitte, die alle Ecken enthält (passt aus jeder Richtung)
    let ymax = 0; for (const g of [d.holz, d.laub]) { const p = g.getAttribute('position'); for (let k = 0; k < p.count; k++) ymax = Math.max(ymax, p.getY(k)); }
    const cy = ymax * 0.5; let r2 = 0; for (const g of [d.holz, d.laub]) { const p = g.getAttribute('position'); for (let k = 0; k < p.count; k++) r2 = Math.max(r2, p.getX(k) ** 2 + (p.getY(k) - cy) ** 2 + p.getZ(k) ** 2); }
    const bx = (i % spalten) * bw, by = Math.floor(i / spalten) * bh, s2 = Math.sqrt(r2) * 1.02;
    const holzF = new THREE.Mesh(d.holz, new THREE.MeshBasicMaterial({ map: d.texH, color: new THREE.Color(...d.farbeH), vertexColors: true }));
    const laubF = new THREE.Mesh(d.laub, new THREE.MeshBasicMaterial({ map: d.texL, color: new THREE.Color(...d.farbeL), vertexColors: true, alphaTest: d.grenze, side: THREE.DoubleSide }));
    const aBild = alphaBild(d.texL);
    const holzN = new THREE.Mesh(normalFarben(d.holz), new THREE.MeshBasicMaterial({ vertexColors: true }));
    const laubN = new THREE.Mesh(normalFarben(d.laub), new THREE.MeshBasicMaterial({ vertexColors: true, alphaMap: aBild, alphaTest: d.grenze, side: THREE.DoubleSide }));
    for (let e = 0; e < NE; e++) for (let a = 0; a < NA; a++) {
      const el = OKT.EL0 + (OKT.EL1 - OKT.EL0) * (NE > 1 ? e / (NE - 1) : 0), az = (a / NA) * Math.PI * 2;
      kam.left = -s2; kam.right = s2; kam.top = s2; kam.bottom = -s2; kam.updateProjectionMatrix();
      kam.position.set(Math.sin(az) * Math.cos(el) * 100, cy + Math.sin(el) * 100, Math.cos(az) * Math.cos(el) * 100); kam.up.set(0, 1, 0); kam.lookAt(0, cy, 0); kam.updateMatrixWorld();
      for (const [rt, teile] of [[rtF, [holzF, laubF]], [rtN, [holzN, laubN]]] as [THREE.RenderTarget, THREE.Mesh[]][]) {
        const y = oben ? H - (by + e * C) - C : by + e * C; // WebGPU-Renderer zählt Ausschnitte von oben, WebGL von unten
        const q = fak(rt); rt.viewport.set((bx + a * C) * q, y * q, C * q, C * q); rt.scissor.set((bx + a * C) * q, y * q, C * q, C * q); rt.scissorTest = true;
        szene.clear(); for (const t of teile) szene.add(t);
        r.setRenderTarget(rt); r.render(szene, kam);
      }
    }
    szene.clear(); for (const t of [holzF, laubF, holzN, laubN]) (t.material as THREE.Material).dispose(); aBild.dispose();
    MODELLE.set(m.id, { u0: bx / W, v0: by / H, s2, cy });
  });
  for (const rt of [rtF, rtN]) { rt.scissorTest = false; rt.viewport.set(0, 0, W * fak(rt), H * fak(rt)); }
  r.setRenderTarget(null); r.autoClear = altAuto; r.setClearColor(altFarbe.getHex(), altAlpha);
  // einmal auslesen und als gewöhnliche Texturen mit eigenen Mipmaps anlegen: gleich in WebGL und WebGPU (Render-Ziele bekommen dort nicht überall Mipmaps)
  const lies = async (rt: THREE.RenderTarget, srgb: boolean): Promise<THREE.DataTexture> => {
    const w = rt.width, h = rt.height, rr = renderer as unknown as { readRenderTargetPixelsAsync?: (t: THREE.RenderTarget, x: number, y: number, w: number, h: number) => Promise<Uint8Array>; readRenderTargetPixels: (t: THREE.RenderTarget, x: number, y: number, w: number, h: number, b: Uint8Array) => void };
    let px: Uint8Array;
    if (gpu && rr.readRenderTargetPixelsAsync) { // WebGPU liefert die oberste Zeile zuerst: umdrehen, damit v = 0 unten liegt wie bei WebGL
      const roh = await rr.readRenderTargetPixelsAsync(rt, 0, 0, w, h); px = new Uint8Array(w * h * 4); const zb = w * 4, rohZb = roh.length / h;
      for (let y = 0; y < h; y++) px.set(roh.subarray(y * rohZb, y * rohZb + zb), (h - 1 - y) * zb);
    } else { px = new Uint8Array(w * h * 4); rr.readRenderTargetPixels(rt, 0, 0, w, h, px); }
    const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; return t;
  };
  try { OKT_FARBE = await lies(rtF, true); OKT_NORMAL = await lies(rtN, false); rtF.dispose(); rtN.dispose(); RTS = []; }
  catch (err) { console.warn('Fernbild-Atlas nicht ausgelesen, nutze Render-Ziele', err); OKT_FARBE = rtF.texture; OKT_NORMAL = rtN.texture; RTS = [rtF, rtN]; }
}

let RTS: THREE.RenderTarget[] = [];
/** Prüfen: Atlas (0 Farbe, 1 Normalen) als Bild-URL (nur für Tests) */
export async function oktBild(renderer: unknown, welcher = 0): Promise<string> {
  const rt = RTS[welcher];
  if (!rt) { const t = (welcher ? OKT_NORMAL : OKT_FARBE) as THREE.DataTexture | null; if (!t?.image) return ''; const { data, width: W, height: H } = t.image as { data: Uint8Array; width: number; height: number };
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!, d = x.createImageData(W, H);
    for (let y = 0; y < H; y++) d.data.set(data.subarray(y * W * 4, (y + 1) * W * 4), (H - 1 - y) * W * 4); x.putImageData(d, 0, 0); return c.toDataURL('image/png'); }
  const r = renderer as { readRenderTargetPixelsAsync?: (t: THREE.RenderTarget, x: number, y: number, w: number, h: number) => Promise<Uint8Array>; readRenderTargetPixels?: (t: THREE.RenderTarget, x: number, y: number, w: number, h: number, b: Uint8Array) => void };
  const W = rt.width, H = rt.height; let px: Uint8Array;
  if ((renderer as { isWebGPURenderer?: boolean }).isWebGPURenderer && r.readRenderTargetPixelsAsync) px = await r.readRenderTargetPixelsAsync(rt, 0, 0, W, H); else { px = new Uint8Array(W * H * 4); r.readRenderTargetPixels!(rt, 0, 0, W, H, px); }
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!, d = x.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let i = 0; i < W * 4; i++) d.data[(H - 1 - y) * W * 4 + i] = px[y * W * 4 + i];
  x.putImageData(d, 0, 0); return c.toDataURL('image/png');
}
/** Fläche für ein Fernbild (−1…1, uv 0…1); die Drehung zur Kamera rechnet der Shader */
export function oktFlaeche(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(2, 2); return g;
}
