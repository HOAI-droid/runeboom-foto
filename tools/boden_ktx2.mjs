// Fotoböden als KTX2 (Basis UASTC, hohe Qualität, zstd, Mipmaps) für weniger Grafikspeicher: node tools/boden_ktx2.mjs
// Liest apps/web/public/boden/<art>.webp (aus tools/boden_texturen.py) und schreibt apps/web/public/boden/ktx/<art>.ktx2.
// Braucht (nicht im Projekt): npm i --no-save ktx2-encoder@0.6.0 sharp   (oder das Skript in einen Ordner mit beiden Paketen kopieren und BODEN_DIR setzen)
import { encodeToKTX2 } from 'ktx2-encoder';
import sharp from 'sharp';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ARTEN = ['wiese', 'moos', 'wald', 'pfad', 'dorf', 'geroell', 'ufer', 'wegerde', 'pflaster', 'sand', 'sandstein', 'schlamm', 'schnee', 'asche', 'kruste', 'lava', 'schnee2', 'laub1', 'laub2', 'laub3', 'schneedecke', 'brand', 'schotter', 'geroellfeld'];
const D = process.env.BODEN_DIR || fileURLToPath(new URL('../apps/web/public/boden/', import.meta.url)); // BODEN_DIR: wenn das Skript zum Ausführen in einen Ordner mit den Paketen kopiert wird
const imageDecoder = async (buf) => { const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
const nur = process.argv[2] ? process.argv[2].split(',') : ARTEN;
for (const a of ARTEN) {
  if (!nur.includes(a)) continue;
  const k = await encodeToKTX2(new Uint8Array(readFileSync(D + a + '.webp')), { isUASTC: true, generateMipmap: true, isSetKTX2SRGBTransferFunc: true, needSupercompression: true, uastcLDRQualityLevel: 2, enableRDO: false, imageDecoder });
  writeFileSync(D + 'ktx/' + a + '.ktx2', k); console.log(a, Math.round(statSync(D + 'ktx/' + a + '.ktx2').size / 1024), 'KB');
}
