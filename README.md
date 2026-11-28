# runeBOOM · Die Feste der Erfinder

> **▶ Jetzt online spielen · Play online now: <https://hoai-droid.github.io/runeboom-foto/>**  
> Projektseite · Project page: <https://hoai-droid.github.io/runeboom-foto/docs/>

**⬇ Apps herunterladen · Download the apps:**
[Windows](https://github.com/HOAI-droid/runeboom-foto/releases/latest/download/runeBOOM-windows-setup.exe) ·
[macOS](https://github.com/HOAI-droid/runeboom-foto/releases/latest/download/runeBOOM-mac.dmg) ·
[Linux (AppImage)](https://github.com/HOAI-droid/runeboom-foto/releases/latest/download/runeBOOM-linux.AppImage) ·
[Linux (.deb)](https://github.com/HOAI-droid/runeboom-foto/releases/latest/download/runeBOOM-linux.deb) ·
[Android (APK)](https://github.com/HOAI-droid/runeboom-foto/releases/latest/download/runeBOOM-android.apk) ·
[alle Dateien · all files](https://github.com/HOAI-droid/runeboom-foto/releases/latest)

> **macOS:** Meldet macOS „runeBOOM ist beschädigt“, die App in „Programme“ ziehen und im Terminal eingeben ·
> *If macOS says “runeBOOM is damaged”, move it to Applications and run in Terminal:*
>
> ```bash
> xattr -cr /Applications/runeBOOM.app
> ```

<p align="center"><img src="docs/bilder/runeboom-titel-quer.jpg" width="900" alt="runeBOOM – Die Feste der Erfinder: die Feste am goldenen Tag und in der Nacht, während Leuchttürme, Türme und Kristall-Laser die Welle abwehren"></p>

<p align="center">
  <a href="https://hoai-droid.github.io/runeboom-foto/"><b>▶ Im Browser spielen · Play in your browser</b></a><br>
  <a href="https://hoai-droid.github.io/runeboom-foto/docs/">Projektseite · Project page</a> ·
  <a href="docs/konzeptbuch.html">Konzeptbuch</a> ·
  <a href="#english">English</a>
</p>

**Ein episches Fantasy-Tower-Defense im Foto-Look** (Voxel-Spielwelt mit glatter, fotorealistischer Landschaft, Gebäuden, Menschen und Tieren). Am Tag baust du deine Feste, versorgst ihre Bewohner und
erfindest dich vom Holzturm bis zum Kristall-Laser. In der Nacht brechen die Wesen der Wildnis aus den Rissen
hervor, am Boden und aus der Luft. 40 Nächte, vier Akte, drei Völker. Am Ende versiegelst du die Risse oder
fällst.

| | |
|---|---|
| 🏰 **Bauen und versorgen** | Wohnhäuser, Höfe, Fischer, Sägewerk, Schmelze, Schleiferei. Eine Burg in sechs Stufen. |
| ⚗️ **Erfinden** | Über 40 Erfindungen in sechs Wissenszweigen und fünf Zeitaltern, geheime Rezepte, Verschmelzungen. |
| 🌙 **Bestehen** | Licht entscheidet: Leuchtfeuer zeigen verborgene Wesen, Türme treffen im Licht besser. |
| 🜂 **Drei Völker** | Glutborn (Basalt und Glut), Hainmar (lebendes Holz), Sturmweber (Marmor und Wind). |
| 🗺️ **Weltcode** | Jede Welt mit 1024 × 1024 Blöcken entsteht aus einem Code und lässt sich offline teilen. |

runeBOOM ist das Schwesterspiel von [overBOOM](https://github.com/HOAI-droid/overBOOM). Es soll im
Browser, unter Windows, Mac und Linux (auch auf Steam), auf Android, iPhone und Xbox laufen, alles aus
einem gemeinsamen Code.

> **Stand: Version 0.9** – jetzt auch gemeinsam mit 2–4 Spielern (Koop). Zeichnet über WebGPU, wo es geht, sonst über WebGL. In vier Sprachen (Deutsch, Englisch, Französisch, Spanisch), im Browser und als App für Mac, Windows und Linux. Spielbar im Browser mit drei Völkern, fünf Zeitaltern, vier Akten und Sieg,
> Omen, Wundern, Leitsätzen, Verarbeitung, Fallen, Bevölkerung, Ausbaustufen und Spielständen.

<a id="english"></a>
<details>
<summary><b>English</b></summary>

**runeBOOM · Fortress of the Inventors** is an epic fantasy tower defense in voxels. By day you build your
fortress, feed its people and invent your way from wooden towers to crystal lasers. By night the creatures of the
wild burst out of the rifts, on the ground and in the air. 40 nights, four acts, three peoples – and in the end you
seal the rifts or fall.

- **Build and supply:** houses, farms, fishers, sawmill, smelter, lens grinder; a keep that grows in six stages.
- **Invent:** more than 40 inventions in six fields of knowledge across five ages, secret recipes, tower fusion.
- **Endure the night:** light matters – beacons reveal hidden creatures, towers hit better in the light.
- **Three peoples:** Glutborn (basalt and embers), Hainmar (living wood), Sturmweber (marble and wind).
- **World codes:** every 1024 × 1024 world grows from a code and can be shared offline.
- **Play together:** classic co-op for 2–4 players, one castle, each player holds one direction (main menu → “Play together”).

Play it in your browser: <https://hoai-droid.github.io/runeboom-foto/> · Project page: <https://hoai-droid.github.io/runeboom-foto/docs/>.
The game speaks German, English, French and Spanish. Apps for Windows, macOS and Linux: see the download links at the top.
</details>

## Spielen

- **Im Browser:** nach dem Einrichten von GitHub Pages unter <https://hoai-droid.github.io/runeboom-foto/>
  (Repository → Settings → Pages → Source: „GitHub Actions“; jeder Push auf `main` veröffentlicht neu).
- **Selbst bauen:** `npm install`, dann `npm run dev` und die angezeigte Adresse öffnen.

### Steuerung

| Eingabe | Wirkung |
|---|---|
| Ziehen (linke oder mittlere Maustaste) · Mausrad | Karte verschieben · zoomen (rechte Maustaste oder zwei Finger: drehen) |
| W A S D · Q E | verschieben · drehen |
| Z · R · V · B | Bauleiste: Dorf, Rohstoffe, Abwehr, Wunder (1 – 8 · H · F wählen Gebäude direkt) |
| Klick · Umschalt + Klick | Gebäude setzen · setzen und Auswahl behalten; Mauern, Tore und Fallen durch Ziehen |
| Klick auf Gebäude | Ausbauen (Stufe I–III), Reparieren, Umrüsten (zwei Zweige), Verschmelzen mit dem Nachbarturm |
| Klick auf Trümmer | Wiederaufbauen (halbe Kosten) oder Räumen |
| 9 | Gelände ebnen (Fläche aufziehen) |
| X | Späher in den Nebel schicken (15 Holz) |
| T | Erfindungsbaum |
| N · Leertaste | Nacht einläuten · Pause |
| Esc · Rechtsklick | abbrechen |

Gespeichert wird automatisch zu Beginn jedes Tages im Browser. Über ☰ lässt sich zusätzlich in drei Plätze speichern, geladen wird im Hauptmenü unter „Spielstände“.

### Neu in 0.10: Großbauten der Völker

Jedes Volk hat drei eigene Angriffsbauten neben den Türmen: einen Werfer, einen Wirkkreis und einen Sonderbau (Glutborn: Lavaschleuder,
Schlackengrund, Feuerschlund · Hainmar: Samenschleuder, Wurzelkreis, Sonnenblüte · Sturmweber: Böenkanone, Sturmauge, Donnerglocke).
Stufen I–III, ab Stufe III eine Fähigkeit, die man nachts zweimal auslösen kann. Höchstens zwei je Art, der zweite ab Burgstufe 4.

### Neu in 0.9: Gemeinsam spielen

Klassischer Koop für 2–4 Spieler: eine Welt, eine Burg, je Spieler eine Himmelsrichtung mit eigenem Riss, eigenen Rohstoffen und Arbeitern;
Erfindungen, Kristall, Nahrung und Bausteine gehören allen. Hauptmenü → „Gemeinsam spielen“: einer eröffnet einen Raum, die anderen treten
mit dem Raumcode bei (auch in einer laufenden Partie, aber nur am Tag). Pause darf jeder, schneller nur mit allen. Verbindung direkt von Gerät
zu Gerät (WebRTC über [trystero](https://github.com/dmotz/trystero), Treffpunkt über öffentliche Nostr-Relais), kein eigener Server.
Technik: Der Gastgeber gibt den Takt vor und verteilt alle Befehle, jedes Gerät rechnet dieselbe Partie (`apps/web/src/mehrspieler.ts`).

### Neu in 0.8

- **Bauen braucht Zeit:** neue Gebäude wachsen Schicht für Schicht mit Gerüst, Baumeistern und Fortschrittsbalken.
- **Fall der Feste:** die Burg bebt, neigt sich und versinkt in Staub und Trümmern.
- **Erfinderskizzen** im Stil „Leonardo mit Voxeln“ (`apps/web/src/skizze.ts`): große Skizze bei Schlüssel- und geheimen Erfindungen,
  Skizzen im Erfindungsbaum, im Rezeptbuch und bei den Wesen. Erfindungsbaum, Rezeptbuch und Bausteine neu gestaltet.
- **Jahreszeiten** über die vier Akte (Frühling, Sommer, Herbst, Winter mit Schnee), **Tiere** am Tag (Rehe, Vögel, Fische).
- **Klänge und Musik:** Aufnahmen statt erzeugter Töne, gemeinsamer Hall; Musik je Volk aus echten Instrumenten, immer neu zusammengesetzt.
- **Gamepad**, **Querformat** auf Handy und Tablet, **Mauerverlauf** auf dem Boden, Tempo oben, Karte ein- und ausblendbar (M).
- **Apps:** Android (APK), iPhone/iPad (Capacitor), installierbare Web-App mit Offline-Speicher (auch Grundlage für die Xbox).
- **Befehlsschicht** mit Protokoll und Prüfsumme, überall gleiche Rechnung (`rechnen.ts`): Grundlage für den späteren Mehrspieler.

### Klänge und Musik · Quellen

- Geräusche: Kenney, „50 RPG sound effects“, CC0 – <https://opengameart.org/content/50-rpg-sound-effects>
- Instrumente: FluidR3 GM SoundFont von Frank Wen, vorgerendert von gleitz/midi-js-soundfonts, CC BY 3.0 – <https://github.com/gleitz/midi-js-soundfonts>
- Stimme des Prologs: „Brian“ von ElevenLabs (erzeugt mit `tools/prolog_sprechen.ts`)

### Handy, Tablet und Xbox

- **Android:** `runeBOOM-android.apk` aus dem Release laden und installieren (Installation aus unbekannten Quellen erlauben).
  Für Google Play braucht es ein Entwicklerkonto (einmalig 25 US-$) und einen eigenen Signaturschlüssel.
- **iPhone/iPad:** Das Projekt wird mit Capacitor erzeugt (`tools/handy_vorbereiten.sh ios`). Ohne Apple-Entwicklerkonto
  (99 US-$ im Jahr) entsteht nur eine Fassung für den Simulator; mit Konto lässt sich die App signieren und über TestFlight verteilen.
- **Xbox:** Die Browserfassung läuft im Edge-Browser der Xbox (mit Gamepad). Für den Microsoft Store wird die installierbare
  Web-App mit PWABuilder zu einem Paket gemacht und über das Partner Center eingereicht.

### Neu in 0.7.1

- **Bewegte Figuren:** Glieder (Beine, Arme, Werkzeug, Flügel, Schwanz) als eigene Instanzen mit Gelenk (`Bauplan`/`Regung` in `objekte.ts`).
- **Wege um Wasser und Lava** für Arbeiter und Bürger (`packages/core/src/wege.ts`).
- **Detailstufen der Kacheln** (nah alles, fern nur Boden), Leuchtbeeren auf der Krone, Messschalter.

### Neu in 0.7

- **WebGPU** mit WebGL als Rückfall (Einstellungen → Darstellung), gemeinsame Shader in Three.js-Knoten (`packages/render/src/knoten.ts`).
- **Flüssiger:** weniger Zeichenaufrufe (Kacheln in einem Netz, ferner Wald in Bereichen, ohne Schatten), leichterer Bodennebel,
  Nachbearbeitung in einem Durchgang weniger, Schatten und Lichtkarte nur bei Bedarf neu, **automatische Auflösung**.
- **Messwerte** in der Bildrate-Anzeige (Spiel, Grafik, Zeichenaufrufe, Dreiecke, Auflösung, WebGPU/WebGL).
- **Schmalere Bauleiste** mit Späher, Ebnen und Erfindungen in einer eigenen Zeile.

### Neu in 0.6

- **Sprachen:** Deutsch, Englisch, Französisch und Spanisch, Standard ist die Systemsprache (Einstellungen → Sprache). Auch der Untertitel.
- **Apps** für macOS, Windows und Linux (Tauri), gebaut von der GitHub-Action `Desktop-Apps` bei jedem Push auf `main`.
- **Laden wie aus einem Guss:** Die Welt wird erst vollständig im Hintergrund gebaut und dann von der Mitte her eingeblendet.
- **Tag 2:20 statt 1:20**, der **Nachtbericht hält das Spiel an**, bis er bestätigt ist.
- **Neue Einführung** (8 Schritte), **Hilfe mit F1**, **Touch-Bedienung** (langer Druck öffnet Gebäude), **Bildrate** in den Einstellungen,
  **neue Klänge**, **größerer Erfindungsbaum**, Gebäudefenster unter Karte und Tempo.

### Neu in 0.5

- **Drei Völker:** Glutborn, Hainmar und Sturmweber, jedes mit eigenen Baustoffen, Stärken und einem eigenen Turm.
- **Fünftes Zeitalter Äther & Sterne:** Ätherbogen, Sternkanone, Lichtsäule, Plasmawerfer, Sonnenstrahl, Sturmturm (nur von Türmen auf Stufe III).
- **Vier Akte über 40 Nächte** mit Akt-Tafeln. In Akt IV versiegeln Siegelsteine die Risse. Sieg mit Abspann und Statistik.
- **Omen:** Blutmond, Nebelnacht, Sturm, Sternenregen, Stille Nacht. **Wunder:** je Zeitalter eines aus zweien.
  **Leitsätze:** bei jedem neuen Zeitalter eine Richtung aus zweien.
- **Außenposten** (ab Akt II) und **Verarbeitung:** Erzmine, Schmelze, Sägewerk, Schleiferei mit Roherz, Stahl, Balken und Linsen.
- **Fallen und Tore:** Dornenfeld, Ölgraben, Sprengfalle.
- **Bauleiste in Gruppen** (Dorf, Rohstoffe, Abwehr, Wunder), die sich aufklappen. Nach dem Setzen ist die Auswahl wieder frei
  (Umschalttaste hält sie). Gebäudefenster und Erfindungsbaum kommen ohne Scrollen aus.
- **Projektseite** auf Deutsch und Englisch unter <https://hoai-droid.github.io/runeboom-foto/docs/>.

### Neu in 0.4

- **Neues Hauptmenü** über einer lebenden Feste, die zwischen Tag und Nacht wechselt. Mit Spielständen (automatisch und drei Plätze),
  Einstellungen schon vor dem Start und der Wahl der Schwierigkeit (Leicht, Normal, Schwer).
- **Bevölkerung:** Wohnhäuser geben Wohnraum, Bauernhöfe und Fischerhütten bringen Nahrung. Einwohner essen jeden Tag; mit Vorrat und
  Platz zieht die Feste neue Leute an, bei Hunger oder ohne Dach ziehen sie fort. Arbeitsgebäude brauchen Arbeiter aus der Bevölkerung,
  wer keine Arbeit hat, läuft in der Feste herum.
- **Ausbaustufen I–III** für Türme, Lichter, Wirtschaft und Wohnhäuser (Steinmetzkunst, Meisterbau): mehr Schaden, Haltbarkeit, Ertrag,
  Arbeiter und Wohnraum, sichtbar an Pfeilern, Bannern, Runen, Silo und Windmühle. Goldene Pfeile zeigen, was sich gerade verbessern lässt.
- **Die Burg in sechs Stufen:** Wehrhof, Steinfeste, Turmburg, Wehrburg, Dampfzitadelle, Kristallzitadelle, jede mit eigener Gestalt und
  Fähigkeit (neu: Sturmglocke und Dampfstoß). Die Stufe bestimmt, wie viele Türme erlaubt sind.
- **Runenkraft:** Jeder Turm verbraucht nachts Kristall. Fehlt er, feuern die äußeren Türme nur halb so schnell.
- **Erfindungsbaum** mit 37 Erfindungen in sechs Wissenszweigen (Kriegskunst, Baukunst, Wirtschaft, Lichtkunde, Runenkunde, Alchemie)
  über vier Zeitalter. Schlüsselerfindungen brauchen Vorwissen aus dem eigenen Zeitalter.
- **Die Wildnis antwortet:** Bei Nacht 12 und 20 öffnen sich neue Risse (mit Warnung am Tag davor), die Welle sucht die schwächste Seite.
  Neue Wesen: Aschegeist (legt Feuer bei der Wirtschaft), Steinwerfer (Fernangriff auf Türme), Moorschamane (heilt), Borkenwächter
  (Schild gegen Pfeile). Jede fünfte Nacht kommt ein Rissfürst. Brände springen auf Nachbarn über, Mauern verlieren sichtbar Blöcke.
- **Bericht nach jeder Nacht** mit Beute, Schäden und den besten Türmen.

### Neu in 0.3

- **Vier Zeitalter durch Erfindungen:** Sprengpulver öffnet Glut & Alchemie, Uhrwerk öffnet Uhrwerk & Dampf,
  die Kristallspule öffnet Blitz & Kristall. Die Werkstatt zeigt Schlüsselerfindungen, zwei geheime Rezepte
  (erst sichtbar, wenn die Bausteine beisammen sind) und das **Rezeptbuch** der Verschmelzungen.
- **Umrüsten am Tag:** Wachturm → Schützenturm → Bolzen-Repetierer → Kristall-Laser, Feuertopf-Schleuder →
  Kanonenturm → Blitzspule, Fackelmast → Leuchtfeuer → Spiegel-Scheinwerfer → Kristall-Leuchtfeuer. Je Zeitalter
  zwei Zweige (z. B. Weitschuss oder Salve). Altes steht neben Neuem.
- **Verschmelzen:** benachbarte Türme werden zu Brandturm, Leuchtpfeil, Doppelturm oder Glutmörser.
- **Hauptgebäude in vier Stufen** mit je einer Nacht-Fähigkeit: Feuerregen, Notreparatur, Kristallschild.
- **Wesen beschädigen Türme im Vorbeigehen**, Hauptziel bleibt die Feste. Zerstörte Türme werden zu Trümmern,
  die sich wiederaufbauen lassen. Späte Steintrolle tragen Kristallpanzer; Drachlinge speien nur beim Angriff Feuer.
- **Kein Hängenbleiben mehr:** Wesen waten durch Wasser, entstehen nur an erreichbaren Stellen, festhängende
  Wesen werden versetzt, und spätestens nach vier Minuten endet jede Nacht. Ein Fehler im Spieltakt wird
  abgefangen, das Spiel läuft weiter.

### Neu in 0.2.1

- Holzfäller, Steinbruch und Kristallmine arbeiten im Umkreis von 32 Blöcken (vorher 12–14). Ist dort nichts mehr frei, gehen die Arbeiter noch weiter. Ein Baum reicht für drei Gänge, ein Felsen für vier. Die Wege werden mit der Zeit länger, aber der Ertrag bleibt.
- Neues Werkzeug **Ebnen** (Taste 9): Fläche bis 16 × 16 aufziehen, sie bekommt die Höhe des ersten Blocks. Kostet 2 Stein je Block und Höhenstufe, Bäume und Felsen darauf verschwinden. So lassen sich Türme dort bauen, wo sie gebraucht werden.

### Neu in 0.2

- Die ganze Welt ist sofort da: Bäume und Felsen erst grob, im Blickfeld werden sie fein nachgeladen.
- Arbeiter laufen sichtbar los, fällen Bäume, brechen Felsen und schlagen Kristall ab und tragen alles heim. Gefällte Bäume werden zu Stümpfen und wachsen nach drei Tagen als Setzling, nach sechs Tagen als Baum nach.
- Bogenschützen auf den Wachtürmen, gut sichtbare Pfeile mit Leuchtspur, Feuertöpfe mit Rauch und Brandflecken.
- Lebensbalken über Wesen und Gebäuden; Gebäude rauchen, wenn sie stark beschädigt sind.
- Reparieren am Tag gegen Rohstoffe, mit Baumeistern und Fortschrittsbalken; „Alles reparieren“ in der Anzeige.
- Leuchtender Weg der Welle am Boden, besonders am Abend.
- Nebelrochen: fliegt über die Mauern und setzt Moorwichte ab.
- Klänge und Musik (Tag ruhig, Nacht episch), Einführung in den ersten Tag, Einstellungen mit Lautstärke und Grafikstufe.
- Mehr Rohstoffe zu Beginn, Holzfäller und Steinbruch stehen schon; Verschieben auch mit der mittleren Maustaste.

### Was der Prototyp schon kann

- Welt mit 1024 × 1024 Blöcken aus dem Weltcode, Kacheln laden im Hintergrund nach, fern eine grobe Übersicht.
- Bodennebel über dem Unerkundeten; Späher und neue Gebäude decken auf.
- Tag (Arbeiter sammeln Holz, Stein, Kristall) und Nacht (Wellen aus dem Riss, ab Nacht 5 auch aus einem zweiten).
- Wachturm, Feuertopf-Schleuder, Fackelmast, Leuchtfeuer, Mauern, Holzfäller, Steinbruch, Kristallmine.
- Licht in der Nacht über eine Lichtkarte: Türme treffen im Licht weiter und besser, Schattenwölfe sind nur im Licht zu sehen.
- Moorwichte, Schattenwölfe, Steintrolle und fliegende Drachlinge; Wege um Mauern herum, sonst brechen sie durch.
- Vier Erfindungen: Sprengpulver, Leuchtfeuer, Runenpfeile, Stahlguss.

## Aufbau des Codes

| Ordner | Inhalt |
|---|---|
| `packages/core` | Simulation ohne Grafik: Welt aus dem Seed, Spielwerte, Wegfeld, Spielablauf, Speichern. Tests: `npm test` |
| `packages/render` | Three.js: Voxel-Modelle, Kacheln im Hintergrund-Rechner, Nebel, Lichtkarte, Tag und Nacht, Nachbearbeitung |
| `apps/web` | Browser-Fassung: Oberfläche, Eingabe, Hauptschleife |
| `docs` | Konzeptbuch |

---

## Worum es geht

Auf einer großen, schwebenden Welt baust du eine Feste: Mauern, Türme, Häuser, Felder, Werkstätten.
Die Welt ist voller Rohstoffe, doch die guten liegen weit draußen. Wer sich ausdehnt, wird reicher,
muss in der Nacht aber mehr Fläche halten.

Das Spiel soll in wenigen Minuten verständlich sein und trotzdem lange tragen. Die erste Partie
beginnt mit einem Turm und einem Rohstoff, alles Weitere kommt Schritt für Schritt dazu. Es gibt
keinen Helden, der herumläuft: Du planst, baust, erfindest und greifst mit Fähigkeiten der Feste ein.

### Die vier Grundsätze

- **Schnell drin, lange dabei:** keine Lehrstunde vorneweg, die Tiefe wächst mit.
- **Erfinden statt Freischalten:** Fortschritt entsteht aus Erfindungen. Die Feste wächst sichtbar vom Holz zum Kristall.
- **Ausdehnen oder sicher bleiben:** Reichtum draußen gegen Sicherheit hinter den Mauern.
- **Voxel, die krachen:** Mauern verlieren Blöcke, Wesen zerfallen in Voxel, Explosionen lösen Ketten aus.

## Ein Tag in runeBOOM

| Phase | Was passiert |
|---|---|
| **Tag – ruhig** | Niemand greift an. Arbeiter holen Holz, Stein, Erz und Kristall. Du baust, forschst und schickst Späher in die Welt. Zum Abend zeigt die Vorschau, was in der Nacht kommt. |
| **Nacht – Welle** | Aus den Rissen kommen die Wesen. Türme schießen, du hilfst mit Fähigkeiten der Feste nach: Feuerregen, Mauer stärken, Notreparatur. |
| **Morgen – Erfinden** | Besiegte Wesen lassen Bausteine fallen. In der Erfinderwerkstatt entsteht daraus Neues, danach rüstest du um und baust aus. |

## Erfindungen statt Forschungsbaum

Bausteine findest du beim Sammeln, beim Erkunden und bei besiegten Wesen. Zwei oder drei davon ergeben
eine Erfindung. Ein Teil der Rezepte ist offen, der Rest muss entdeckt werden. Gefundene Rezepte
bleiben im Rezeptbuch: Das ist Wissen, keine Stärke.

| Bausteine | Erfindung | Schaltet frei |
|---|---|---|
| Feuerstein + Windrune | Sprengpulver | Feuertopf-Schleuder, Sprengfallen |
| Eisenerz + Glut | Stahlguss | Stahlmauern, Bolzen mit Durchschlag |
| Zahnrad + Dampfquelle | Uhrwerk | Repetierer, Arbeiter, die von selbst arbeiten |
| Drachenschuppe + Stahlguss | Schuppenpanzer | feuerfeste Mauern |
| Rochenhaut + Windrune | Fangnetz | holt Flieger auf den Boden |
| Blitzharz + Kristall | Kristallspule | Kristall-Laser, Schildkuppel |
| Schattenfell + Kristall + ? | geheim | wird beim Ausprobieren entdeckt |

Jeder Turm und jedes Gebäude wird einzeln umgerüstet. Deshalb steht in der Feste oft Altes neben Neuem.
Je Turm gibt es pro Zeitalter zwei Zweige, und benachbarte Türme lassen sich verschmelzen.

## Vier Zeitalter

Die Zeitalter folgen keinem Vorbild aus unserer Geschichte. Sie ergeben sich fließend aus dem, was
erfunden wurde.

| Zeitalter | Typisch |
|---|---|
| **Holz & Runen** | Pfeile, Runensteine, Palisaden |
| **Glut & Alchemie** | Feuertöpfe, Säure, Sprengpulver |
| **Uhrwerk & Dampf** | Zahnräder, Kanonen, Dampfhammer |
| **Blitz & Kristall** | Laser, Blitzspulen, Schildkuppeln |

## Licht in der Nacht

Nachts sieht man ohne Licht nur Umrisse und leuchtende Augen. Türme schießen trotzdem, aber mit weniger
Reichweite und treffen seltener. Leuchttürme geben in ihrem Lichtkreis einen Bonus auf Reichweite und
Treffsicherheit. Je höher ihre Stufe, desto besser erkennen sie Verborgenes.

| Leuchtturm | Zeitalter | Wirkung |
|---|---|---|
| Fackelmast | Holz & Runen | kleiner Lichtkreis, billig |
| Leuchtfeuer | Glut & Alchemie | großer Lichtkreis, braucht Brennstoff |
| Spiegel-Scheinwerfer | Uhrwerk & Dampf | drehender Lichtkegel, weite Reichweite |
| Kristall-Leuchtfeuer | Blitz & Kristall | macht Verborgenes sichtbar, etwa Schattenwölfe |

Licht lockt aber auch manche Wesen an. Wer viel Licht baut, zieht also auch Ärger an.

## Drei Völker

Jedes Volk erreicht das Kristall-Zeitalter auf eigenem Weg und spielt sich dadurch anders.

| Volk | Herkunft | Weg | Stark in | Schwach in |
|---|---|---|---|---|
| **Glutborn** | Bergvolk aus den Basaltschloten; Basalt, Kupfer, Glut | Glut → Schmelze → Plasma | Mauern, Flächenschaden | teure, langsame Türme |
| **Hainmar** | Waldvolk, baut mit lebendem Holz; Türme wachsen nach | Harz → Linsen → gebündeltes Sonnenlicht | Heilung, Wurzelfallen, Gift | Feuer |
| **Sturmweber** | Hochlandvolk; Marmor, Messing, Segel | Wind → Uhrwerk → Blitz | Reichweite, Kettenblitz, schnelle Arbeiter | dünne Mauern |

Auch die Leuchttürme unterscheiden sich: Glutschalen bei den Glutborn, Leuchtpilz-Bäume bei den Hainmar,
Blitzlaternen bei den Sturmwebern.

## Die Wesen der Wildnis

Sie kommen nur nachts, aus Rissen am Rand der Welt. Manche laufen, manche fliegen. Flieger schweben
über dem Boden und werfen Schatten. Mit der Zeit wachsen auch die Wesen: Später tragen sie Rüstung aus
Kristall.

| Wesen | Art | Verhalten | Antwort |
|---|---|---|---|
| **Moorwicht** | Boden | klein, viele, mit Speeren, kommt in Schwärmen | Flächenschaden, Pfeile |
| **Steintroll** | Boden | schwer und langsam, zerschlägt Mauern Block für Block | Fallen, Säure |
| **Schattenwolf** | Boden, verborgen | schnell, im Rudel; im Dunkeln nur als Augenpaar zu erahnen | Kristall-Leuchtfeuer, Engstellen |
| **Drachling** | Luft | fliegt über Mauern, sein Feuer setzt Holz in Brand | Bolzen, Blitz, feuerfeste Mauern |
| **Nebelrochen** | Luft | schwebt lautlos, trägt Wichte über die Mauer | Fangnetz, Kettenblitz |

Jede zehnte Nacht kommt ein **Rissfürst** mit großem Fund.

## Die Welt

- **Groß, aber nicht endlos:** Die Stammfeste spielt auf 1024 × 1024 Blöcken, eine Region der Weltreise misst 256 × 256.
  Man verschiebt die Karte wie in einem Strategiespiel.
- **Aus dem Weltcode:** Jede Welt entsteht aus einem Code wie `NEBELKRAKE-4127`. Gleicher Code ergibt gleiche
  Landschaft, gleiche Rohstoffe, gleiche Risse und gleiche Wellen. So lassen sich Welten teilen, ganz ohne Server.
- **Nebel über dem Unerkundeten:** Bodennebel zieht in Schwaden, mal dicht, mal dünner. Baumkronen und Bergkuppen
  ragen heraus, aber was am Boden geschieht, etwa anrückende Wesen, bleibt verborgen. Späher und Außenposten decken
  die Gegend auf, und was einmal erspäht ist, bleibt sichtbar.
- **Landschaft:** Wälder, Seen, Lavagruben, Basaltfelder, Hochland mit Schnee und über die Welt verteilte Kristallfelder.
- **Physik mit Tiefe:** Mauern nehmen sichtbaren Schaden, Lücken öffnen neue Wege. Gegner suchen ihren Weg selbst.
  Geschosse fliegen echte Bahnen, Feuer breitet sich auf Holz aus, Wasser löscht, Lava versperrt Wege.

## Zwei Spielmodi

- **Weltreise:** eine große Weltkarte aus vielen Regionen. Jede Region ist eine Partie von 5 bis 20 Minuten.
  Du wählst den Weg, reich, aber gefährlich, oder sicher, aber karg. Erfindungen und Rezeptbuch reisen mit.
  Die Reise endet beim Herrn der Wildnis oder mit dem Fall der Feste.
- **Stammfeste:** eine große Welt, in der du dich immer weiter entwickelst, durch alle Zeitalter. Viel Platz für
  Außenposten, Felder, Minen und zweite Mauerringe. Jede Nacht wird stärker. Jederzeit speichern und weitermachen,
  auch auf dem Handy. Rekord je Weltcode.

## Damit man noch eine Welle spielen will

- Die Vorschau am Abend zeigt, was die Welle fallen lässt. Oft fehlt genau ein Baustein für die nächste Erfindung.
- Die Nacht früher einläuten bringt einen Bonus, aber weniger Zeit zum Bauen.
- Neue Außenposten werden in der nächsten Nacht angegriffen. Hält es?
- Kettenreaktionen und Überschuss-Schaden werden belohnt, ein Erbe von overBOOM.

## Grafikstil

- **Voxel in mehreren Feinheiten:** Ein Block entspricht etwa einem Meter. Der Boden besteht aus ganzen Blöcken,
  Türme, Gebäude und Bäume aus halben Voxeln. Menschen sind rund 1,8 Blöcke groß und aus Achtel-Voxeln gebaut,
  die Wesen aus Viertel- bis Fünftel-Voxeln.
- **Tag und Nacht:** Der Tag liegt im warmen Licht der goldenen Stunde. Nachts leuchten im Mondlicht Fenster,
  Fackeln, Runen, Kristalle und Leuchttürme, und die angestrahlten Flächen werden zum Blickfang.
- **Nachbearbeitung** wie bei overBOOM: weiche Schatten, Leuchten, warme Lichter und kühle Schatten, Vignette,
  leichter Miniatur-Effekt am Bildrand. Keine Umrisslinien.
- **Bewegte Becken:** Wasser und Lava liegen leicht abgesenkt und sind animiert.
- **Kamera:** schräg von oben, frei drehbar und zoombar.

## Plattformen und Technik

Gerüst wie bei overBOOM: TypeScript und Three.js, die Simulation getrennt von der Grafik und mit Seed, damit
ein Weltcode überall dieselbe Welt ergibt. Für große Welten wird die Karte in Kacheln geteilt, die im
Hintergrund gebaut werden, nah fein und fern grob.

| Plattform | Umsetzung |
|---|---|
| Browser | GitHub Pages |
| Windows, Mac, Linux, Steam | Tauri |
| Android, iOS | Capacitor |
| Xbox | UWP-Hülle mit WebView2 |

## Stufenplan

- [x] Konzept und Stilentwürfe ([`docs/konzeptbuch.html`](docs/konzeptbuch.html))
- [x] Erster spielbarer Prototyp: Weltcode, Nebel, Tag-Nacht-Zyklus, Bauen, Türme, Licht, Wellen, erste Erfindungen
- [x] 0.2 Leben in der Feste: grob-fein-Welt, Arbeiter und Nachwachsen, sichtbarer Kampf, Lebensbalken, Reparieren, Klänge und Musik, Wegvorschau, Einführung, Nebelrochen
- [ ] Erfindungen und die vier Zeitalter
- [ ] Drei Völker, alle Wesen, Rissfürsten
- [ ] Weltreise und Stammfeste mit Speichern
- [ ] Apps für alle Plattformen

---

Alle Rechte vorbehalten.
