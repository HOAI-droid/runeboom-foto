# CLAUDE.md – runeBOOM

Episches Fantasy-Tower-Defense im Voxelstil. Name: **runeBOOM · Die Feste der Erfinder** (kurz runeBOOM).
Schwesterprojekt von overBOOM (https://github.com/HOAI-droid/overBOOM); Technik und Grafikstil
orientieren sich an dessen Zweig `grafik`.

- Oberfläche, Commit-Nachrichten, README und Releases auf **Deutsch**.
- Konzeptbuch: `docs/konzeptbuch.html` (eigenständige Seite, Three.js 0.170 vom CDN). Wird bei
  Konzeptänderungen mitgepflegt. Projektseite (DE/EN): `docs/index.html`, Bilder in `docs/bilder/`.

## Festgelegte Entscheidungen (Konzept)

- Genre: Tower Defense mit Basisbau auf offener Karte (Mauern, Türme, Gebäude, Wirtschaft), **kein Held**.
- Tagesablauf: **Tag ruhig** (sammeln, bauen, forschen, Späher), **Nacht = Welle**, Morgen = Erfinden.
- Fortschritt über **Erfindungen** (2–3 Bausteine fusionieren, offene + geheime Rezepte), Türme/Gebäude
  einzeln umrüsten → Altes steht neben Neuem. Rezeptbuch bleibt (Wissen, keine Stärke).
- Zeitalter (Fantasy, nicht Menschheitsgeschichte): Holz & Runen, Glut & Alchemie, Uhrwerk & Dampf, Blitz & Kristall.
  Je Turm und Zeitalter zwei Zweige; benachbarte Türme verschmelzbar.
- Völker (wählbar, 3): **Glutborn** (Basalt, Kupfer, Glut → Plasma), **Hainmar** (lebendes Holz, Harz → Sonnenstrahl),
  **Sturmweber** (Marmor, Messing, Wind → Blitz).
- Wesen: Moorwicht, Steintroll, Schattenwolf (verborgen), Drachling (Flieger), Nebelrochen (Flieger). Flieger
  schweben über dem Boden und werfen Schatten.
- Modi: **Weltreise** (Regionen 256 × 256, 5–20 Min.) und **Stammfeste** (1024 × 1024, nicht endlos, speichern/fortsetzen).
- Welt prozedural aus **Weltcode** (z. B. NEBELKRAKE-4127), deterministisch, offline teilbar.
- **Nebel** über Unerkundetem als Bodennebel (ca. 7–8 m hoch), der in Schwaden zieht und mal dichter, mal dünner ist: Gelände und Wesen verborgen, Baumkronen und Bergkuppen ragen heraus. Späher/Außenposten decken auf; einmal erspäht bleibt sichtbar.
- **Licht:** nachts sieht man ohne Licht nur Umrisse/Augen; Leuchttürme geben Bonus auf Reichweite und
  Treffsicherheit; höhere Stufe erkennt Verborgenes besser (Fackelmast, Leuchtfeuer, Spiegel-Scheinwerfer,
  Kristall-Leuchtfeuer).
- Singleplayer zuerst. Stimmung episch mit fantasievollen Wesen.

## Grafik

- Ein Block ≈ 1 m. Boden in ganzen Blöcken, Türme/Gebäude/Bäume in halben Voxeln, Menschen ca. 1,8 Blöcke
  in Achtel-Voxeln, Wesen in Viertel- bis Fünftel-Voxeln.
- Licht: Tag = goldene Stunde, Nacht = Mondlicht mit leuchtenden Fenstern, Fackeln, Runen, Kristallen.
  Leuchtflächen gedämpft, **keine schwebenden Lichtpunkte/Teilchen**.
- Nachbearbeitung wie overBOOM `grafik`: weiche Schatten, Bloom, warme Lichter/kühle Schatten, Vignette,
  leichter Tilt-Shift. **Keine Umrisslinien.** Lichtkegel von Scheinwerfern nur als Hauch sichtbar, die Aufhellung der angestrahlten Flächen trägt die Wirkung.
- Kamera schräg von oben, frei drehbar und zoombar, auf allen Geräten.
- Wasser- und Lavabecken leicht abgesenkt und animiert (Lava nach `render/src/lava.ts` aus overBOOM).
- Große Welt: Kacheln 32 × 32, im Web Worker gebaut, Detailstufen (nah fein, fern Übersicht), ferne Kacheln
  freigeben; Lichter später über eine Lichtkarte statt echter Lichtquellen.

## Foto-Look (Referenz: `docs/bilder/referenz-foto-look.webp`)

Ziel der späteren Spielgrafik: Natur so fotorealistisch wie auf dem Referenzbild (links goldener Morgen mit Nebel und Lichtstrahlen,
rechts Nacht mit Kristallen und Wellen). Umsetzung in diesem Repo (Schalter `GLATT.an` in `schalter.ts`):

- **Gelände** (`gelaende.ts`, `bodenHoehe()`/`eckeHoehe()` in `welt.ts`): Höhennetz statt Blöcken, Höhe = gewichteter Mittelwert über 4 × 4 Spalten
  (Stufen werden Hänge), Becken liegen etwas tiefer, Wasser-/Lavaspiegel (`WASSER_Y`, `LAVA_Y`) ragt über die Nachbarspalten, damit die Uferlinie der
  Boden bestimmt. Vertexfarben: Mittel der Spalten, große warm/kühle Flecken, kahle Stellen, Fels an Steilhängen, Sand/Schlamm am Ufer.
  Nah (Stufe 3) 2 × 2 Eckpunkte je Block, sonst 1 × 1; am Kachelrand nie Höhenrauschen (Nähte). Übersicht (`uebersichtNetz()`) ebenso glatt.
  **Figuren und Pflanzen stehen auf `bodenHoehe()`** (in `objekte.ts` als `hoehe` eingebunden); die Simulation rechnet weiter mit `hoehe()` (ganze Blöcke).
- **Bäume** (`natur.ts`): Laubkronen aus ~170 Laubkarten (Blatttextur mit Alpha-Schnitt, nach außen geneigt, Normalen kugelig) über dunklem Kern;
  Tannen aus Zweigfächern (Nadeltextur) in Stockwerken; Mittelstufe (Stufe 2) mit weniger Karten. Neue Pflanzenteile brauchen UV auf den deckenden
  Streifen (`vereint(teile, true)`). Ferner Wald (`baueWald`): weich ausgebeulte Eiformen statt Würfel.
- **Texturen und Varianten** (`texturen.ts`, `natur.ts`): alle Texturen prozedural auf Leinwand gemalt, Grauwerte (Farbe aus Vertexfarben): `bodenTex` (Boden, per UV Weltkoordinate/6 auf Kachel und Übersicht),
  `felsTex`, `grasTex`, `laubTex`, `nadelTex`. Bäume, Büsche, Felsen, Gras, Blumen, Schilf, Farne entstehen aus Zufallsparametern je Variante (`NV` = Zahl der Varianten;
  Laub: Stammhöhe/-neigung, 1–3 Kronenlappen, Farbverschiebung), Instanzen zusätzlich mit eigener Breite/Höhe, Schieflage und Farbton. Ufer: Schilf und Kiesel (chunk.ts),
  Wasser ohne Pixelraster (glatte Wellen, beide Shader).
- **Wesen** (`wesen.ts`): glatte Körper aus Blobs/Röhren; Beine und Arme über `kette()` mit Gelenken (Hüfte → Knie, Schulter → Ellbogen, Zehen/Finger mit Krallen), Flügel mit Flügelhand; `Glied.eltern` verkettet Gelenke, `GlattSchar.winkel()` rechnet sie. **Neue Wesen mit `kette()` bauen.**
- **Burg** (`glatt.ts`, Vorbild Konzeptbild): rauer Bruchstein (`steinTex`: unregelmäßige Steine, dunkler Mörtel, Moos/Flechten/Schmutz), Fachwerk-Obergeschosse (`obergeschoss()`, `fachwerk()`), steile Schieferdächer (`satteldach()` mit Fachwerkgiebeln, Kreuzdach), Eckspitzen, Holzturm, Torhalle mit `torhaus()`, eingelassene Fenster (`fenster()`, `rahmen()`), Kristalle in den Mauern (`kristall()`). Alles wird am Ende je Material zu wenigen Netzen verschmolzen (`verschmelzen()`). **Nie glattgeleckt: unregelmäßig, verwittert, asymmetrisch.** Wachturm: `glatteWachturm()` im selben Stil (Völker färben das Dach). Übrige Gebäude noch Voxel.
- **Fertige Baummodelle** (`baeume.ts`, Daten in `apps/web/public/baeume/`): aus 24 GLB-Bäumen (Quellen nicht im Repo, je 5–8 MB) wurden 16 ausgewählt (Tanne, Laub, Herbst, Leucht, Busch). `tools/baeume_backen.mjs <GLB-Ordner>` skaliert (Höhe in Blöcken), mischt die Laubkarten (nur ein Teil bleibt, nah ×1,3 vergrößert, mittel nur 35 % ×2,1), nimmt Holz nur mit den größten Dreiecken (dünne Zweige fallen weg; `nurGroesste`) und schreibt `baeume.bin` (quantisiert) + `baeume.json`; `tools/baeume_texturen.py` macht WebP-Texturen. `baeumeLaden()` läuft vor dem Spielstart (main.ts), `baumNetz()` liefert Holz + Laub je Art/Variante/Detailstufe, `natur.ts` instanziert beides getrennt. **Fehlt die Datei, bleiben die selbst gebauten Bäume.** Neue Modelle: in `MODELLE` des Skripts eintragen, Art in `natur.ts` mit `baumArtZuordnen` anmelden.
- **Fernbilder** (`imposter.ts`): Beim Laden wird jedes Baummodell einmal mit der 2D-Leinwand von der Seite in einen Atlas gemalt (Laubkarten mit Blatttextur, Holz als Dreiecke). Ferne Bäume (Kacheln der Stufe 2 als ein Netz je Kachel, ferner Wald als Instanzen) sind gekreuzte Flächen mit diesem Bild; Büsche und tote Bäume bleiben Geometrie/Eiformen. Bäume nah/mittel/weit: `baumNetz(art, v, true | false | 'weit')`, Kronen mit Höhenverlauf (Vertexfarben), Laubkarten außen bevorzugt ausgedünnt (`baeume_backen.mjs`). (Altbestand, nur noch Rückfall.)
- **Welt-Bewuchs** (`bewuchs.ts`, seit 0.10.2): Bäume, Felsen und Pflanzen der **ganzen Welt** werden einmal beim Start erzeugt (Worker: `bauChunk(…, 'natur')`, 16 Kacheln je Auftrag, `naturPumpe()` in weltansicht.ts) und nur bei echten Änderungen je Kachel erneuert (`kachelNeu()`: gefällt, Trampel, Bauten, Straßen, Ebnen). Das Spiel zeigt sich erst, wenn alles steht (`bewuchs.fertig()` in `bereit()`). Kacheln tragen nur noch Boden, Becken, Kristallfelder (`teile: 'boden'`, eine Stufe). Regionen 256 m, Ausblendung je Zelle 128 m.
  **Nichts taucht auf oder verschwindet:** Bäume und große Felsen haben eine nahe (volle) und eine ferne Fassung; welche gilt, entscheidet **je Instanz die Bildgröße** (`PX_BAUM` = 50, `PX_FELS` = 13, Morphbeginn 28 px; Felsen ab Größe 0,25 inkl. Ufersteine), gewechselt wird nur bei kleiner Bildgröße und immer weich über ein gegenläufiges Pixelmuster (Instanzattribut `aUeb` = Startzeit/Richtung, Uhr `UHR`, `instFassung(mat, 1|2, schrumpf)` in grafik.ts, beide Shader-Fassungen). Kleines (Blumen, Farne, Schilf, Kiesel) hat eine Fassung und **schrumpft** stufenlos (`aInst`, `SCHRUMPF_K`, `SCHRUMPF_MAX` = 260 m, voll bis zwei Drittel davon; je Art ein Anteil `WEITE` in bewuchs.ts: Schilf, Kiesel und Blütenkissen 1, Blumen/Farne 0,75, sonst 0,45). Ferne Felsen = grober Hauptbrocken gleicher Form (`fels(v, true)`).
  **Fernbilder der Bäume** (`oktimposter.ts`): jedes Baummodell wird beim Laden mit der Grafikkarte aus 20 Himmelsrichtungen × 3 Höhenwinkeln in einen Atlas gerendert (Farbe + Normalen, `await oktBacken(renderer, zelle)` in main.ts; WebGPU zählt Ausschnitte von oben; danach in eine DataTexture mit Mipmaps zurückgelesen, sonst löchrige Kronen). Nebel erzwingt keine Fernbilder mehr (nur die Bildgröße, `PX_BAUM` = 50). Ferne Bäume = eine zur Kamera gedrehte Fläche, die die vier nächsten Ansichten mischt und mit den gebackenen Normalen beleuchtet wird (Material-Merkmal `userData.okt`, GLSL in `mitLichtkarte`, TSL in knoten.ts; Instanzattribute `aPos`, `aOkt`). Prüfen: `window.runeboom.oktBild(0|1)` liefert den Atlas als Bild. Messen: `window.runeboom.welt.bewuchs.messen()` (Dreiecke je Teil).
  **Geomorphing der Felsen:** die feine Fassung kennt je Eckpunkt Lage und Normale auf der groben (`morphZiel()` in natur.ts, Attribute `aMorphP`/`aMorphN`; Begleitsteine schrumpfen zur Mitte, `morphWeg`), je Instanz `aMorph` (Mitte, Größe) und `aDreh` (Drehung, Maßstab); zwischen `MORPH_K.x` (28 px) und `.y` (`PX_FELS`) gleitet sie stufenlos in die grobe Form, erst dann wird gewechselt (`instFassung(…, morph)`, beide Shader-Fassungen; in TSL wirkt `positionNode` in Weltkoordinaten).
- **Bodendetail** (`texturen.ts` `bodenDetailTex()`, Shader `BODEN_GLSL` in grafik.ts und `boden` in knoten.ts): vier Grauwert-Kanäle, gemischt nach der Vertexfarbe (grün → Wiese, grau → Stein, sonst Weg/Erde). **Gras** ist **keine Geometrie**. **Fotoböden** (`boden.ts`, Texturen `apps/web/public/boden/<art>.webp` aus `tools/boden_texturen.py`, Quellen `tools/boden_quellen.md`, Höhe im Alpha 0,5–1): Texturstapel `BODEN_ARTEN` (24 Ebenen: Wiese, Moos, Waldboden, Pfad, Dorf, Geröll, Ufer, Wegerde, Pflaster, Sand, Sand mit Steinen, Schlamm, Schnee, Asche, Kruste, Lava, Schneefläche, drei Laub, Schneedecke, verbrannter Boden, Steinboden, Geröllfeld; niedrige Grafik 512²). Der Worker schreibt je Eckpunkt 17 Gewichte (`bodenGewichte()`/`uebersichtGewichte()` in gelaende.ts, Plätze `G`/`GZAHL`, Attribute `aB1`–`aB5`, `aB1.w` = Licht; Platz k → Ebene k < 7 ? k : k < 14 ? k + 2 : k + 7; Ascheflächen über `ascheVerteilen()`: grundsätzlich Steinboden/Geröllfeld in großen Flecken, schmaler ausgefranster Saum aus verbranntem Boden (`ascheRand()`), dunkler Fels und Brandflecken nur als Ausnahme, Kruste zur Lava; Uferart je Abschnitt über `uferVerteilen()`), dazu das Straßenband `aWeg` (`wegAn()`, Straßen aus `Spiel.strassen`). Der Shader (`FOTO_GLSL` in grafik.ts, `fotoBoden()` in knoten.ts) mischt je Pixel die zwei stärksten Arten in Sechseck-Kachelung plus grober Lage mit Höhenmischung (`FOTO_W`, Maßstab je Ebene `FOTO_MASSSTAB`), Herbst legt Laub darüber, Winter eine Schneedecke (nach `jahreszeit()`); `BODEN_FOTO.einfach` = niedrige Grafikstufe. Die Übersicht (Fernsicht) nutzt dieselben Böden. Felsbrocken: Gesteinsfotos `fels1.webp` (Findling, grau) und `fels2.webp` (Kalk, sandgrau) im Wechsel je Variante (`FELS_FOTO`) mit Reliefkarten `fels1n/fels2n.webp` (`FELS_RELIEF`; in TSL auf die gemorphte Normale gelegt), Moos auf Oberseiten über die Vertexfarbe. Gebirgstönung `GEBIRGE` neutral (sonst rosa). Felsflächen (chunk.ts, Gebirgsschleife): Geröll in Flecken, Farne, Büsche, vereinzelt Krüppelkiefern, Felsnelken, nicht an Gebäuden. Test: `window.runeboom.jz = 2.5` setzt eine feste Jahreszeit. **KTX2:** `boden.ts` lädt zuerst `boden/ktx/<art>.ktx2` (Basis UASTC aus `tools/boden_ktx2.mjs`, Transcoder in `apps/web/public/basis/`) und setzt daraus einen komprimierten Texturstapel zusammen (BC7/ASTC/ETC2 je Gerät, etwa ¼ Grafikspeicher); ohne komprimiertes Format oder bei fehlenden Dateien die WebP-Fassung. Nach Änderungen an den WebP-Böden KTX2 neu erzeugen. **Felsen**: `fels(v, grob)` in natur.ts (fein ~340 Dreiecke, grob = Hauptbrocken). `trampel.ts`: Trampelpfade und Gebäudegrundrisse gehen an den Worker, Boden wird dort erdig (Gras folgt der Bodenfarbe), Bäume werden zur Siedlung hin kleiner. Tiefenwirkung (Dunst) in beiden Shadern (`DUNST_GLSL`).
- **Gebäude im neuen Stil** (glatt.ts): Burg, Wachturm, Wohnhaus (`glatteHaus`), Bauernhof (`glatterHof`), Fischerhütte (`glatteFischerhuette`), Holzfäller (`glatterHolzfaeller`), je mit Ausbaustufen und Varianten (`g.id % 3`), Volk färbt das Dach. Dazu Steinbruch, Kristallmine, Erzmine, Sägewerk (`glatterSteinbruch`, `glatteKristallmine`, `glatteErzmine`, `glatteSaegewerk`). Dazu Werkstatt, Schmelze, Schleiferei (`glatteWerkstatt`, `glatteSchmelze`, `glatteSchleiferei`). Dazu Mauer (`glatteMauer`: Stahlguss + Schadensstufen 0–2), Tor (`glatterTor`) und Außenposten (`glatterAussenposten`: Palisade, Mini-Wachturm, Hütte, Lagerfeuer). Dazu Schützenturm, Feuertopf-Schleuder, Fackelmast (`glatterSchuetzenturm`, `glatterFeuertopf`, `glatterFackelmast`: Stufen 1–3, Zweigbanner). Dazu Bolzen-Repetierer, Kanonenturm, Leuchtfeuer (`glatterRepetierer`, `glatterKanone`, `glatteLeuchtfeuer`). Dazu Kristall-Laser, Blitzspule, Spiegel-Scheinwerfer, Kristall-Leuchtfeuer (`glatterLaser`, `glatteBlitzspule`, `glatterScheinwerfer`, `glatteKristallfeuer`). Dazu Fusionstürme (`glatterBrandturm`, `glatterLeuchtpfeil`, `glatterDoppelturm`, `glatterGlutmoerser`, bauen auf Wachturm/Feuertopf auf). **Menschen** sind glatt (`glatterMensch` in wesen.ts, Optionen `MenschOpt`: Haar, Bart, Helm, Kapuze, Brille, Schürze, Axt/Hacke/Sack; Mützen sitzen bei y + 2,0). Dazu Ätherbogen, Sternkanone, Lichtsäule (`glatterAetherbogen`, `glatteSternkanone`, `glatteLichtsaeule`). Dazu Sonnenstrahl, Plasmawerfer, Sturmturm (`glatterSonnenstrahl`, `glatterPlasmawerfer`, `glatterSturmturm`). **Tiere** (`tiere.ts`, Daten `apps/web/public/tiere/`, `tools/tiere_backen.mjs`) und **Menschen** (`leute.ts`) sind gebackene Craftpix-Figuren, Normalen weich über `toCreasedNormals`, Größenfaktoren je Tierart in `Tierwelt.arten`. Dazu Glutborn-Großbauten (`glatteLavaschleuder`, `glatterSchlackengrund`, `glatterFeuerschlund`). Dazu Großbauten Hainmar/Sturmweber (`glatteSamenschleuder` … `glatteDonnerglocke`), acht Wunder (`WUNDER_BAU`), Fallen, Siegelstein (`glatterSiegelstein`), Ruinen (`glatteRuine`) und die **Baustelle** (`baustelle()` in glatt.ts: das fertige Modell wird bis zur Bauhöhe abgeschnitten, dazu Holzgerüst; Voxel-Gerüst nur noch für Gebäude ohne Foto-Look-Modell). Alle Gebäude im Foto-Look; offen: Erfinderskizzen in der Oberfläche. Berge: Felsbrocken in Gruppen auf Fels-/Schneespalten (chunk.ts, Tönung 2 = graues Gestein).
- **Rauch, Dampf, Feuer** (`dampf.ts`, Klasse `Dampf`): weiche Wolkenflächen (Rauschtextur, zur Kamera gedreht), wachsen, steigen und driften mit dem Wind; ohne eigene Shader (läuft in WebGL und WebGPU). Rauch/Dampf in fünf Deckkraftstufen (je ein Instanznetz), Feuer additiv mit Farbverlauf Weißgelb → Orange → Rot → Schwarz. Dauerquellen (`Objekte.dampfQuellen()`: Repetierer, Feuertopf, Schmelze, Werkstatt, Leucht-/Fackelmast, brennende Gebäude), Feuerstrahl der Drachen über `Dampf.stoss()` (Ereignis `feuer`). Test/Bild: `obj.dampf.vorspulen(sek, camera)`.
- **Felsen** (`natur.ts`, `felsbrocken()`): an zufälligen Ebenen abgeschnittene Kugeln, Schichtung, Moos auf Oberseiten.
- **Dunst und Lichtstrahlen** (`grafik.ts`): `uDunst` im Nebelshader (beide Fassungen) lässt Schwaden auch über Erkundetem ziehen (Tag stärker,
  `werte.dunst`, in niedriger Grafik aus); `Lichtstrahlen` = wenige lange Additiv-Bahnen aus Standardmaterialien (laufen bei WebGL und WebGPU), an der Welt verankert.
- Testen im Browser: Vite starten, mit Playwright (WebGL, SwiftShader) `window.runeboom.camera`/`controls` setzen und `menueStopp = true` (Menühintergrund);
  ein Bild dauert im Software-Renderer mehrere Sekunden, Zeitlimit des Screenshots erhöhen.

## Technik

Gerüst wie overBOOM: TypeScript, Three.js, Vite; Simulation (`packages/core`) ohne DOM, nur mit Seed (`rng`, `h3`),
fester Takt `DT = 1/20`, läuft in Node (`npm test`). Später: Tauri (Windows/Mac/Linux, Steam), Capacitor
(iOS/Android), UWP-Hülle (Xbox). Browser über GitHub Pages (`.github/workflows/pages.yml`).

```
packages/core/src/
  zufall.ts    h3, rng, noise, fbm, Weltcode ↔ Seed
  welt.ts      Welt 1024 × 1024: spalte(), deko() (Bäume/Felsen, gleich für Grafik und Simulation), orte(), begehbar()
  daten.ts     Spielwerte: GEBAEUDE, GEGNER, ERFINDUNGEN, welle(n), Tagesdauer
  flow.ts      Wegfeld (Dijkstra) im Ausschnitt Feste ↔ Risse; Gebäude teuer, aber passierbar (Angriff)
  spiel.ts     Spiel: Phasen Tag/Nacht/Morgen, Bauen, Ertrag, Wesen, Türme, Geschosse, Licht, Nebel, Speichern
packages/render/src/
  voxel.ts     Grid + meshVoxels (Umgebungsverdeckung je Ecke; Töpfe fest/leuchtend/Lampe)
  modelle.ts   alle Voxel-Modelle (halbe Voxel; Menschen Achtel, Wesen eigene Maßstäbe)
  chunk.ts     Kachel und Übersicht bauen (läuft im Worker welt.worker.ts, eingebunden mit ?worker&inline)
  grafik.ts    Materialien, Lichtkarte (1024² R8, nachts als Eigenleuchten), Wasser/Lava, Himmel, Tag↔Nacht, Nachbearbeitung
  weltansicht.ts Kacheln nachladen/freigeben, Übersicht (ausgeblendet unter feinen Kacheln), Bodennebel
  objekte.ts   Gebäude (Klone), Wesen/Arbeiter (InstancedMesh), Geschosse, Trümmer, Bauvorschau, Reichweiten
apps/web/      index.html (Oberfläche, Stil wie Konzeptbuch), src/main.ts (Hauptschleife, Eingabe, Menü)
```

- `window.runeboom.spiel` gibt in der Konsole Zugriff auf die laufende Partie (für Tests).
- Einzeldatei-Fassung für eine Vorschau: `npm run build:artifact` → `dist-single/runeboom.html`.
- Spielstand: `localStorage` `runeboom-spielstand-3` (automatisch zu Beginn jedes Tages, nachts nicht) und `runeboom-plaetze-1` (3 Plätze).
- Gleichgewicht prüfen: `node --experimental-strip-types tools/balance.ts WELTCODE NÄCHTE` (Bot, Schwierigkeit als 4. Parameter in `botPartie`).

## Stufenplan

- [x] Konzept und Stilentwürfe (`docs/konzeptbuch.html`)
- [x] Prototyp 0.1: Weltcode, Nebel/Späher, Tag-Nacht, Bauen (8 Gebäude), Licht, 4 Wesen, 4 Erfindungen, Speichern
- [x] 0.2 Leben in der Feste: grober Wald für die ganze Welt (Instanzen, unter feinen Kacheln ausgeblendet), Arbeiter
  (`Spiel.arbeiter`, Bäume fällen → `gefaellt`, Setzling nach 3, Baum nach 6 Tagen; Felsen 3× abbaubar → `abgebaut`),
  Kachel wird nach Änderung im Worker neu gebaut, Bogenschützen/Pfeile/Spuren/Brandflecken, Lebensbalken, Reparieren
  (nur am Tag, `reparieren()`, Morgen bessert nur 25 % aus), Wegvorschau (`wegVorschau()`), Nebelrochen mit Fracht,
  Klänge und Musik (`apps/web/src/klang.ts`, WebAudio), Einführung, Einstellungen (Lautstärke, Grafik hoch/mittel/niedrig),
  Start mit 250 Holz/120 Stein/25 Kristall + Holzfäller + Steinbruch, mittlere Maustaste verschiebt
- [x] 0.2.1: Arbeitsumkreis 32 (sonst ×1,6 weiter), Baum 3 Gänge (`gaenge`), Felsen 4 Gänge, Arbeiter schneller;
  Gelände ebnen (`ebnen()`, Höhen in `welt.ts` `setzeHoehe`, gespeichert, an den Worker übergeben; Kachelwände bis zum tiefsten Nachbarn)
- [x] 0.3 Zeitalter: Zeitalter über Schlüsselerfindungen (`zeitalter()`), Linien mit `von`/`zweige` (`umruesten()`, Dauer `UMBAU_DAUER`),
  `VERSCHMELZUNGEN` (`verschmelzen()`, `entdeckt` = Rezeptbuch), `HAUPT_STUFEN` mit Fähigkeiten (`faehigkeit()`, je Nacht einmal),
  Ruinen (`ruinen`, `wiederaufbauen()`/`raeumen()`), Wesen greifen im Vorbeigehen an (`nebenbei`), Panzer ab Nacht `PANZER_AB`,
  geheime Erfindungen, Bot `tools/balance.ts` im Test.
  Robustheit: Wasser watbar (Kosten 3,5), Entstehen nur an erreichbaren Stellen, Festhänge-Erkennung (`bester`/`stillstand`),
  `NACHT_MAX` beendet jede Nacht, `spiel.schritt()` in `main.ts` per try/catch abgesichert. **Eine Runde darf nie das Spiel anhalten.**
- [x] 0.4 Wachstum: Bevölkerung (`einwohner`, `wohnraum()`, `essen()`, `verteileArbeiter()`, Nahrung als Rohstoff, Haus/Hof/Fischer),
  Stufen I–III (`stufeOption()`/`stufeAusbauen()`, `STUFE_WERT`), Burg in 6 Stufen (`HAUPT_STUFEN`, `burg()` in modelle.ts), Turmgrenze,
  Runenkraft (`runenkraft()`, `g.kraft`), 37 Erfindungen mit `wissen`/`ab` und `SCHLUESSEL_VORWISSEN`, Risse aus `RISSE` (welt.ts),
  Welle gegen die schwächste Seite (`abwehrAmWeg`), neue Wesen + Rissfürst, Feuer (`zuende()`, `braende()`), Schwierigkeit, Nachtbericht.
  Hauptmenü über lebender Feste (`baueMenueWelt()`), Spielstände (Auto + 3 Plätze), Erfindungsbaum als eigene Ansicht.
  Wegfeld nutzt zwischengespeicherte Geländekosten (`grund`), Rohstoffquellen sind zwischengespeichert (`quellVersion`).
- [x] 0.5 Die lange Partie: 40 Nächte in vier Akten (`AKTE`, `ENDE_NACHT`), Siegel in Akt IV (`versiegelt`, `g.ritual`), Sieg mit Abspann
  (`phase 'gewonnen'`, `sieg`, `stat`), Völker (`VOELKER`, `volk`, Farbtausch `VOLK_FARBEN` über `Grid.tausch`), fünftes Zeitalter,
  Omen (`omenFuer()`), Wunder (`wunder`, eines aus zwei je Zeitalter, `bauzeit`), Leitsätze (`LEITSAETZE`, `leitsatzOffen`),
  Außenposten (Versorgung: `versorgt`), Verarbeitung (`umwandeln`, `verarbeiten()`), Fallen (`falle`, begehbar über `fallenIds`), Tor.
  Bauleiste in Gruppen (`BAUGRUPPEN`), Abwahl nach dem Setzen, Fenster ohne Scrollen. Projektseite DE/EN: `docs/index.html`.
- [x] 0.6 Sprachen und Apps: `t()` in `packages/core/src/sprache.ts` (deutscher Text = Schlüssel, `{a}`-Platzhalter), Tabellen
  `apps/web/src/sprachen/{en,fr,es}.ts`, `tools/texte_sammeln.ts` sammelt alle Schlüssel, Test `sprachen.test.ts` prüft Vollständigkeit.
  **Neue Texte immer in `t('…')` bzw. `tr('…')` einpacken und in allen drei Tabellen ergänzen.** Statische HTML-Texte übersetzt
  `uebersetzeStatisch()` (Elemente mit `data-dynamisch` ausgenommen). Enthüllung beim Laden (`enthuellen()`, `WeltAnsicht.bereit()`),
  Tag 140 s, Pause beim Nachtbericht, Einführung 8 Schritte, Hilfe F1, Touch (langer Druck), Bildrate, Klänge.
  Desktop-Apps: `src-tauri/` (Tauri 2, `frontendDist: ../dist`), Action `.github/workflows/apps.yml` baut Mac/Windows/Linux und legt ein
  Release `v<version>` mit festen Dateinamen an (`runeBOOM-mac.dmg`, `runeBOOM-windows-setup.exe`, `runeBOOM-linux.AppImage`, `.deb`);
  Release-Text aus `RELEASE_NOTES.md`. Version steht in `package.json`, `src-tauri/Cargo.toml` und `src-tauri/tauri.conf.json`.
- [x] 0.7 Flüssiger: Three.js 0.187, **WebGPU mit WebGL-Rückfall** (`neuerRenderer(canvas, einst.darstellung)` per Top-Level-await,
  Build-Ziel es2022). Alle eigenen Materialien entstehen über `FABRIK` in `grafik.ts` (WebGL-Shader); `knoten.ts` (nur bei WebGPU
  geladen) ersetzt sie durch TSL-Fassungen und die Nachbearbeitung durch `RenderPipeline`. **Neue Shader immer in beiden Fassungen.** **WebGPU erlaubt höchstens 8 Vertex-Puffer je Netz** (Instanzattribute, instanceMatrix und instanceColor zählen mit): zusätzliche Attribute verschränkt ablegen (`bodenGewichteSetzen()` in weltansicht.ts, Morphwerte in bewuchs.ts); `knoten-webgl` prüft diese Grenze nicht.
  Leistung: Kachel = ein Netz je Material (`vereine()` in chunk.ts), grober Wald in Bereichen 256 × 256 ohne Schatten, Nebel 5/3 Schichten
  (`nebelLagen`, frühes `discard` über Erkundetem), Nachbearbeitung Szene → Bloom → Tilt waagrecht → Abschluss (Tilt senkrecht, Farbe,
  Vignette, ACES, sRGB), Schatten `autoUpdate = false` (`schattenPlanen()`), Lichtkarte mit festem Teil, Scheinwerfer nur nachts,
  automatische Auflösung (`auflSchritt()`), Messwerte in der Bildrate-Anzeige und `window.runeboom.leistung()`.
  Bauleiste: Gruppen oben, Späher/Ebnen/Erfindungen in eigener Zeile (Raster 12 Spalten).
  Testen: Im Testbrowser stellt WebGPU keine Leinwand dar (Gerät geht verloren). Leinwand per Init-Skript auf eine Textur umleiten
  (`GPUCanvasContext.configure/getCurrentTexture` ersetzen), dann laufen WebGPU-Shader echt; Bilder über `darstellung: 'knoten-webgl'`
  (TSL über die WebGL-Schiene, nur für Tests).
- [x] 0.7.1 Lebendige Figuren: Scharen mit Gliedern (`Bauplan` je Modell ordnet Voxel nach Lage Beinen/Armen/Flügeln/Schwanz zu,
  Gelenk `p`, je Glied eigene InstancedMeshes; `setze(…, Regung)` mit `phase`, `gang`, `hieb`, `flug`). Gangphase der Wesen wächst mit dem
  Weg (`gangVon`, `SCHRITT`). **Neue Wesen brauchen einen Bauplan.** Menschen meiden Wasser/Lava: `wege.ts` (`trocken`, `trockenerWeg`:
  gerade Linie, sonst A* im Ausschnitt, geglättet), Arbeiter in `spiel.ts` (`wege`, nicht gespeichert), Bürger in `objekte.ts`.
  Kacheln in Stufen (seit 0.8.4 drei): 3 = alles bis `nahRadius()` (≤ 140 m), 2 = Pflanzen in ganzen Voxeln bis `mittelRadius()` (+60 m, Maske 210),
  1 = Boden + Kristalle/Risse (Maske 128, grober Wald sichtbar); nur Stufe 3 wirft Schatten.
  Messschalter (`messAus`), Leuchtbeeren auf der Krone.
- [x] 0.8 Lebendige Welt (umgesetzt): Bauzeit für alle neuen Gebäude (`Spiel.bauDauer`, `imBau`, `umbau.kurz`, läuft auch nachts;
  Darstellung Schicht für Schicht über `gebModell(…, schicht)` + Gerüst), Einsturz der Burg (`einsturz()`, Kamera kreist),
  Erfinderskizzen (`apps/web/src/skizze.ts` aus `gebGrid`/`wesenGrid`, Muster `#sk-…` in index.html, Karte `zeigeSkizze()`),
  Erfindungsbaum/Rezeptbuch/Bausteine neu (Pergamentkarten `.sk-papier`; **Karten mit Skizzen immer auf Pergament, einheitlich**),
  Jahreszeiten (`JAHR_U`, `jahreszeit()` in beiden Shader-Fassungen: Grün umfärben, Schnee auf Oberseiten), Tiere (`Tierwelt` in objekte.ts,
  nur Darstellung), Klänge/Musik (`klang.ts`: Aufnahmen `apps/web/public/klang/` aus `tools/klaenge_holen.py`, Komponist mit `PROFILE` je Volk,
  Rückfall auf erzeugte Klänge), Gamepad (`padSchritt()`, Fadenkreuz, Fokus `.pad-fokus`), Querformat (`lagePruefen()`), Web-App
  (`manifest.webmanifest`, `sw.js`), Android/iOS mit Capacitor 8 (`capacitor.config.json`, `tools/handy_vorbereiten.sh`, Jobs in apps.yml;
  `android/`, `ios/` werden erzeugt, nicht eingecheckt), Befehle (`Befehl`, `spiel.befehl()`, `protokoll`, `pruefsumme()`; Oberfläche ruft
  Aktionen nur über Befehle auf) und gleiche Rechnung (`rechnen.ts`: `msin`, `mcos`, `matan2`, `mhypot`, `mpow` statt Math.*
  in packages/core – **in der Simulation nie Math.sin/cos/atan2/hypot/pow/exp/log verwenden**).
  Xbox: Browserfassung im Edge der Xbox; Store-Paket aus der Web-App mit PWABuilder, braucht ein Partner-Center-Konto (Nutzer).
  iOS für Geräte und Google Play brauchen die Konten des Nutzers (Apple Developer, Play Console).
- [x] (Plan 0.8, Grundlage der Umsetzung) Apps und Klang (festgelegt): **nur Querformat** (Apps gesperrt, Browser: Hinweis „Bitte quer halten“ + Pause),
  **neue Klänge** (Aufnahmen aus freien Bibliotheken, mehrere Fassungen je Geräusch, gemeinsamer Hall, ferne Arbeiter leiser/seltener),
  **Musik je Volk**, laufend neu zusammengesetzt aus Motiven (Glutborn: Trommeln, Blech, Amboss · Hainmar: Flöten, Harfe, Holz ·
  Sturmweber: Streicher, Glocken, Hackbrett), Schichten Tag/Abend/Nacht/Kampf, Themen für Rissfürst und Sieg,
  **Gamepad-Steuerung**, **Jahreszeiten über die 40 Nächte** (Frühling bis Winter), **Tiere am Tag** (nur wenn es kaum Bildrate kostet),
  **Apps für Android und iPhone/iPad** (Capacitor) und **Xbox** (WebView2/Microsoft Store). Steam vorerst nicht.
  **Oberfläche:** Tempo-Knöpfe ganz oben rechts, Übersichtskarte ein- und ausblendbar (Taste M); Erfindungsbaum ansprechender,
  Rezeptbuch reichhaltiger, Bausteine-Seite neu geordnet (beide Hälften genutzt); Hinweise nie hinter der Bauleiste.
  **Bauen braucht Zeit:** neue Gebäude entstehen sichtbar Schicht für Schicht (Gerüst, Baumeister) mit Fortschrittsbalken; kurz
  (je nach Größe einige Sekunden), nicht sofort, aber auch nicht ewig.
  **Fall der Feste:** kurze Einsturz-Animation der Burg (sinkt, bricht in Brocken, Staub), dann der Endbildschirm.
  **Erfinderskizzen** (Stil „Leonardo mit Voxeln“) für besondere Erfindungen: erst Mockup, dann Umsetzung nach Freigabe.
  **Mauerverlauf sichtbar:** beim Ziehen einer Mauer erscheint die Linie auf dem Boden, damit man den Verlauf vor dem Bauen sieht.
  **Befehlsschicht** als Grundlage für späteren Mehrspieler: jede Spieleraktion als Befehl, überall gleiche Rechnung (eigene sin/cos …),
  Prüfsumme des Spielstands; ermöglicht auch Wiederholungen und Tests. Mehrspieler (festgelegt, ab 0.9): **klassischer Koop** für 2–4 Spieler, eine Welt, eine Burg, je Spieler eine Himmelsrichtung/ein Riss,
  eigene Rohstoffe und Arbeiter, Erfindungen gemeinsam, fällt die Burg, verlieren alle.
  Regeln (festgelegt): alle Risse ab Nacht 1 aktiv, Wellen je Riss etwas schwächer als allein; jeder darf pausieren, schneller nur
  mit Zustimmung aller; der Nachtbericht hält für alle an, bis alle bestätigt haben; wer ausfällt, dessen Seite läuft weiter (Türme
  kämpfen selbst), Rückkehr möglich; Gastgeber speichert, fortsetzen mit allen, die da sind; Beitreten auch in laufender Partie, nur am Tag.
  Bewusst noch nicht: Wetter, Bestiarium, Erfolge, Weltcode des Tages, Barrierefreiheit.
- [x] 0.9 Mehrspieler (klassischer Koop): `Spiel.spieler` (`Mitspieler` mit `Seite` sued/ost/west/nord = Reihenfolge von `RISSE`),
  eigene Kassen für `EIGENE_RES` (`kasse(id)` als Proxy über Spielerkasse + gemeinsamen Vorrat; `befehl()` tauscht `res` gegen die Kasse von
  `b.spieler`, Gebäude bekommen `spieler`, Erträge über `kasseVon(g)`), Prüfungen der Oberfläche über `ansicht`/`anzeigeRes()`,
  Befehl `beitritt` (Nachzügler: 150 Holz, 80 Stein, Wachturm zur eigenen Seite), `offeneRisse()` öffnet Spielerrisse ab Nacht 1,
  Wellenfaktor `1 + 0,5·(n−1)`. Netz: `apps/web/src/mehrspieler.ts` (`Koop`): trystero 0.26 (`trystero/nostr`, öffentliche Relais, WebRTC),
  Test im selben Browser mit `?netz=lokal` (BroadcastChannel) und `?spieler=<id>`. Gastgeber = Uhr: schickt `lauf` (bis Takt, Befehle,
  Tempo, Prüfsummen je 100 Takte), Gäste rechnen nach (`nachrechnen`). Beitritt/Abweichung nur am Tag: Gastgeber speichert, alle starten neu
  aus demselben Stand (`basis`, Epoche `ep`). Tempo = 0, wenn einer pausiert oder den Bericht liest, sonst Minimum der Wünsche.
  Oberfläche ruft Aktionen über `befehl()` in main.ts auf. Gäste speichern nicht. Test: `packages/core/test/koop.test.ts`.
- [x] 0.9.1 Kompakte Oberfläche: `body.kompakt` (Regeln am Ende des Stils in index.html), gesetzt über `kompaktSetzen()` aus
  `einst.oberflaeche` (seit 0.10.1 ist die schlanke Oberfläche Standard: auto = kompakt, über 520 px Höhe zusätzlich `body.gross` mit einer Leistenhöhe `--lh` für alle Tafeln und gleicher Fensterbreite `--fb`; kompakt = immer klein; normal = alte große Tafeln); Tipp auf `.oben-links` schaltet `.offen`, `.warnpunkt` bei Mangel.
- [x] 0.9.7 Logo „Feste im Abendrot“: Quelle `resources/logo.svg` bzw. `resources/icon.png` (1024²), erzeugt mit `tools/logo/logos.py`
  (Voxel → SVG, `voxel.py`), Web-Symbole in `apps/web/public/symbole/`, Desktop über `tauri icon resources/icon.png -o src-tauri/icons`,
  Android/iOS über `@capacitor/assets` in `tools/handy_vorbereiten.sh` (icon-foreground/-background). Service-Worker-Speicher `runeboom-v2`.
- [x] 0.9.8 Bauen mit dem Finger: `mitteModus()` (Werkzeug bau/ebnen, letzter Zeiger war Touch, kein Gamepad), Vorschau an der Bildmitte
  (`mitteSchritt()` je Bild, `mitteZiel()`), Knöpfe `#platz-ok`/`#platz-ab`, Linienbau für `LINIE` (Mauer, Dornenfeld, Ölgraben) und Ebnen
  über `mitteStart`; Tipp auf die Karte holt die Stelle in die Mitte, Wischen verschiebt die Karte.
- [x] 0.9.10 Prolog: Texte in `apps/web/src/prolog.ts` (`PROLOG[sprache].lang/kurz`, Absätze aus Zeilen), Aufnahmen und Zeitmarken je Zeile
  in `apps/web/public/prolog/<sprache>-<art>.mp3/.json`, erzeugt mit `tools/prolog_sprechen.ts` (ElevenLabs, Stimme Brian `nPczCjzI2devNBz1zQrb`,
  `eleven_multilingual_v2`, Schlüssel über den Netz-Proxy der Umgebung; Antworten zwischengespeichert). In main.ts `prologStarten()`/`prologSchritt()`
  (Zeit aus der Aufnahme, sonst geschätzt; Kamera über Stationen Riss ↔ Feste, Licht Tag → Nacht → Abendrot), Spiel ruht währenddessen.
  Lang beim ersten neuen Spiel (`einst.prologGesehen`), danach kurz; Menüknopf „Prolog“, Einstellung `einst.prolog`. Service Worker lässt die mp3 durch.
  Seit 0.9.11 läuft der Prolog auf einer Bühne: `schauFeste(code, volk)` (auch Menü-Hintergrund) ersetzt Spiel/Objekte für die Dauer, `prologAuftritt()`
  läutet die Nacht ein und lässt Wesen über `Spiel.zeigeWesen()` je Absatz dort auftauchen, wohin die Kamera blickt; danach echte Partie zurück, Tag dämmert.
  **Neue oder geänderte Prolog-Texte: Aufnahmen neu erzeugen** (`node --experimental-strip-types tools/prolog_sprechen.ts [sprache] [lang|kurz]`).
- [x] 0.9.12 Bewohner mit Namen (`BEWOHNER` in main.ts: Lara, Marie, Tom, Ben, Luana, Leo; **keine festen Rollen**: `bewohnerVerteilen()` mischt je
  Weltcode und Tag, Mütze über `Objekte.benannt`/`kappen`, Namensschild über `bewohnerAn()`, Meldungen `ERZAEHLT`/`NACHT_ERZAEHLT`, Texte mit `tx()`
  markiert, damit `texte_sammeln.ts` sie findet), Spielstand als Datei (`standAlsDatei()`, `dateiLaden()`, Endung `.runeboom`), Todeslaute je Art
  (`tod_schwer`, `tod_flieger`, `tod_geist`, `tod_boss`), Skizzen-Ersatz `EIGEN` in `erfGebaeude()`.
- [x] 0.10 Großbauten der Völker (`grossbau: true` in GEBAEUDE, je Volk drei: Werfer/Wirkkreis/Sonderbau; Modelle `grossbau()` in modelle.ts,
  Skizze `grossbauSkizze()`): Freischaltung über Sprengpulver/Uhrwerk/Kristallspule, Stufen I–III, **keine Zweige**, je Art höchstens zweimal
  (`grossbauZahl()` je Spieler, zweiter ab `GROSSBAU_ZWEITER` = Burgstufe 4, `kostenFuer()` ×1,5), nicht in der Turmgrenze, aber Runenkraft.
  Kampf-Erweiterungen: `nurLuft`, `staerkste`, `bremst`, `stoss`, `feld` (glut/wurzel/sturm über `wirkkreis()`), `betaeubt`; Wesen `starr`/`nass`.
  Fähigkeiten `GROSSBAU_FAEHIGKEIT` ab Stufe III, **zweimal je Nacht und Bau** (Befehl `faehigkeit` mit Name `gb:<id>`, `grossFaehigkeiten()`,
  `grossFaehigkeit()`), Knöpfe an der Uhr. Test `packages/core/test/grossbau.test.ts`.
- [ ] später: Steam · Weltreise · 1.0 Veröffentlichung
- Titelbilder: `docs/bilder/runeboom-titel-quer.jpg` (README, GitHub) und `runeboom-titel-hoch.jpg` (später Apps/Stores)
