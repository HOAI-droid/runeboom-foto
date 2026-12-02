import * as THREE from 'three';
import { BODEN_ARTEN } from './gelaende.ts';
import { BODEN_FOTO } from './grafik.ts';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

/**
 * Fotoböden (Wiese, Moos, Waldboden, Pfad, Dorf, Geröll) aus apps/web/public/boden/<art>.webp, aufbereitet mit tools/boden_texturen.py:
 * Farbe + Höhe (Alpha 0,5–1) je Bild, zusammen ein Texturstapel (DataArrayTexture, Ebene = Index in BODEN_ARTEN).
 * Fehlt eine Datei, bleibt der gemalte Boden (bodenDetailTex). N: Kantenlänge je Ebene (niedrige Grafikstufe 512, spart Speicher).
 */
export async function bodenLaden(basis = new URL('boden/', document.baseURI).href, N = 1024, renderer?: unknown): Promise<void> {
  if (BODEN_FOTO.tex) return;
  felsLaden(basis);
  if (renderer && await ktxLaden(basis, renderer)) return; // KTX2 (UASTC, komprimiert auf der Grafikkarte); sonst WebP
  try {
    const daten = new Uint8Array(N * N * 4 * BODEN_ARTEN.length);
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d', { willReadFrequently: true })!;
    const bilder = await Promise.all(BODEN_ARTEN.map(async (a) => { const r = await fetch(basis + a + '.webp'); if (!r.ok) throw new Error(a); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }));
    bilder.forEach((b, i) => { c.clearRect(0, 0, N, N); c.drawImage(b, 0, 0, N, N); daten.set(c.getImageData(0, 0, N, N).data, i * N * N * 4); b.close(); });
    const t = new THREE.DataArrayTexture(daten, N, N, BODEN_ARTEN.length);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
    BODEN_FOTO.tex = t;
  } catch (err) { console.warn('Fotoböden nicht geladen, gemalter Boden bleibt', err); }
}

/**
 * Fotoböden als KTX2 (tools/boden_ktx2.mjs: Basis UASTC, hohe Qualität): je Bodenart eine Datei, im Browser in ein für das Gerät passendes
 * GPU-Format umgewandelt (BC7, ASTC, ETC2 …) und zu einem komprimierten Texturstapel zusammengesetzt – etwa ein Viertel des Grafikspeichers.
 * Liefert false (→ WebP), wenn Dateien fehlen oder das Gerät kein komprimiertes Format kann.
 */
async function ktxLaden(basis: string, renderer: unknown): Promise<boolean> {
  try {
    const lader = new KTX2Loader().setTranscoderPath(new URL('basis/', document.baseURI).href); lader.detectSupport(renderer as THREE.WebGLRenderer);
    const tex = await Promise.all(BODEN_ARTEN.map((a) => lader.loadAsync(basis + 'ktx/' + a + '.ktx2'))) as THREE.CompressedTexture[];
    lader.dispose();
    const f = tex[0].format, w = tex[0].image.width, h = tex[0].image.height, stufen = tex[0].mipmaps!.length;
    if ((f as number) === THREE.RGBAFormat || tex.some((t) => t.format !== f || t.image.width !== w || t.mipmaps!.length !== stufen)) { tex.forEach((t) => t.dispose()); return false; }
    const mips: { data: Uint8Array; width: number; height: number }[] = []; for (let m = 0; m < stufen; m++) {
      const teile = tex.map((t) => t.mipmaps![m].data as Uint8Array), d = new Uint8Array(teile.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of teile) { d.set(x, o); o += x.length; }
      mips.push({ data: d, width: tex[0].mipmaps![m].width, height: tex[0].mipmaps![m].height });
    }
    const t = new THREE.CompressedArrayTexture(mips as never, w, h, BODEN_ARTEN.length, f, tex[0].type);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = false; t.anisotropy = 8; t.needsUpdate = true;
    tex.forEach((x) => x.dispose()); BODEN_FOTO.tex = t as unknown as THREE.DataArrayTexture; console.info('Fotoböden: KTX2, GPU-Format', f); return true;
  } catch (err) { console.warn('KTX2-Böden nicht geladen, nehme WebP', err); return false; }
}

/** Gesteinsfotos für die Felsbrocken (natur.ts): Findling (grau) und Kalk (sandgrau) im Wechsel je Variante, Farbe aus dem Foto, Tönung und Moos aus den Vertexfarben */
export const FELS_FOTO: THREE.Texture[] = [];
/** Reliefkarten (Normalen, OpenGL) zu FELS_FOTO */
export const FELS_RELIEF: THREE.Texture[] = [];
/** Wegband für die Straßen in der Fernsicht (weltansicht.ts), dieselbe Textur wie im Texturstapel */
export const WEG_FOTO: { tex: THREE.Texture | null } = { tex: null };
function felsLaden(basis: string): void {
  const lader = new THREE.TextureLoader();
  { const t = lader.load(basis + 'wegerde.webp'); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; WEG_FOTO.tex = t; }
  for (let i = 1; i <= 2; i++) {
    const t = lader.load(basis + 'fels' + i + '.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; FELS_FOTO.push(t);
    const n = lader.load(basis + 'fels' + i + 'n.webp'); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.anisotropy = 4; FELS_RELIEF.push(n);
  }
}
