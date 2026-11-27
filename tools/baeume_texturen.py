"""PNG-Texturen der Baummodelle (aus baeume_backen.mjs, Ordner roh/) als kleine WebP-Dateien ablegen.
Aufruf: python3 tools/baeume_texturen.py apps/web/public/baeume
Rinde: 256 px breit (Streifen bleiben nahtlos wiederholbar), Laub: 512 px mit Alpha."""
import json, os, sys
from PIL import Image
aus = sys.argv[1]
roh = os.path.join(aus, 'roh')
meta = json.load(open(os.path.join(aus, 'baeume.json')))
rinde = {m['rinde']['tex'] for m in meta['modelle']}
laub = {m['laub']['tex'] for m in meta['modelle']}
for h in sorted(rinde | laub):
    im = Image.open(os.path.join(roh, h + '.png'))
    if h in rinde:
        im = im.convert('RGB'); im = im.resize((256, 256 if im.size[1] <= 512 else 512), Image.LANCZOS); im.save(os.path.join(aus, h + '.webp'), quality=82)
    else:
        im = im.convert('RGBA'); im = im.resize((512, 512), Image.LANCZOS); im.save(os.path.join(aus, h + '.webp'), quality=80, method=6)
    print(h, 'Rinde' if h in rinde else 'Laub', os.path.getsize(os.path.join(aus, h + '.webp')) // 1024, 'KB')
