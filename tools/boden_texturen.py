"""Fotoböden aufbereiten: python3 tools/boden_texturen.py <Ordner mit den Quellbildern>
Je Bodenart: Ausschnitt (Wiese/Waldboden sind im Bild 2 × 2 wiederholt → ein Viertel), 1024², nahtlos gemacht (halbe Breite verschoben,
Randzone mit dem Original überblendet), Höhe (helle Steine/Büschel hoch, aus Helligkeit minus Umgebung) als Alpha 0,5–1 (Leinwand verfälscht Farben bei kleinem Alpha),
gespeichert als WebP nach apps/web/public/boden/<art>.webp. Gibt die mittlere Farbe (linear) je Art für BODEN_MITTEL in grafik.ts aus."""
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter
QUELLEN = {  # Art: (Dateiname, Viertel ausschneiden)
  'wiese': ('Gemini_Generated_Image_mmtkmemmtkmemmtk.jpeg', True),
  'moos': ('Gemini_Generated_Image_isrkveisrkveisrk.jpeg', False),
  'wald': ('Gemini_Generated_Image_s6pyyjs6pyyjs6py.jpeg', True),
  'pfad': ('Gemini_Generated_Image_t467kht467kht467.jpeg', False),
  'dorf': ('Gemini_Generated_Image_xzvi7uxzvi7uxzvi.jpeg', False),
  'geroell': ('Gemini_Generated_Image_gdh3q4gdh3q4gdh3.jpeg', False),
  'ufer': ('61.webp', (600, 960, 1140, 1500)),   # Uferkies (Foto), nur der trockene Streifen; im Spiel kleiner (FOTO_MASSSTAB)
}
# Wegbänder: entlang = x (nahtlos nur in x), quer = y (Rand – Mitte – Rand); im Spiel entlang der Wegrichtung gelegt
BAENDER = {
  'wegerde': ('65_ohne.png', (0, 0, 1766, 1026)),  # Waldweg (Wasserzeichen in der Mitte mit einem Streifen aus dem Bild überdeckt): Bewuchs – festgetretener Boden mit Nadeln und Laub – Bewuchs
  'pflaster': ('63.webp', (0, 62, 1068, 690)),                                       # Kopfsteinpflaster mit Erde an den Seiten
}
N = 1024
ZIEL = os.path.join(os.path.dirname(__file__), '..', 'apps', 'web', 'public', 'boden')
def nahtlos(a):
    r = np.roll(np.roll(a, N // 2, 0), N // 2, 1)
    x = np.abs(np.arange(N) - (N - 1) / 2) / (N / 2); w = np.clip((x - 0.72) / 0.28, 0, 1); w = w * w * (3 - 2 * w)
    W = np.maximum(w[None, :], w[:, None])[..., None]
    return a * (1 - W) + r * W
def lin(v): return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
def nahtlosX(a):
    r = np.roll(a, N // 2, 1); x = np.abs(np.arange(N) - (N - 1) / 2) / (N / 2); w = np.clip((x - 0.7) / 0.3, 0, 1); w = (w * w * (3 - 2 * w))[None, :, None]
    return a * (1 - w) + r * w
mittel = {}
QUELLEN.update(BAENDER)
NUR = sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] != '-' else None  # optional: nur diese Arten neu
HELL = {'pflaster': 1.6}  # dunkle Vorlagen aufhellen
for art, (f, viertel) in QUELLEN.items():
    if NUR and art not in NUR: continue
    im = Image.open(os.path.join(sys.argv[1], f)).convert('RGB')
    im = im.crop(viertel).resize((N, N), Image.LANCZOS) if isinstance(viertel, tuple) else im.crop((0, 0, im.width // 2, im.height // 2)).resize((N, N), Image.LANCZOS) if viertel else im.resize((N, N), Image.LANCZOS)
    a = nahtlos(np.asarray(im, dtype=np.float32) / 255) if art not in BAENDER else nahtlosX(np.asarray(im, dtype=np.float32) / 255)
    if art in HELL: a = np.clip(a * HELL[art] + 0.02, 0, 1)
    L = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    def blur(x, r): return np.asarray(Image.fromarray(np.clip(x * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255
    h = 0.5 + (L - blur(L, 20)) * 1.8 + (blur(L, 3) - blur(L, 40)) * 0.8
    h = np.clip(blur(np.clip(h, 0, 1), 1.2), 0, 1)
    rgba = np.dstack([a, 0.5 + 0.5 * h]); rgba = np.clip(rgba * 255 + 0.5, 0, 255).astype(np.uint8)
    Image.fromarray(rgba, 'RGBA').save(os.path.join(ZIEL, art + '.webp'), quality=82, method=6)
    mittel[art] = [round(float(v), 4) for v in lin(a).reshape(-1, 3).mean(0)]
    print(art, os.path.getsize(os.path.join(ZIEL, art + '.webp')) // 1024, 'KB', mittel[art])
# freie Texturen (CC0, Poly Haven / ambientCG; Quelle: tools/boden_quellen.md), schon nahtlos, Höhe aus der Höhenkarte (Displacement)
CC0 = {  # Art: Dateistamm im Ordner sys.argv[3] (…_farbe.jpg, …_hoehe.jpg)
  'sand': 'coast_sand_01', 'sandstein': 'coast_sand_rocks_02', 'schlamm': 'brown_mud_02', 'schnee': 'snow_03', 'schnee2': 'snow_field_aerial',
  'asche': 'dark_rock_02', 'kruste': 'Lava003', 'lava': 'Lava004', 'laub1': 'forest_leaves_04', 'laub2': 'dry_decay_leaves', 'laub3': 'leaves_forest_ground', 'schneedecke': 'snow_04',
  'brand': 'burned_ground_01', 'schotter': 'rocks_ground_02', 'geroellfeld': 'aerial_rocks_02',  # Ascheflächen; geroellfeld im Spiel 35 % entsättigt und ×0,9 (Moos gedämpft), brand 20 % entsättigt, linear ×0,5 (dunkler, leicht warm)
}
FELS = {'fels1': 'rock_boulder_dry', 'fels2': 'rock_08'}  # Felsbrocken (natur.ts): Farbe und Reliefkarte (…_normal.jpg, OpenGL) als <art>n.webp
if len(sys.argv) > 3:
    Q = sys.argv[3]
    for art, f in CC0.items():
        if NUR and art not in NUR: continue
        a = np.asarray(Image.open(os.path.join(Q, f + '_farbe.jpg')).convert('RGB').resize((N, N), Image.LANCZOS), dtype=np.float32) / 255
        d = np.asarray(Image.open(os.path.join(Q, f + '_hoehe.jpg')).convert('L').resize((N, N), Image.LANCZOS), dtype=np.float32) / 255
        h = np.clip(0.5 + (d - d.mean()) / (d.std() + 1e-4) * 0.2, 0, 1)
        rgba = np.clip(np.dstack([a, 0.5 + 0.5 * h]) * 255 + 0.5, 0, 255).astype(np.uint8)
        Image.fromarray(rgba, 'RGBA').save(os.path.join(ZIEL, art + '.webp'), quality=82, method=6)
        mittel[art] = [round(float(v), 4) for v in lin(a).reshape(-1, 3).mean(0)]; print(art, mittel[art])
    for art, f in FELS.items():
        if NUR and art not in NUR: continue
        Image.open(os.path.join(Q, f + '_farbe.jpg')).convert('RGB').resize((N, N), Image.LANCZOS).save(os.path.join(ZIEL, art + '.webp'), quality=82, method=6)
        Image.open(os.path.join(Q, f + '_normal.jpg')).convert('RGB').resize((N, N), Image.LANCZOS).save(os.path.join(ZIEL, art + 'n.webp'), quality=90, method=6); print(art)
print(json.dumps(mittel))
