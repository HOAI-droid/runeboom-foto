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
}
N = 1024
ZIEL = os.path.join(os.path.dirname(__file__), '..', 'apps', 'web', 'public', 'boden')
def nahtlos(a):
    r = np.roll(np.roll(a, N // 2, 0), N // 2, 1)
    x = np.abs(np.arange(N) - (N - 1) / 2) / (N / 2); w = np.clip((x - 0.72) / 0.28, 0, 1); w = w * w * (3 - 2 * w)
    W = np.maximum(w[None, :], w[:, None])[..., None]
    return a * (1 - W) + r * W
def lin(v): return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
mittel = {}
for art, (f, viertel) in QUELLEN.items():
    im = Image.open(os.path.join(sys.argv[1], f)).convert('RGB')
    im = im.crop((0, 0, im.width // 2, im.height // 2)).resize((N, N), Image.LANCZOS) if viertel else im.resize((N, N), Image.LANCZOS)
    a = nahtlos(np.asarray(im, dtype=np.float32) / 255)
    L = a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    def blur(x, r): return np.asarray(Image.fromarray(np.clip(x * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255
    h = 0.5 + (L - blur(L, 20)) * 1.8 + (blur(L, 3) - blur(L, 40)) * 0.8
    h = np.clip(blur(np.clip(h, 0, 1), 1.2), 0, 1)
    rgba = np.dstack([a, 0.5 + 0.5 * h]); rgba = np.clip(rgba * 255 + 0.5, 0, 255).astype(np.uint8)
    Image.fromarray(rgba, 'RGBA').save(os.path.join(ZIEL, art + '.webp'), quality=82, method=6)
    mittel[art] = [round(float(v), 4) for v in lin(a).reshape(-1, 3).mean(0)]
    print(art, os.path.getsize(os.path.join(ZIEL, art + '.webp')) // 1024, 'KB', mittel[art])
print(json.dumps(mittel))
