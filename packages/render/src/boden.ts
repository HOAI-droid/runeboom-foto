import * as THREE from 'three';
import { BODEN_ARTEN } from './gelaende.ts';
import { BODEN_FOTO } from './grafik.ts';

/**
 * Fotoböden (Wiese, Moos, Waldboden, Pfad, Dorf, Geröll) aus apps/web/public/boden/<art>.webp, aufbereitet mit tools/boden_texturen.py:
 * Farbe + Höhe (Alpha 0,5–1) je Bild, zusammen ein Texturstapel (DataArrayTexture, Ebene = Index in BODEN_ARTEN).
 * Fehlt eine Datei, bleibt der gemalte Boden (bodenDetailTex). N: Kantenlänge je Ebene (niedrige Grafikstufe 512, spart Speicher).
 */
export async function bodenLaden(basis = new URL('boden/', document.baseURI).href, N = 1024): Promise<void> {
  if (BODEN_FOTO.tex) return;
  felsLaden(basis);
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

/** Gesteinsfotos für die Felsbrocken (natur.ts): je Variante ein Bild, Farbe aus dem Foto, Tönung aus den Vertexfarben */
export const FELS_FOTO: THREE.Texture[] = [];
/** Wegband für die Straßen in der Fernsicht (weltansicht.ts), dieselbe Textur wie im Texturstapel */
export const WEG_FOTO: { tex: THREE.Texture | null } = { tex: null };
function felsLaden(basis: string): void {
  const lader = new THREE.TextureLoader();
  { const t = lader.load(basis + 'wegerde.webp'); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; WEG_FOTO.tex = t; }
  for (let i = 1; i <= 4; i++) { const t = lader.load(basis + 'fels' + i + '.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; FELS_FOTO.push(t); }
}
