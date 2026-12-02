import * as THREE from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import {
  Spiel, t, setzeSprache, sprache, systemSprache, registriereSprache, SPRACHEN, type Sprache, DT, B, WR, CH, EBNEN_STEIN, BAUGRUPPEN, VOELKER, LEITSAETZE, OMEN, AKTE, ENDE_NACHT, RISSE, HAUPT_STUFEN, RES_NAMEN, STUFE_NAME, SCHWIERIGKEIT, runenkraft, WISSEN_NAME, TAG_DAUER as TAGD, FAEHIGKEIT_NAME, VERSCHMELZUNGEN, ZEITALTER_NAME, hoeheGeaendert, GEBAEUDE, BAULEISTE, ERFINDUNGEN, BAUSTEIN_NAME, GEGNER, TAG_DAUER, hoehe, neuerWeltcode,
  type GebTyp, type GegTyp, type Geb, type Ruine, type Res, type Schwierigkeit, type Wissen, type Volk, type Baustein, type ErfId, type Spielstand, type Befehl, SEITEN_NAME, GROSSBAU_FAEHIGKEIT
} from '@runeboom/core';
import { baeumeLaden, leuteLaden, tiereLaden, bodenLaden, BODEN_FOTO, imposterBauen, oktBacken, oktBild, trampelNetz, bautenListe, neuerRenderer, jahreszeitSetzen, FABRIK, Beleuchtung, WeltAnsicht, Objekte, lichtkarteSetzen, ZEIT, Grid, grossbau } from '@runeboom/render';
import { Klang } from './klang.ts';
import { Koop, neuerRaumcode } from './mehrspieler.ts';
import { PROLOG, type ProlSprache, type ProlZeiten } from './prolog.ts';
import { skizze, wesenSkizze, spiegelNotiz, grossbauSkizze } from './skizze.ts';
import { EN } from './sprachen/en.ts';
import { FR } from './sprachen/fr.ts';
import { ES } from './sprachen/es.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const SPEICHER = 'runeboom-spielstand-3', PLAETZE = 'runeboom-plaetze-1', VERSION = '0.10.1';
const RES_NAME: Record<Res, string> = RES_NAMEN;
const MEHRZAHL: Record<string, string> = { moorwicht: t('Moorwichte'), wolf: t('Schattenwölfe'), troll: t('Steintrolle'), drachling: t('Drachlinge'), rochen: t('Nebelrochen'), aschegeist: t('Aschegeister'), steinwerfer: t('Steinwerfer'), schamane: t('Moorschamanen'), schildwaechter: t('Borkenwächter'), rissfuerst: t('Rissfürsten') };
const kostenHtml = (k: Partial<Record<Res, number>>) => Object.entries(k).map(([r, n]) => `${Math.ceil(n as number)} ${t(RES_NAME[r as Res])}`).join(' · ');

// ================= Einstellungen =================
const EINST = 'runeboom-einstellungen-1';
const einst = { musik: 0.55, effekte: 0.7, grafik: 'hoch' as 'hoch' | 'mittel' | 'niedrig', einfuehrung: true, sprache: 'auto' as Sprache | 'auto', fps: false, karte: false, autoAufl: true, darstellung: 'auto' as 'auto' | 'webgpu' | 'webgl', prolog: true, prologGesehen: false, oberflaeche: 'auto' as 'auto' | 'kompakt' | 'normal' };
try { Object.assign(einst, JSON.parse(localStorage.getItem(EINST) || '{}')); } catch { /* */ }
registriereSprache('en', EN); registriereSprache('fr', FR); registriereSprache('es', ES);
setzeSprache(einst.sprache === 'auto' ? systemSprache() : einst.sprache);
document.documentElement.lang = sprache();
const einstSpeichern = () => { try { localStorage.setItem(EINST, JSON.stringify(einst)); } catch { /* */ } };
// ================= Grundgerüst: Leinwand, Szene, Kamera =================
const canvas = $<HTMLCanvasElement>('leinwand');
/** WebGPU, wenn eingestellt und vom Gerät unterstützt, sonst WebGL */
const { renderer, weg: aktiverWeg } = await neuerRenderer(canvas, einst.darstellung, () => speichern());
await Promise.all([baeumeLaden(), leuteLaden(), tiereLaden(), bodenLaden(undefined, einst.grafik === 'niedrig' ? 512 : 1024, renderer)]); // fertige Baummodelle (Holz + Laub); bei Fehlern bleiben die selbst gebauten Bäume
try { imposterBauen(); } catch (err) { console.warn('Fernbilder nicht erstellt', err); }
// Fernbilder aus vielen Blickrichtungen (mit Normalen) für den Welt-Bewuchs
try { await oktBacken(renderer as never, einst.grafik === 'niedrig' ? 56 : einst.grafik === 'mittel' ? 72 : 88); } catch (err) { console.warn('Fernbilder (Ansichten) nicht erstellt', err); }
const aktiveDarstellung = einst.darstellung;
const gpuWeg = () => aktiverWeg;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.5, 4000);
const licht = new Beleuchtung(scene, 95);
const post = FABRIK.post(renderer, scene, camera, 0.5);
const controls = new MapControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.screenSpacePanning = false;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
controls.minDistance = 22; controls.maxDistance = 900; controls.maxPolarAngle = 1.15; controls.minPolarAngle = 0.3;
function groesse(): void { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); post.groesse(w, h); }
addEventListener('resize', groesse); groesse();

const klang = new Klang(); klang.setzeLautstaerke(einst.musik, einst.effekte);
/** automatische Auflösung: sinkt die Bildrate, wird mit weniger Bildpunkten gezeichnet (bis 60 %), mit Luft wieder mehr */
/** voll: Bildrate bei voller Auflösung; begrenzt: Bildrate, an der weniger Auflösung nichts ändert (Energiesparmodus, Bildschirmtakt) */
const aufl = { faktor: 1, zeit: 0, bilder: 0, sperre: 0, voll: 0, begrenzt: 0 };
const basisPixel = () => (einst.grafik === 'hoch' ? Math.min(devicePixelRatio || 1, 1.6) : 1);
function auflSetzen(f: number): void { aufl.faktor = f; renderer.setPixelRatio(basisPixel() * f); groesse(); }
/** Detailstufe der Welt nach Bildrate: unter 28 Bildern/s Radius für feine Kacheln, Bäume und Gras schrittweise verkleinern, bei guter Bildrate wieder bis zur eingestellten Stufe erhöhen */
const dq = { zeit: 0, bilder: 0, sperre: 0 };
function detailSchritt(roh: number): void {
  if (!welt || !einst.autoAufl || roh > 0.25 || enth.aktiv || imMenue) { dq.zeit = 0; dq.bilder = 0; return; }
  dq.zeit += roh; dq.bilder++; dq.sperre -= roh; if (dq.zeit < 3) return;
  const fps = dq.bilder / dq.zeit; dq.zeit = 0; dq.bilder = 0;
  const basis = einst.grafik === 'hoch' ? 1 : einst.grafik === 'mittel' ? 0.8 : 0.6;
  if (fps < 28 && welt.detail > 0.45 && dq.sperre <= 0) { welt.detail = Math.max(0.45, welt.detail - 0.1); dq.sperre = 6; }
  else if (fps > 52 && welt.detail < basis && dq.sperre <= 0) { welt.detail = Math.min(basis, welt.detail + 0.05); dq.sperre = 12; }
}
function auflSchritt(roh: number): void {
  if (!einst.autoAufl) { if (aufl.faktor !== 1) auflSetzen(1); return; }
  if (roh > 0.25 || enth.aktiv) { aufl.zeit = 0; aufl.bilder = 0; return; } // Hintergrund oder Laden: nicht werten
  aufl.zeit += roh; aufl.bilder++; if (aufl.zeit < 1.5) return;
  const fps = aufl.bilder / aufl.zeit; aufl.sperre -= aufl.zeit; aufl.zeit = 0; aufl.bilder = 0;
  if (aufl.faktor === 1) aufl.voll = fps;
  // Bringt weniger Auflösung nichts, ist die Bildrate von außen begrenzt: dann scharf bleiben
  if (aufl.begrenzt) { if (fps < aufl.begrenzt * 0.82 && aufl.sperre <= 0) aufl.begrenzt = 0; else return; }
  if (fps < 50 && aufl.faktor <= 0.8 && aufl.voll && fps < aufl.voll * 1.12) { aufl.begrenzt = aufl.voll; auflSetzen(1); aufl.sperre = 20; return; }
  if (fps < 50 && aufl.faktor > 0.6) { auflSetzen(Math.max(0.6, aufl.faktor - 0.1)); aufl.sperre = 8; }
  else if (fps > 58 && aufl.faktor < 1 && aufl.sperre <= 0) { auflSetzen(Math.min(1, aufl.faktor + 0.05)); aufl.sperre = 4; }
}
function grafikSetzen(): void {
  const st = einst.grafik;
  renderer.setPixelRatio(basisPixel() * aufl.faktor); post.tilt = st === 'hoch';
  const schatten = st !== 'niedrig';
  if (renderer.shadowMap.enabled !== schatten) { renderer.shadowMap.enabled = schatten; scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => (x.needsUpdate = true)); }); }
  licht.sun.shadow.mapSize.set(st === 'hoch' ? 2048 : 1024, st === 'hoch' ? 2048 : 1024); if (!FABRIK.gpu) { licht.sun.shadow.map?.dispose(); (licht.sun.shadow as any).map = null; }
  try { if (obj) { obj.buergerMax = st === 'hoch' ? 150 : st === 'mittel' ? 70 : 25; obj.tierMenge = st === 'hoch' ? 1 : st === 'mittel' ? 0.6 : 0; } } catch { /* beim Start noch nicht da */ }
  groesse();
}
grafikSetzen();
/** Lautstärke eines Geräuschs nach Entfernung zum Blickpunkt */
const naehe = (x: number, z: number) => Math.max(0, 1 - Math.hypot(x - controls.target.x, z - controls.target.z) / (40 + camera.position.distanceTo(controls.target) * 0.6));

// ================= Zustand =================
let spiel: Spiel | null = null, welt: WeltAnsicht | null = null, obj: Objekte | null = null;
let tempo = 1, werkzeug: { art: 'bau'; typ: GebTyp } | { art: 'spaeher' } | { art: 'ebnen' } | { art: 'feuerregen' } | null = null, gewaehlt: Geb | null = null, ruineGew: Ruine | null = null;
let sturzKamera = 0, fehlerGemeldet = 0, kegelZeit = 0, kegelWarAn = false, berichtPause = false;
let anzeigeDunkel = 0, akku = 0, planZeit = 0, uiZeit = 0;
let panelArt: 'geb' | 'werkstatt' | 'einst' | 'ruine' | null = null;
/** Panel nur neu schreiben, wenn sich der Inhalt ändert (sonst gehen Klicks verloren) */
/** Fenster ordnen, damit sich nichts überdeckt: Meldungen direkt unter die Uhr (die je nach Knöpfen höher wird), das Gebäudefenster unter Tempo-Knöpfe und Karte, über der Bauleiste, nie über den Bildrand */
function fensterOrdnen(): void {
  // Uhr (oben Mitte) zwischen linker Tafel und Tempo-Knöpfen halten; reicht der Platz nicht, unter die linke Tafel rücken
  { const u = $('uhr'), li = document.querySelector('.oben-links')?.getBoundingClientRect(), re = document.querySelector('.oben-rechts')?.getBoundingClientRect(), w = innerWidth;
    const rand = Math.max(li ? li.right : 0, re ? w - re.left : 0) + 12, frei = w - 2 * rand;
    if (frei >= 380) { u.style.maxWidth = frei + 'px'; u.style.top = ''; }
    else { u.style.maxWidth = (w - 24) + 'px'; u.style.top = Math.round((li ? li.bottom : 0) + 8) + 'px'; } }
  const vw = innerWidth, vh = innerHeight, uhr = $('uhr').getBoundingClientRect(), rechts = document.querySelector('.oben-rechts')?.getBoundingClientRect(), leiste = $('leiste').getBoundingClientRect(), p = $('panel'), m = $('meldungen');
  m.style.top = Math.round(uhr.bottom + 8) + 'px';
  let mLinks = vw;
  if (!p.hidden) {
    const breit = Math.min(p.offsetWidth || 300, vw - 24), links = vw - 12 - breit;
    let top = Math.max(10, (rechts?.bottom ?? 0) + 10);
    if (links < uhr.right && breit + 24 < vw) top = Math.max(top, uhr.bottom + 10); // ragt unter die Uhr: darunter beginnen
    const unten = leiste.width && links < leiste.right ? leiste.top - 10 : vh - 10;
    p.style.top = Math.round(top) + 'px'; p.style.maxHeight = Math.max(140, Math.round(unten - top)) + 'px';
    mLinks = links;
  }
  // Meldungen nicht unter das Gebäudefenster schieben: schmaler werden, notfalls nach links rücken
  const halb = mLinks - 10 - vw / 2;
  if (halb >= 180) { m.style.width = `min(560px, ${Math.round(halb * 2)}px)`; m.style.left = '50%'; m.style.transform = 'translateX(-50%)'; }
  else { const w = Math.max(200, mLinks - 24); m.style.width = w + 'px'; m.style.left = '12px'; m.style.transform = 'none'; }
}
function panelSetzen(html: string): boolean { const p = $('panel'); if (p.dataset.html === html && !p.hidden) return false; p.dataset.html = html; p.innerHTML = html; p.hidden = false; requestAnimationFrame(fensterOrdnen); return true; }
let einfuehrungSchritt = -1, spaeherGeschickt = false, einfZu = false;
let tippUhr = 0;
// ================= Mehrspieler =================
let koop: Koop | null = null, koopZustand = '';
/** jede Aktion des Spielers läuft hierüber: allein direkt, im Mehrspieler über den Gastgeber */
function befehl(b: Befehl): boolean { if (!spiel) return false; return koop ? koop.befehl(b) : spiel.befehl(b); }
const KOOP_NAME = 'runeboom-koop-name';
function koopName(): string { try { return localStorage.getItem(KOOP_NAME) || ''; } catch { return ''; } }
const koopRahmen = {
  spiel: () => spiel,
  neuerStand: (st: Spielstand, erstes: boolean) => { const tp = tempo; starte(st.code, st, st.schwierigkeit, st.volk, { koop: true, kamera: !erstes }); setzeTempo(tp); },
  melde: (text: string, ton: 'gut' | 'schlecht' | 'info') => melde(text, ton),
  zustand: (text: string) => { koopZustand = text; const z = document.getElementById('k-zustand'); if (z) z.textContent = text; koopAnzeige(); }
};
async function koopOeffnen(rolle: 'gastgeber' | 'gast', raum: string, name: string): Promise<void> {
  koop?.ende(); koop = new Koop(rolle, raum, name, koopRahmen, VERSION);
  try { await koop.start(); } catch (err) { console.error(err); koopRahmen.zustand(t('Verbindung nicht möglich. Prüfe die Internetverbindung.')); koop = null; }
  koopAnzeige();
}
function koopAnzeige(): void {
  const el = document.getElementById('koop'); if (!el) return;
  if (!koop || imMenue || !spiel) { el.hidden = true; return; }
  const k = koop, wer = k.leute.length ? k.leute : spiel.spieler.map((p) => ({ ...p, da: p.id === k.ich, tempo: 1 }));
  const html = `<div class="raum">${t('Raum {a}', { a: k.raum })}</div>` + wer.map((p) => `<div class="wer${p.da ? '' : ' weg'}"><i></i>${esc(p.name)}${p.id === k.ich ? ` ${t('(du)')}` : ''}<small>${t(SEITEN_NAME[p.seite])}${p.da && p.tempo === 0 ? ' · II' : ''}</small></div>`).join('')
    + (k.tempo !== tempo ? `<div class="hinweis">${k.tempo === 0 ? t('Pause: jemand hält an oder liest den Bericht.') : t('Tempo {a}× (schneller nur, wenn alle zustimmen)', { a: k.tempo })}</div>` : '')
    + (koopZustand && k.gast && !spiel.spieler.some((p) => p.id === k.ich) ? `<div class="hinweis">${esc(koopZustand)}</div>` : '');
  if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
  el.hidden = false;
}
const esc = (x: string) => x.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function starte(code: string, stand?: Spielstand, schwierigkeit: Schwierigkeit = 'normal', volk: Volk = 'glutborn', opt: { koop?: boolean; kamera?: boolean } = {}): void {
  const kamPos = camera.position.clone(), kamZiel = controls.target.clone();
  aufraeumen(); imMenue = false; $('start').hidden = true;
  enthuellen(); klang.start();
  spiel = new Spiel(code, stand, { schwierigkeit, volk });
  if (koop) spiel.ansicht = koop.ich;
  $('sieg').hidden = true;
  BODEN_FOTO.einfach = einst.grafik === 'niedrig'; welt = new WeltAnsicht(scene, spiel.seed, spiel.erkundet); welt.nebelLagen = einst.grafik === 'hoch' ? 5 : 3; welt.detail = einst.grafik === 'hoch' ? 1 : einst.grafik === 'mittel' ? 0.8 : 0.6;
  const sp = spiel, wa = welt;
  welt.aenderungen = (cx, cz) => sp.dekoAenderungen(cx, cz, CH); trampelNacht = sp.nacht; wa.setzeTrampel(trampelNetz(sp.gebaeude, sp.nacht), bautenListe(sp.gebaeude), false); sp.strassenPruefen(); wa.setzeStrassen([...sp.strassen.values()], false); strassenStand = sp.strassenVersion;
  welt.hoehen = (cx, cz) => { const out: [number, number, number][] = []; for (let x = cx * CH - 2; x < cx * CH + CH + 2; x++) for (let z = cz * CH - 2; z < cz * CH + CH + 2; z++) { const h = hoeheGeaendert(x, z); if (h !== undefined) out.push([x, z, h]); } return out; };
  welt.onUebersicht = () => { zeichneKartenGrund(); for (const k of [...sp.gefaellt.keys(), ...sp.abgebaut.keys()]) { const x = Math.floor(k / 2048) - 600, z = (k % 2048) - 600; wa.grobDeko(x, z, !sp.dekoZustand(x, z)); } };
  einfuehrungSchritt = einst.einfuehrung && !stand ? 0 : -1; spaeherGeschickt = false;
  obj = neueObjekte(spiel);
  lichtkarteSetzen(spiel.lichtquellen());
  const ziel = new THREE.Vector3(B.x + 0.5, 7, B.z + 16);
  controls.target.copy(ziel); camera.position.copy(ziel).add(new THREE.Vector3(56, 70, 74));
  if (opt.kamera) { controls.target.copy(kamZiel); camera.position.copy(kamPos); }
  controls.update();
  anzeigeDunkel = spiel.dunkel();
  $('start').hidden = true; $('ende').hidden = true; $('hud').hidden = false;
  $('weltcode').textContent = code;
  baueLeiste(); setzeTempo(1); waehle(null); werkzeugSetzen(null);
  spiel.ereignisse.length = 0;
  if (opt.koop) { einfuehrungSchritt = -1; koopAnzeige(); return; }
  if (!stand && einst.prolog && !koop) { const art = einst.prologGesehen ? 'kurz' : 'lang'; einst.prologGesehen = true; einstSpeichern(); prologStarten(art); }
  melde(stand ? `${t('Willkommen zurück. Tag {a}.', { a: spiel.nacht })}` : t('Tag 1. Baue Türme vor dem Tor, bevor die Nacht kommt. Der Pfad zeigt, woher die Wesen kommen.'), 'info');
}
function neueObjekte(s: Spiel): Objekte {
  const o = new Objekte(scene, s); o.tierZiel = controls.target; o.tierMenge = einst.grafik === 'hoch' ? 1 : einst.grafik === 'mittel' ? 0.6 : 0;
  o.buergerMax = einst.grafik === 'hoch' ? 150 : einst.grafik === 'mittel' ? 70 : 25; if (imMenue) o.zeigePfeile = false; bewohnerTag = -1; return o;
}
function aufraeumen(): void { prologBeenden(false); berichtPause = false; $('bericht').hidden = true; $('hilfe').hidden = true; obj?.ende(); welt?.ende(); obj = null; welt = null; spiel = null; imMenue = false; imAbspann = false; }
function speichern(): void { if (prolog || koop?.gast || !spiel || imMenue || spiel.phase === 'verloren' || spiel.phase === 'nacht') return; try { localStorage.setItem(SPEICHER, JSON.stringify(spiel.speichern())); } catch { /* Speicher nicht verfügbar */ } }
interface Platz { name: string; datum: number; stand: Spielstand }
function plaetze(): (Platz | null)[] { try { const p = JSON.parse(localStorage.getItem(PLAETZE) || '[]'); return [0, 1, 2].map((i) => p[i] || null); } catch { return [null, null, null]; } }
function platzSpeichern(i: number): boolean {
  if (!spiel || imMenue) return false;
  if (koop?.gast) { melde(t('Im Mehrspieler speichert der Gastgeber.'), 'info'); return false; }
  if (spiel.phase === 'nacht') { melde(t('In der Nacht lässt sich nicht speichern.'), 'schlecht'); return false; }
  const p = plaetze(); p[i] = { name: `${t('{a} · Tag {b}', { a: spiel.code, b: spiel.nacht })}`, datum: Date.now(), stand: spiel.speichern() };
  try { localStorage.setItem(PLAETZE, JSON.stringify(p)); melde(`${t('Gespeichert in Platz {a}.', { a: i + 1 })}`, 'gut'); return true; } catch { melde(t('Speichern nicht möglich.'), 'schlecht'); return false; }
}
// ---- Spielstand als Datei: sichern (herunterladen) und laden ----
function standAlsDatei(st: Spielstand): void {
  const name = `runeBOOM-${st.code}-Tag${st.nacht}.runeboom`, blob = new Blob([JSON.stringify({ runeboom: 1, version: VERSION, stand: st })], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  melde(t('Spielstand als Datei gesichert: {a}', { a: name }), 'gut');
}
function dateiLaden(): void {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.runeboom,.json,application/json';
  inp.onchange = () => {
    const f = inp.files?.[0]; if (!f) return;
    f.text().then((txt) => {
      const d = JSON.parse(txt); const st: Spielstand = d && d.stand ? d.stand : d;
      if (!st || typeof st.code !== 'string' || !Array.isArray(st.gebaeude)) throw new Error('kein Spielstand');
      starte(st.code, st, st.schwierigkeit);
    }).catch(() => alert(t('Diese Datei ist kein runeBOOM-Spielstand.')));
  };
  inp.click();
}
function platzLoeschen(i: number): void { const p = plaetze(); p[i] = null; try { localStorage.setItem(PLAETZE, JSON.stringify(p)); } catch { /* */ } }
const standInfo = (st: Spielstand) => `${t('Tag {a} · {b} · {c} · {d}', { a: st.nacht, b: st.code, c: t(VOELKER[st.volk || 'glutborn'].name), d: t(SCHWIERIGKEIT[st.schwierigkeit || 'normal'].name) })}`;
function geladen(): Spielstand | null { try { const s = localStorage.getItem(SPEICHER); return s ? JSON.parse(s) : null; } catch { return null; } }

// ================= Hauptmenü mit lebender Welt =================
let imMenue = false, imAbspann = false, menueZeit = 0, neuSchwer: Schwierigkeit = 'normal', neuVolk: Volk = 'glutborn', neuCode = neuerWeltcode();
/** Feste für den Hintergrund des Menüs: echte Welt, ausgebaut, voller Leben */
/** ausgebaute, belebte Feste (Hintergrund des Menüs und Bühne des Prologs) */
function schauFeste(code: string, volk: Volk): Spiel {
  const s = new Spiel(code, undefined, { schwierigkeit: 'leicht', volk });
  s.res.holz = s.res.stein = s.res.kristall = 99999; s.res.nahrung = 9999;
  for (const id of ['steinmetz', 'sprengpulver', 'leuchtfeuer', 'meisterbau'] as ErfId[]) s.erfindungen.add(id);
  s.aufdecken(B.x, B.z, 140);
  const ring = (typ: GebTyp, r: number, n: number, a0 = 0, a1 = Math.PI) => { for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * (i + 0.5) / n, p = s.findePlatz(typ, Math.round(B.x + Math.cos(a) * r), Math.round(B.z + 6 + Math.sin(a) * r), 4); if (p) s.bauen(typ, p[0], p[1], true); } };
  ring('wachturm', 20, 4, 0.3, 2.8); ring('feuertopf', 28, 2, 0.8, 2.3); ring('fackel', 15, 5, 0.2, 2.9);
  ring('haus', 24, 6, 3.5, 5.9); ring('hof', 40, 2, 3.7, 5.6); ring('haus', 33, 4, 3.4, 6.1);
  for (const g of s.gebaeude) { if (GEBAEUDE[g.typ].kampf && g.typ !== 'haupt') { g.stufe = 2 + (g.id % 2); if (g.typ === 'wachturm' && g.id % 3 === 0) { g.typ = 'schuetzenturm'; g.zweig = 'weit'; } } if (g.typ === 'haus') g.stufe = 1 + (g.id % 3); if (g.typ === 'fackel' && g.id % 2) g.typ = 'leuchtfeuer'; }
  const h = s.haupt!; h.stufe = 4;
  s.einwohner = 70; s.verteileArbeiter();
  s.ereignisse.length = 0;
  return s;
}
let trampelNacht = -1; let strassenStand = -1;
function baueMenueWelt(): void {
  const code = 'NEBELKRAKE-4127';
  const s = schauFeste(code, 'sturmweber');
  spiel = s;
  BODEN_FOTO.einfach = einst.grafik === 'niedrig'; welt = new WeltAnsicht(scene, s.seed, s.erkundet); welt.nebelLagen = einst.grafik === 'hoch' ? 5 : 3; welt.detail = einst.grafik === 'hoch' ? 1 : einst.grafik === 'mittel' ? 0.8 : 0.6;
  const wa = welt;
  welt.aenderungen = (cx, cz) => s.dekoAenderungen(cx, cz, CH); trampelNacht = s.nacht; wa.setzeTrampel(trampelNetz(s.gebaeude, s.nacht), bautenListe(s.gebaeude), false); s.strassenPruefen(); wa.setzeStrassen([...s.strassen.values()], false); strassenStand = s.strassenVersion;
  welt.hoehen = () => [];
  welt.onUebersicht = () => { void wa; };
  obj = new Objekte(scene, s); obj.tierZiel = controls.target; obj.tierMenge = einst.grafik === 'hoch' ? 1 : einst.grafik === 'mittel' ? 0.6 : 0; obj.zeigePfeile = false;
  lichtkarteSetzen(s.lichtquellen());
  imMenue = true; menueZeit = 0;
  enthuellen();
}
// ================= Enthüllung: erst alles laden, dann von der Mitte her einblenden =================
const enth = { aktiv: false, phase: 0, t: 0, start: 0 };
function enthuellen(): void {
  enth.aktiv = true; enth.phase = 0; enth.t = 0; enth.start = performance.now();
  const el = $('schleier'); el.hidden = false; el.classList.remove('auf'); el.style.setProperty('--r', '-30vmax');
  document.body.classList.add('verhuellt');
}
function enthuellungSchritt(dt: number): void {
  if (!enth.aktiv || !welt) return;
  enth.t += dt;
  const el = $('schleier');
  if (enth.phase === 0) {
    welt.planen(controls.target, camera.position.distanceTo(controls.target), camera);
    if (welt.bereit(controls.target, camera.position.distanceTo(controls.target), camera) || performance.now() - enth.start > 9000) {
      try { const r = renderer as unknown as { compileAsync?: (s: THREE.Scene, c: THREE.Camera) => Promise<void> }; if (r.compileAsync) void r.compileAsync(scene, camera).catch(() => { /* */ }); else renderer.compile(scene, camera); } catch { /* */ }
      enth.phase = 1; enth.t = 0; el.classList.add('auf'); document.body.classList.remove('verhuellt');
    }
    return;
  }
  const f = Math.min(1, enth.t / 2.6), e = 1 - Math.pow(1 - f, 3);
  el.style.setProperty('--r', `${t('{a}vmax', { a: -30 + e * 150 })}`);
  if (f >= 1) { enth.aktiv = false; el.hidden = true; }
}
function menueKamera(dt: number): void {
  menueZeit += dt;
  if ((window as unknown as { runeboom: { menueStopp: boolean } }).runeboom.menueStopp) return;
  const a = menueZeit * 0.035 + 0.6, r = 92, ziel = new THREE.Vector3(B.x, 9, B.z + 4);
  controls.target.copy(ziel); camera.position.set(ziel.x + Math.cos(a) * r, 52 + Math.sin(menueZeit * 0.05) * 6, ziel.z + Math.sin(a) * r); camera.lookAt(ziel);
}
function seite(name: string | null): void {
  const el = $('seite');
  document.querySelectorAll<HTMLButtonElement>('[data-seite]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.seite === name)));
  if (!name) { el.hidden = true; return; }
  el.dataset.seite = name;
  klang.start();
  if (name === 'neu') {
    el.innerHTML = `<h2>${t('Neues Spiel')}</h2><p>${t('Jeder Weltcode ergibt genau eine Welt. Teile ihn, damit andere dieselbe Welt versuchen können.')}</p>
      <div class="feld"><label for="code">${t('Weltcode')}</label><input id="code" maxlength="24" spellcheck="false" autocomplete="off" value="${neuCode}"><button type="button" id="wuerfeln">${t('Neu würfeln')}</button></div>
      <div class="feld"><label>${t('Volk')}</label></div>
      <div class="stufen-wahl volk-wahl">${(Object.keys(VOELKER) as Volk[]).map((v) => `<button type="button" data-volk="${v}" aria-pressed="${v === neuVolk}" class="volk-${v}"><b>${t(VOELKER[v].name)}</b><small>${t(VOELKER[v].stoff)}. ${t(VOELKER[v].kurz)}</small><small class="staerken">${VOELKER[v].staerken.join(' · ')}</small></button>`).join('')}</div>
      <div class="feld"><label>${t('Schwierigkeit')}</label></div>
      <div class="stufen-wahl">${(Object.keys(SCHWIERIGKEIT) as Schwierigkeit[]).map((k) => `<button type="button" data-schwer="${k}" aria-pressed="${k === neuSchwer}"><b>${t(SCHWIERIGKEIT[k].name)}</b><small>${k === 'leicht' ? t('Kleinere Wellen, mehr Vorrat. Zum Kennenlernen.') : k === 'normal' ? t('Ab Nacht 10 wird es ernst.') : t('Große Wellen, wenig Vorrat. Jeder Fehler zählt.')}</small></button>`).join('')}</div>
      <label class="regler"><span><input type="checkbox" id="mit-einf" ${einst.einfuehrung ? 'checked' : ''}> ${t('Einführung zeigen')}</span></label>
      <div class="reihe"><button type="button" class="knopf haupt" id="los">${t('Welt betreten')}</button></div>`;
    const c = $<HTMLInputElement>('code');
    c.oninput = () => { neuCode = c.value; };
    $('wuerfeln').onclick = () => { neuCode = c.value = neuerWeltcode(); };
    el.querySelectorAll<HTMLButtonElement>('[data-schwer]').forEach((b) => { b.onclick = () => { neuSchwer = b.dataset.schwer as Schwierigkeit; seite('neu'); }; });
    el.querySelectorAll<HTMLButtonElement>('[data-volk]').forEach((b) => { b.onclick = () => { neuVolk = b.dataset.volk as Volk; seite('neu'); }; });
    $<HTMLInputElement>('mit-einf').onchange = (e) => { einst.einfuehrung = (e.target as HTMLInputElement).checked; einstSpeichern(); };
    $('los').onclick = () => starte(c.value.trim().toUpperCase() || neuerWeltcode(), undefined, neuSchwer, neuVolk);
  }
  if (name === 'koop') {
    const auto = geladen(), raumAusLink = new URLSearchParams(location.search).get('raum') || '';
    el.innerHTML = `<h2>${t('Gemeinsam spielen')}</h2><p>${t('Klassischer Koop für 2–4 Spieler: eine Welt, eine Burg. Jeder hält eine Himmelsrichtung mit eigenem Riss, eigenen Rohstoffen und Arbeitern. Erfindungen, Kristall, Nahrung und Bausteine gehören allen. Fällt die Burg, verlieren alle.')}</p>
      <div class="feld"><label for="k-name">${t('Dein Name')}</label><input id="k-name" maxlength="20" spellcheck="false" autocomplete="off" value="${esc(koopName())}"></div>
      <h3>${t('Raum eröffnen')}</h3><p>${t('Du bist Gastgeber: Deine Partie gibt den Takt vor und wird bei dir gespeichert. Weltcode, Volk und Schwierigkeit kommen aus „Neues Spiel“.')}</p>
      <div class="reihe"><button type="button" class="knopf haupt" id="k-neu">${t('Neue Partie eröffnen')}</button><button type="button" class="knopf" id="k-weiter" ${auto && auto.phase !== 'verloren' ? '' : 'disabled'}>${t('Letzten Spielstand eröffnen')}</button></div>
      <h3>${t('Beitreten')}</h3><p>${t('Gib den Raumcode ein, den dir der Gastgeber nennt. Beitreten geht auch in einer laufenden Partie, aber nur am Tag.')}</p>
      <div class="feld"><label for="k-raum">${t('Raumcode')}</label><input id="k-raum" maxlength="9" spellcheck="false" autocomplete="off" placeholder="ABC-D23" value="${esc(raumAusLink)}"><button type="button" id="k-bei">${t('Beitreten')}</button></div>
      <p id="k-zustand" class="koop-zustand" data-dynamisch>${esc(koopZustand)}</p>
      <p><small>${t('Die Geräte finden sich über öffentliche Nostr-Relais und spielen dann direkt miteinander (WebRTC). In sehr strengen Netzen kann die Verbindung scheitern.')}</small></p>`;
    const nm = $<HTMLInputElement>('k-name'), rm = $<HTMLInputElement>('k-raum');
    const merkeName = () => { try { localStorage.setItem(KOOP_NAME, nm.value.trim()); } catch { /* */ } return nm.value.trim(); };
    $('k-neu').onclick = () => { const n = merkeName(); starte(neuCode.trim().toUpperCase() || neuerWeltcode(), undefined, neuSchwer, neuVolk); void koopOeffnen('gastgeber', neuerRaumcode(), n).then(() => melde(t('Raum {a} ist offen. Nenne den Code deinen Mitspielern.', { a: koop?.raum || '' }), 'gut')); };
    $('k-weiter').onclick = () => { const st = geladen(); if (!st) return; const n = merkeName(); starte(st.code, st, st.schwierigkeit); void koopOeffnen('gastgeber', neuerRaumcode(), n).then(() => melde(t('Raum {a} ist offen. Nenne den Code deinen Mitspielern.', { a: koop?.raum || '' }), 'gut')); };
    $('k-bei').onclick = () => { const r = rm.value.trim().toUpperCase().replace(/\s+/g, ''); if (r.length < 4) { rm.focus(); return; } void koopOeffnen('gast', r.length === 6 && !r.includes('-') ? r.slice(0, 3) + '-' + r.slice(3) : r, merkeName()); };
  }
  if (name === 'plaetze') {
    const auto = geladen();
    el.innerHTML = `<h2>${t('Spielstände')}</h2><p>${t('Zu Beginn jedes Tages wird automatisch gespeichert. Im Spiel lässt sich über ☰ zusätzlich in einen der drei Plätze speichern.')}</p>
      <div class="platz"><b>${t('Automatisch')}</b><small>${auto && auto.phase !== 'verloren' ? standInfo(auto) : t('leer')}</small><div class="knoepfe2"><button type="button" class="haupt" data-laden="auto" ${auto && auto.phase !== 'verloren' ? '' : 'disabled'}>${t('Laden')}</button></div></div>
      ${plaetze().map((p, i) => `<div class="platz"><b>${t('Platz {a}', { a: i + 1 })}</b><small>${p ? `${standInfo(p.stand)} · ${new Date(p.datum).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}` : t('leer')}</small><div class="knoepfe2"><button type="button" class="haupt" data-laden="${i}" ${p ? '' : 'disabled'}>${t('Laden')}</button><button type="button" data-loeschen="${i}" ${p ? '' : 'disabled'}>${t('Löschen')}</button></div></div>`).join('')}`;
    el.insertAdjacentHTML('beforeend', `<div class="platz"><b>${t('Datei')}</b><small>${t('Spielstand als Datei sichern, etwa für ein anderes Gerät, und wieder laden.')}</small><div class="knoepfe2"><button type="button" class="haupt" id="datei-laden">${t('Datei laden')}</button><button type="button" id="datei-sichern" ${auto && auto.phase !== 'verloren' ? '' : 'disabled'}>${t('Automatischen sichern')}</button></div></div>`);
    $('datei-laden').onclick = dateiLaden;
    $('datei-sichern').onclick = () => { const st = geladen(); if (st) standAlsDatei(st); };
    el.querySelectorAll<HTMLButtonElement>('[data-laden]').forEach((b) => { b.onclick = () => { const k = b.dataset.laden!; const st = k === 'auto' ? geladen() : plaetze()[Number(k)]?.stand; if (st) starte(st.code, st, st.schwierigkeit); }; });
    el.querySelectorAll<HTMLButtonElement>('[data-loeschen]').forEach((b) => { b.onclick = () => { if (confirm(t('Diesen Spielstand wirklich löschen?'))) { platzLoeschen(Number(b.dataset.loeschen)); seite('plaetze'); } }; });
  }
  if (name === 'einst') {
    el.innerHTML = `<h2>${t('Einstellungen')}</h2>${einstellungenHtml()}`;
    einstellungenVerbinden(el, () => seite('einst'));
  }
  if (name === 'steuerung') {
    el.innerHTML = `<h2>${t('Steuerung')}</h2><div class="hilfe">
      <kbd>${t('Ziehen · Rad')}</kbd><span>${t('Karte verschieben (linke oder mittlere Maustaste) · zoomen; rechte Maustaste oder zwei Finger: drehen')}</span>
      <kbd>W A S D · Q E</kbd><span>${t('verschieben · drehen')}</span>
      <kbd>1 – 8 · H · F</kbd><span>${t('Gebäude wählen, Klick setzt es; Mauern durch Ziehen')}</span>
      <kbd>${t('Klick auf Gebäude')}</kbd><span>${t('Ausbauen (Stufe I–III), Umrüsten, Verschmelzen, Reparieren')}</span>
      <kbd>X · 9</kbd><span>${t('Späher in den Nebel (15 Holz) · Gelände ebnen')}</span>
      <kbd>T</kbd><span>${t('Erfindungsbaum')}</span>
      <kbd>M</kbd><span>${t('Karte ein- und ausblenden')}</span>
      <kbd>${t('Gamepad')}</kbd><span>${t('Linker Stick schiebt, rechter Stick dreht und zoomt, A klickt am Fadenkreuz (halten zieht Mauern), B bricht ab, Steuerkreuz wählt Baugruppen und Gebäude, X Erfindungsbaum, Y Karte')}</span>
      <kbd>${t('N · Leertaste')}</kbd><span>${t('Nacht einläuten · Pause')}</span>
      <kbd>${t('Esc · Rechtsklick')}</kbd><span>${t('abbrechen')}</span></div>`;
  }
  el.hidden = false;
}
function einstellungenHtml(): string {
  return `<label class="regler">${t('Musik')} <input type="range" id="e-musik" min="0" max="1" step="0.05" value="${einst.musik}"></label>
    <label class="regler">${t('Klänge')} <input type="range" id="e-effekte" min="0" max="1" step="0.05" value="${einst.effekte}"></label>
    ${grafikHtml()}
    <div class="zeile"><span>${t('Oberfläche')}</span><span class="wahl">${(['auto', 'kompakt', 'normal'] as const).map((o) => `<button type="button" data-oberflaeche="${o}" aria-pressed="${einst.oberflaeche === o}">${o === 'auto' ? t('Automatisch') : o === 'kompakt' ? t('Kompakt') : t('Normal')}</button>`).join('')}</span></div>
    <p>${t('Automatisch: schlanke Leisten, auf großen Bildschirmen etwas größer. Kompakt: immer die kleinste Fassung. Normal: große Tafeln.')}</p>
    <label class="regler"><span><input type="checkbox" id="e-prolog" ${einst.prolog ? 'checked' : ''}> ${t('Prolog vor neuen Partien')}</span></label>
    <div class="zeile"><span>${t('Sprache')}</span><span class="wahl">${(['auto', 'de', 'en', 'fr', 'es'] as const).map((l) => `<button type="button" data-sprache="${l}" aria-pressed="${einst.sprache === l}">${l === 'auto' ? t('Automatisch') : SPRACHEN[l]}</button>`).join('')}</span></div>
`;
}
const STUFE_TEXT: Record<string, string> = { hoch: 'Hoch', mittel: 'Mittel', niedrig: 'Niedrig' };
function grafikHtml(): string {
  const weg = gpuWeg();
  return `<div class="zeile"><span>${t('Grafik')}</span><span class="wahl">${(['hoch', 'mittel', 'niedrig'] as const).map((g) => `<button type="button" data-grafik="${g}" aria-pressed="${einst.grafik === g}">${t(STUFE_TEXT[g])}</button>`).join('')}</span></div>
    <p>${t('Niedrig: ohne Schatten und Nachbearbeitung, für schwächere Geräte.')}</p>
    <div class="zeile"><span>${t('Darstellung')}</span><span class="wahl">${(['auto', 'webgpu', 'webgl'] as const).map((g) => `<button type="button" data-darstellung="${g}" aria-pressed="${einst.darstellung === g}">${g === 'auto' ? t('Automatisch') : g === 'webgpu' ? 'WebGPU' : 'WebGL'}</button>`).join('')}</span></div>
    <p>${t('Jetzt: {a}.', { a: weg })} ${einst.darstellung !== aktiveDarstellung ? t('Die Änderung gilt ab dem nächsten Start.') : ''}</p>
    <label class="regler"><span><input type="checkbox" id="e-aufl" ${einst.autoAufl ? 'checked' : ''}> ${t('Auflösung automatisch anpassen')}</span></label>
    <label class="regler"><span><input type="checkbox" id="e-fps" ${einst.fps ? 'checked' : ''}> ${t('Bildrate und Messwerte anzeigen')}</span></label>
    ${einst.fps ? `<div class="zeile"><span>${t('Zum Messen ausblenden')}</span><span class="wahl">${MESS_TEILE.map(([k, n]) => `<button type="button" data-aus="${k}" aria-pressed="${messAus.has(k)}">${t(n)}</button>`).join('')}</span></div>` : ''}`;
}
/** zum Messen ausblendbare Teile (nicht gespeichert) */
const MESS_TEILE: [string, string][] = [['nebel', 'Nebel'], ['schatten', 'Schatten'], ['nach', 'Nachbearbeitung'], ['wald', 'Ferner Wald'], ['kacheln', 'Kacheln']];
const messAus = new Set<string>();
function grafikVerbinden(p: HTMLElement, neu: () => void): void {
  p.querySelectorAll<HTMLButtonElement>('[data-grafik]').forEach((b) => { b.onclick = () => { einst.grafik = b.dataset.grafik as typeof einst.grafik; einstSpeichern(); grafikSetzen(); neu(); }; });
  p.querySelectorAll<HTMLButtonElement>('[data-darstellung]').forEach((b) => { b.onclick = () => { einst.darstellung = b.dataset.darstellung as typeof einst.darstellung; einstSpeichern(); neu(); }; });
  const au = p.querySelector<HTMLInputElement>('#e-aufl'); if (au) au.onchange = () => { einst.autoAufl = au.checked; einstSpeichern(); };
  const fp = p.querySelector<HTMLInputElement>('#e-fps'); if (fp) fp.onchange = () => { einst.fps = fp.checked; einstSpeichern(); $('fps').hidden = !einst.fps; if (!einst.fps) messAus.clear(); neu(); };
  p.querySelectorAll<HTMLButtonElement>('[data-aus]').forEach((b) => { b.onclick = () => { const k = b.dataset.aus!; if (messAus.has(k)) messAus.delete(k); else messAus.add(k); neu(); }; });
}
function einstellungenVerbinden(p: HTMLElement, neu: () => void): void {
  const m = p.querySelector<HTMLInputElement>('#e-musik')!, f = p.querySelector<HTMLInputElement>('#e-effekte')!;
  m.oninput = f.oninput = () => { einst.musik = Number(m.value); einst.effekte = Number(f.value); klang.setzeLautstaerke(einst.musik, einst.effekte); einstSpeichern(); };
  grafikVerbinden(p, neu);
  const pr = p.querySelector<HTMLInputElement>('#e-prolog'); if (pr) pr.onchange = () => { einst.prolog = pr.checked; einstSpeichern(); };
  p.querySelectorAll<HTMLButtonElement>('[data-oberflaeche]').forEach((b) => { b.onclick = () => { einst.oberflaeche = b.dataset.oberflaeche as typeof einst.oberflaeche; einstSpeichern(); kompaktSetzen(); neu(); }; });
  p.querySelectorAll<HTMLButtonElement>('[data-sprache]').forEach((b) => { b.onclick = () => { einst.sprache = b.dataset.sprache as typeof einst.sprache; einstSpeichern(); sprachWechsel(); neu(); }; });
}
/** Sprache wechseln: statische Texte, Leiste, offene Fenster neu */
function uebersetzeStatisch(wurzel: Element = document.body): void {
  const w = window as unknown as { __ursprung?: WeakMap<Node, string> }; const ursprung = (w.__ursprung ||= new WeakMap<Node, string>());
  const gang = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT);
  for (let n = gang.nextNode(); n; n = gang.nextNode()) {
    if (n.parentElement?.closest('[data-dynamisch], script, style')) continue;
    if (!ursprung.has(n)) ursprung.set(n, n.textContent || '');
    const o = ursprung.get(n)!, kern = o.replace(/\s+/g, ' ').trim(); if (!kern || !/[A-Za-zÄÖÜäöüß]{3}/.test(kern)) continue;
    n.textContent = o.replace(o.trim(), t(kern));
  }
  for (const el of wurzel.querySelectorAll<HTMLElement>('[title],[aria-label]')) for (const a of ['title', 'aria-label']) {
    const v = el.getAttribute(a); if (!v) continue; const k = `data-orig-${a}`; if (!el.hasAttribute(k)) el.setAttribute(k, v); el.setAttribute(a, t(el.getAttribute(k)!));
  }
}
function sprachWechsel(): void {
  setzeSprache(einst.sprache === 'auto' ? systemSprache() : einst.sprache); document.documentElement.lang = sprache();
  uebersetzeStatisch();
  if (spiel && !imMenue) { baueLeiste(); $('panel').dataset.html = ''; if (panelArt === 'geb') panelGeb(); baumZeichnen(true); }
}
$('prolog-knopf').onclick = () => { seite(null); klang.start(); prologStarten('lang'); };
document.querySelectorAll<HTMLButtonElement>('[data-seite]').forEach((b) => { b.onclick = () => seite(b.getAttribute('aria-pressed') === 'true' ? null : b.dataset.seite!); });
function zeigeStart(): void {
  koop?.ende(); koop = null; koopZustand = '';
  aufraeumen(); $('hud').hidden = true; $('ende').hidden = true; $('baum').hidden = true; $('bericht').hidden = true; $('start').hidden = false;
  $('version').textContent = VERSION;
  const s = geladen(); const w = $('weiter');
  if (s && s.phase !== 'verloren') { w.hidden = false; $('weiter-info').textContent = standInfo(s); w.onclick = () => starte(s.code, s, s.schwierigkeit); } else w.hidden = true;
  seite(null);
  baueMenueWelt();
}
$('zummenue').onclick = zeigeStart;
$('nochmal').onclick = () => { const c = $('weltcode').textContent || neuerWeltcode(); starte(c, undefined, spiel?.schwierigkeit); };
$('menue').onclick = () => (panelArt === 'einst' ? schliessePanel() : zeigeEinstellungen());
// für Tests und Neugierige in der Konsole
(window as unknown as { runeboom: unknown }).runeboom = { klang, skizze: (id: ErfId) => zeigeSkizze(id), bauwerkzeug: (typ: GebTyp) => werkzeugSetzen({ art: 'bau', typ }), leistung: () => ({ ...mess.letzt, aufl: aufl.faktor, weg: gpuWeg() }), get spiel() { return spiel; }, get obj() { return obj; }, get welt() { return welt; }, get szene() { return scene; }, get koop() { return koop; }, grossbauSkizze: (typ: string, stufe = 1) => grossbauSkizze(typ, 360, 300, stufe), grossbauVoxel: (typ: string, stufe = 1) => { const g = new Grid(); grossbau(g, typ, stufe); return [...g.m.values()].map((v) => [v.x, v.y, v.z, v.r, v.g, v.b, v.e]); }, get bewohner() { return [...bewohner].map(([id, i]) => ({ id, name: BEWOHNER[i] })); }, bewohnerAn: (x: number, z: number) => bewohnerAn(x, z), get prolog() { return prolog ? { t: prolog.t, vonTon: prolog.vonTon, art: prolog.art } : null; }, befehl: (b: Befehl) => befehl(b), starte: (code: string) => starte(code), oktBild: (w = 0) => oktBild(renderer, w), fenster: { einst: () => zeigeEinstellungen(), werkstatt: () => zeigeWerkstatt(), bericht: (b: import('@runeboom/core').Nachtbericht) => zeigeBericht(b) }, waehle: (typ: string) => waehle(spiel?.gebaeude.find((g) => g.typ === typ) ?? null), camera, controls, get menueZeit() { return menueZeit; }, set menueZeit(v: number) { menueZeit = v; }, menueStopp: false, set jz(v: number | null) { jzTest = v; } };

// ================= Bauleiste =================
let gruppeOffen: string | null = null;
const GRUPPE_KURZ: Record<string, string> = { dorf: t('Häuser, Höfe, Außenposten'), rohstoffe: t('Sammeln und Verarbeiten'), abwehr: t('Türme, Mauern, Fallen'), wunder: t('Ein Bauwerk je Zeitalter') };
/** Warum lässt sich ein Typ gerade nicht bauen (ohne Ort)? */
function sperrGrund(typ: GebTyp): string {
  const s = spiel!, d = GEBAEUDE[typ];
  if (d.volk && d.volk !== s.volk) return t('Gehört zu einem anderen Volk.');
  if (d.braucht && !s.erfindungen.has(d.braucht)) return `${t('Braucht die Erfindung {a}.', { a: t(ERFINDUNGEN[d.braucht].name) })}`;
  if (d.abNacht && s.nacht < d.abNacht) return `${t('Erst ab Nacht {a}.', { a: d.abNacht })}`;
  if (d.wunder && s.zeitalter() < d.wunder) return `${t('Wunder des Zeitalters {a}.', { a: t(ZA_NAMEN[d.wunder]) })}`;
  if (d.wunder) { const w = s.wunderGewaehlt(d.wunder); if (w && w.typ !== typ) return `${t('Gewählt: {a}.', { a: t(GEBAEUDE[w.typ].name) })}`; if (w) return t('Steht schon.'); }
  if (Spiel.zaehltAlsTurm(typ) && s.turmZahl() >= s.turmGrenze()) return `${t('Turmgrenze {a} erreicht.', { a: s.turmGrenze() })}`;
  return '';
}
function baueLeiste(): void {
  const l = $('leiste'); l.innerHTML = '';
  const reihe = document.createElement('div'); reihe.className = 'gruppen';
  for (const gr of BAUGRUPPEN) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'gruppe'; b.dataset.gruppe = gr.id;
    b.innerHTML = `<kbd>${gr.taste}</kbd><b>${t(gr.name)}</b><span>${t(GRUPPE_KURZ[gr.id])}</span>`;
    b.onclick = () => gruppeZeigen(gruppeOffen === gr.id ? null : gr.id);
    reihe.appendChild(b);
  }
  const sonder = (id: string, taste: string, name: string, info: string, tipp: string, fn: () => void) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'gruppe sonder'; b.dataset.typ = id;
    b.innerHTML = `<kbd>${taste}</kbd><b>${name}</b><span>${info}</span>`; b.onclick = fn;
    b.onmouseenter = () => zeigeTipp(tipp); b.onmouseleave = () => { if (!werkzeug) zeigeTipp(null); };
    reihe.appendChild(b);
  };
  sonder('spaeher', 'X', t('Späher'), t('15 Holz'), t('<b>Späher</b> · Klick in den Nebel am Rand des Erkundeten deckt die Gegend auf.'), () => werkzeugSetzen(werkzeug?.art === 'spaeher' ? null : { art: 'spaeher' }));
  sonder('ebnen', '9', t('Ebnen'), `${t('{a} Stein je Stufe', { a: EBNEN_STEIN })}`, t('<b>Gelände ebnen</b> · Ziehe eine Fläche auf. Sie bekommt die Höhe des ersten Blocks.'), () => werkzeugSetzen(werkzeug?.art === 'ebnen' ? null : { art: 'ebnen' }));
  sonder('baum', 'T', t('Erfindungen'), '', t('<b>Erfindungsbaum</b> · Aus Bausteinen und Kristall entstehen Erfindungen.'), () => ($('baum').hidden ? zeigeWerkstatt() : baumZu()));
  const auf = document.createElement('div'); auf.className = 'aufklapp tafel'; auf.id = 'aufklapp'; auf.hidden = true;
  l.append(auf, reihe);
}
function gruppeZeigen(id: string | null): void {
  gruppeOffen = id; const auf = $('aufklapp');
  if (!id || !spiel) { auf.hidden = true; leisteAktualisieren(); return; }
  const gr = BAUGRUPPEN.find((g) => g.id === id)!;
  auf.innerHTML = '';
  for (const typ of gr.typen) {
    const d = GEBAEUDE[typ]; if (d.volk && d.volk !== spiel.volk) continue;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'bau'; b.dataset.typ = typ;
    b.innerHTML = `${d.taste ? `<kbd>${d.taste}</kbd>` : ''}<b>${t(d.name)}</b><span class="preis">${kostenHtml(spiel.kostenFuer(typ))}</span>`;
    b.onclick = () => { werkzeugSetzen(werkzeug?.art === 'bau' && werkzeug.typ === typ ? null : { art: 'bau', typ }); gruppeZeigen(null); };
    b.onmouseenter = () => { const g = sperrGrund(typ); zeigeTipp(`<b>${t(d.name)}</b> · ${t(d.kurz)}${g ? `<br><span class="grund">${g}</span>` : ''}`); };
    b.onmouseleave = () => { if (!werkzeug) zeigeTipp(null); };
    auf.appendChild(b);
  }
  auf.hidden = false; leisteAktualisieren();
}
function leisteAktualisieren(): void {
  if (!spiel) return;
  for (const b of $('leiste').querySelectorAll<HTMLButtonElement>('.bau')) {
    const typ = b.dataset.typ as GebTyp;
    b.setAttribute('aria-pressed', String(werkzeug?.art === 'bau' && werkzeug.typ === typ));
    b.classList.toggle('gesperrt', !!sperrGrund(typ));
    b.classList.toggle('teuer', !spiel.kannBezahlen(spiel.kostenFuer(typ)));
  }
  for (const b of $('leiste').querySelectorAll<HTMLButtonElement>('.gruppe')) {
    const id = b.dataset.gruppe, t = b.dataset.typ;
    const an = id ? gruppeOffen === id || (werkzeug?.art === 'bau' && BAUGRUPPEN.find((g) => g.id === id)!.typen.includes(werkzeug.typ)) : t === 'baum' ? !$('baum').hidden : werkzeug?.art === t;
    b.setAttribute('aria-pressed', String(!!an));
    if (t === 'spaeher') b.classList.toggle('teuer', spiel.anzeigeRes().holz < 15);
  }
}
function werkzeugSetzen(w: typeof werkzeug): void {
  obj?.zeigeLinie(null); mitteStart = null; mitteLetzt = '';
  werkzeug = w;
  if (w?.art === 'bau' && spiel && !spiel.freigeschaltet(w.typ)) { melde(`${t('{a} braucht erst die Erfindung {b}.', { a: t(GEBAEUDE[w.typ].name), b: t(ERFINDUNGEN[GEBAEUDE[w.typ].braucht!].name) })}`, 'schlecht'); werkzeug = null; }
  if (!werkzeug || werkzeug.art !== 'bau') obj?.zeigeVorschau(null);
  if (werkzeug?.art !== 'ebnen') obj?.zeigeFlaeche(0, 0, 0, 0, 0, true, false);
  if (!werkzeug) zeigeTipp(null);
  if (werkzeug?.art === 'ebnen') zeigeTipp(t('<b>Ebnen</b> · Fläche aufziehen (bis 16 × 16). Esc oder Rechtsklick bricht ab.'));
  if (werkzeug?.art === 'spaeher') zeigeTipp(t('<b>Späher</b> · Klick in den Nebel. Esc oder Rechtsklick bricht ab.'));
  if (werkzeug?.art === 'feuerregen') zeigeTipp(t('<b>Feuerregen</b> · Klick auf die Stelle, die getroffen werden soll.'));
  canvas.style.cursor = werkzeug ? 'crosshair' : '';
  leisteAktualisieren();
}
function zeigeTipp(html: string | null): void {
  const t = $('tipp'); clearTimeout(tippUhr); if (!html) { t.hidden = true; return; } t.innerHTML = html; t.hidden = false;
  // auf dem Handy (kein Mauszeiger, der wieder weggeht) verschwindet der Hinweis von selbst
  if (document.body.classList.contains('kompakt')) tippUhr = window.setTimeout(() => { if (werkzeug?.art !== 'bau' && !mitteModus()) t.hidden = true; }, 2500);
  // immer über der Bauleiste (auch wenn eine Gruppe aufgeklappt ist), nie dahinter
  const l = $('leiste'); if (!l.hidden) t.style.bottom = `${Math.max(84, innerHeight - l.getBoundingClientRect().top + 8)}px`;
}

// ================= Auswahl und Werkstatt =================
function schliessePanel(): void { $('panel').hidden = true; $('panel').dataset.html = ''; panelArt = null; ruineGew = null; }
function waehle(g: Geb | null): void {
  gewaehlt = g; obj?.waehle(g); $('panel').dataset.html = '';
  if (!g) { if (panelArt === 'geb') schliessePanel(); return; }
  ruineGew = null;
  if (g.typ === 'werkstatt') { zeigeWerkstatt(); return; }
  panelArt = 'geb'; panelGeb();
}
function panelGeb(): void {
  const g = gewaehlt; if (!g || !spiel) return;
  const s = spiel, d = GEBAEUDE[g.typ], tag = s.phase === 'tag';
  const quellName: Partial<Record<Res, string>> = { holz: t('Bäume'), stein: t('Felsen'), kristall: t('Kristalladern'), nahrung: t('Felder'), erz: t('Erzadern') };
  const zeilen: [string, string][] = [];
  const z = (a: string, b: string) => zeilen.push([a, b]);
  const rk = s.reparaturKosten(g), kaputt = g.hp < g.max - 0.5;
  // kurze Werte in zwei Spalten
  if (Spiel.hatStufen(g.typ)) z(t('Stufe'), `${t('{a} von III', { a: t(STUFE_NAME[g.stufe]) })}`);
  if (g.typ === 'haupt') { z(t('Stufe'), `${t(HAUPT_STUFEN[g.stufe - 1].name)} (${g.stufe}/6)`); z(t('Türme'), `${s.turmZahl()} / ${s.turmGrenze()}`); }
  const zweig = d.zweige?.find((x) => x.id === g.zweig); if (zweig) z(t('Zweig'), t(zweig.name));
  const k = s.kampf(g); if (k) z(t('Reichweite · Schaden'), `${Math.round(k.reichweite)} · ${Math.round(k.schaden)}${k.flaeche ? t(' Fläche') : ''}${k.ziele && k.ziele > 1 ? ` · ${t('{a} Ziele', { a: k.ziele })}` : ''}`);
  if (d.grossbau && GROSSBAU_FAEHIGKEIT[g.typ]) z(t('Fähigkeit'), g.stufe >= 3 ? t('{a} · zweimal je Nacht', { a: t(GROSSBAU_FAEHIGKEIT[g.typ]!) }) : t('{a} ab Stufe III', { a: t(GROSSBAU_FAEHIGKEIT[g.typ]!) }));
  if (d.licht > 4) z(t('Lichtkreis'), `${t('{a} Blöcke', { a: d.licht + (zweig?.licht || 0) })}`);
  const soll = s.arbeiterZahl(g), zug = s.zugeteilt(g);
  if (soll) z(t('Arbeiter'), `<span${zug < soll ? t(' style="color:var(--rot)"') : ''}>${zug} / ${soll}</span>`);
  const arbW = s.arbeit(g); if (arbW) z(`${t('{a} · je Gang', { a: quellName[arbW.res] || t('Quellen') })}`, `${g.quellen} · ${Math.round(arbW.menge * 10) / 10} ${t(RES_NAME[arbW.res])}`);
  if (d.umwandeln) z(t('Verarbeitung'), `${kostenHtml(d.umwandeln.von)} → ${d.umwandeln.menge} ${t(RES_NAME[d.umwandeln.nach])}`);
  if (g.typ === 'haus') z(t('Wohnraum'), `${[0, 4, 7, 10][g.stufe] + (s.erfindungen.has('sternenkorn') ? 2 : 0) + (s.leitsatz('volk') ? 3 : 0)}`);
  const rkr = runenkraft(g.typ, g.stufe); if (rkr && Spiel.zaehltAlsTurm(g.typ)) z(t('Runenkraft'), `${t('{a} Kristall{b}', { a: Math.ceil(rkr * s.kraftFaktor()), b: s.phase === 'nacht' && !g.kraft ? t(' · <b style="color:var(--rot)">fehlt</b>') : '' })}`);
  if (g.brand > 0) z(t('<span style="color:var(--rot)">Brennt</span>'), `${Math.ceil(g.brand)} s`);
  if (g.typ === 'haupt' && s.faehigkeiten().length) z(t('Fähigkeiten'), s.faehigkeiten().map((n) => FAEHIGKEIT_NAME[n]).join(', '));
  // laufende Arbeit
  const fort = (t: number, dauer: number, farbe: string, text: string) => `<div class="zeile"><span>${text}</span><span>${Math.round((100 * t) / dauer)} %</span></div><div class="hp"><div style="width:${Math.round((100 * t) / dauer)}%;background:${farbe}"></div></div>`;
  let werk = '';
  if (g.umbau) werk = fort(g.umbau.t, g.umbau.dauer, 'var(--ember)', g.umbau.nach === 'haupt' ? `${t('Ausbau zur {a}', { a: HAUPT_STUFEN[(g.umbau.stufe || 2) - 1].name })}` : d.bauzeit && g.umbau.nach === g.typ && !g.umbau.stufe ? `${t('Bau (nur am Tag)')}` : g.umbau.stufe ? `${t('Ausbau auf Stufe {a}', { a: t(STUFE_NAME[g.umbau.stufe]) })}` : `${t('Umbau zu {a}', { a: t(GEBAEUDE[g.umbau.nach].name) })}`);
  else if (g.rep) werk = fort(g.rep.t, g.rep.dauer, 'var(--frost)', t('Reparatur'));
  // Aktionen als knappe Knöpfe: Titel, Kosten oder Grund
  // Knöpfe nach Abschnitten: Ausbau (Stufen), Spezialisierung (Umrüsten, Zweige), Verschmelzen, Sonstiges
  const gruppen: { titel: string; k: string[] }[] = []; let cur: string[] = [];
  const abschnitt = (titel: string) => { cur = []; gruppen.push({ titel, k: cur }); };
  const knopf = (tat: string, titel: string, kosten: string, grund: string, tipp: string, extra = '') => cur.push(`<button type="button" class="akt" data-tat="${tat}" ${extra} title="${tipp.replace(/"/g, '&quot;')}" ${grund ? 'disabled' : ''}><b>${titel}</b><small${grund ? t(' class="grund"') : ''}>${grund || kosten}</small></button>`);
  abschnitt(t('Ausbau'));
  if (!g.umbau) for (const o of s.stufeOptionen(g)) knopf('stufe', `${t('Stufe {a}', { a: t(STUFE_NAME[o.stufe]) })}`, kostenHtml(o.kosten), o.grund || '', d.arbeit || d.umwandeln ? t('Mehr Arbeiter, mehr Ertrag, größerer Umkreis.') : g.typ === 'haus' ? t('Mehr Wohnraum.') : t('Mehr Schaden, Haltbarkeit und Reichweite.'), `data-ziel="${o.stufe}"`);
  if (g.typ === 'haupt' && !g.umbau) { const st = s.hauptAusbau(); if (st) { const frei = !st.braucht || s.erfindungen.has(st.braucht); knopf('ausbau', `${t('Zur {a}', { a: t(st.name) })}`, kostenHtml(st.kosten), !frei ? `${t('braucht {a}', { a: t(ERFINDUNGEN[st.braucht!].name) })}` : !tag ? t('nur am Tag') : s.fehlt(st.kosten), `${t('{a} Haltbarkeit {b}, bis zu {c} Türme, Wohnraum {d}.', { a: t(st.kurz), b: st.hp, c: st.tuerme, d: st.wohnraum })}`); } }
  abschnitt(t('Spezialisierung'));
  if (!g.umbau) for (const nach of s.umruestOptionen(g)) {
    const nd = GEBAEUDE[nach], frei = s.freigeschaltet(nach);
    const grund = !frei ? `${t('braucht {a}', { a: t(ERFINDUNGEN[nd.braucht!].name) })}` : nd.zeitalter === 5 && g.stufe < 3 ? t('erst Stufe III') : !tag ? t('nur am Tag') : s.fehlt(nd.kosten);
    if (nd.zweige) for (const zw of nd.zweige) knopf('umr', `${t(nd.name)}: ${t(zw.name)}`, kostenHtml(nd.kosten), grund, `${t(nd.kurz)} ${t(zw.kurz)}`, `data-nach="${nach}" data-zweig="${zw.id}"`);
    else knopf('umr', t(nd.name), kostenHtml(nd.kosten), grund, t(nd.kurz), `data-nach="${nach}"`);
  }
  abschnitt(t('Verschmelzen'));
  if (!g.umbau) s.verschmelzOptionen(g).forEach((v, i) => { const nd = GEBAEUDE[v.ergebnis]; knopf('vs', `+ ${t(GEBAEUDE[v.partner.typ].name)} → ${s.entdeckt.has(v.ergebnis) ? nd.name : '???'}`, kostenHtml(nd.kosten), !tag ? t('nur am Tag') : s.fehlt(nd.kosten), t('Verschmelzen: Zwei benachbarte Türme werden zu einem neuen.'), `data-i="${i}"`); });
  abschnitt(t('Sonstiges'));
  if (!g.umbau && !g.rep && kaputt) knopf('reparieren', t('Reparieren'), kostenHtml(rk), !tag ? t('nur am Tag') : s.fehlt(rk), t('Arbeiter bessern das Gebäude aus.'));
  if (g.typ !== 'haupt' && g.typ !== 'werkstatt') knopf('abreissen', t('Abreißen'), t('halbe Kosten zurück'), '', t('Gebäude abreißen.'));
  const html = `<button class="schliessen" type="button" aria-label="Schließen">×</button><h2>${t(d.name)}</h2><p class="kurz">${t(d.kurz)}</p>
    <div class="zeile"><span>${t('Haltbarkeit')}</span><span>${Math.ceil(g.hp)} / ${g.max}</span></div><div class="hp"><div style="width:${(100 * g.hp) / g.max}%"></div></div>
    <div class="werte">${zeilen.map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('')}</div>${werk}
    ${gruppen.filter((x) => x.k.length).map((x) => `<div class="abschnitt">${x.titel}</div><div class="aktionen">${x.k.join('')}</div>`).join('')}`;
  if (!panelSetzen(html)) return;
  const p = $('panel');
  p.querySelector<HTMLButtonElement>('.schliessen')!.onclick = () => waehle(null);
  p.querySelectorAll<HTMLButtonElement>('[data-tat]').forEach((b) => {
    b.onclick = () => {
      const t = b.dataset.tat;
      if (t === 'abreissen') { befehl({ art: 'abreissen', geb: g.id }); waehle(null); return; }
      if (t === 'reparieren' && befehl({ art: 'reparieren', geb: g.id })) klang.spiele('bau', 0.8);
      if (t === 'umr' && befehl({ art: 'umruesten', geb: g.id, nach: b.dataset.nach as GebTyp, zweig: b.dataset.zweig })) klang.spiele('bau', 0.8);
      if (t === 'vs') { const v = s.verschmelzOptionen(g)[Number(b.dataset.i)]; if (v && befehl({ art: 'verschmelzen', geb: g.id, partner: v.partner.id })) { klang.spiele('bau', 0.8); if (!s.gebaeude.includes(g)) { const zz = s.gebaeude.find((x) => x.umbau?.nach === v.ergebnis); waehle(zz || null); return; } } }
      if (t === 'ausbau' && befehl({ art: 'burg' })) klang.spiele('bau', 0.8);
      if (t === 'stufe' && befehl({ art: 'stufe', geb: g.id, ziel: Number(b.dataset.ziel) || undefined })) klang.spiele('bau', 0.8);
      panelGeb();
    };
  });
}
function panelRuine(): void {
  const r = ruineGew; if (!r || !spiel) return;
  if (!spiel.ruinen.includes(r)) { schliessePanel(); return; }
  const s = spiel, d = GEBAEUDE[r.typ], k = s.wiederaufbauKosten(r), tag = s.phase === 'tag';
  const zw = d.zweige?.find((z) => z.id === r.zweig);
  const html = `<button class="schliessen" type="button" aria-label="Schließen">×</button><h2>${t('Trümmer: {a}', { a: t(d.name) })}</h2>
    <p>${t('Hier stand {a}{b}. Wiederaufbau kostet die Hälfte, Räumen macht den Platz frei.', { a: t(d.name), b: zw ? ` (${t(zw.name)})` : '' })}</p>
    <button type="button" class="aktion" data-tat="auf" ${tag && s.kannBezahlen(k) ? '' : 'disabled'}>${t('Wiederaufbauen · {a}{b}', { a: kostenHtml(k), b: !tag ? t(' (nur am Tag)') : '' })}</button>
    <button type="button" class="aktion" data-tat="raeumen">${t('Räumen')}</button>`;
  if (!panelSetzen(html)) return;
  const p = $('panel');
  p.querySelector<HTMLButtonElement>('.schliessen')!.onclick = schliessePanel;
  p.querySelectorAll<HTMLButtonElement>('[data-tat]').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.tat === 'auf') { if (befehl({ art: 'wiederaufbau', ruine: r.id })) { klang.spiele('bau'); schliessePanel(); } }
      else { befehl({ art: 'raeumen', ruine: r.id }); schliessePanel(); }
    };
  });
}
// ================= Erfindungsbaum =================
let baumReiter: 'baum' | 'buch' | 'beute' = 'baum', baumWahl: ErfId | null = null, baumZa = 0;
const ZA_NAMEN = ['', t('Holz & Runen'), t('Glut & Alchemie'), t('Uhrwerk & Dampf'), t('Blitz & Kristall'), t('Äther & Sterne')];
function baumZu(): void { $('baum').hidden = true; $('baum-detail').hidden = true; obj?.waehle(null); if (panelArt === 'werkstatt') panelArt = null; }
function zeigeWerkstatt(): void {
  if (!spiel) return;
  schliessePanel(); panelArt = 'werkstatt'; $('baum').hidden = false;
  baumZeichnen(true);
}
function erfStatus(id: ErfId): 'fertig' | 'kann' | 'fehlt' | 'zu' | 'geheim' {
  const s = spiel!, e = ERFINDUNGEN[id];
  if (s.erfindungen.has(id)) return 'fertig';
  const hat = Object.entries(e.zutaten).every(([b, n]) => s.bausteine[b as Baustein] >= (n as number));
  if (e.geheim && !hat) return 'geheim';
  if (s.vorwissenFehlt(id)) return 'zu';
  return hat && s.res.kristall >= s.erfKristall(id) ? 'kann' : 'fehlt';
}
let baumHtmlAlt = '';
const SCHLOSS = '<svg viewBox="0 0 12 12" width="11" height="11"><rect x="2" y="5.5" width="8" height="5.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
/** Zeichen der Wissensgebiete (Strichzeichnungen) */
const WZ = (d: string) => `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const WISSEN_ZEICHEN: Record<Wissen, string> = {
  krieg: WZ('M4 16 15 5M12 4h4v4M5 13l2 2M3 17l2-2M16 16 5 5M8 4H4v4M15 13l-2 2M17 17l-2-2'),
  bau: WZ('M3 16h14M3 12h14M3 8h14M3 4h14M3 4v12M17 4v12M8 4v4M12 8v4M8 12v4'),
  wirtschaft: WZ('M10 18V6M10 9c-3 0-4-2-4-4 3 0 4 2 4 4zM10 9c3 0 4-2 4-4-3 0-4 2-4 4zM10 13c-3 0-4-2-4-4 3 0 4 2 4 4zM10 13c3 0 4-2 4-4-3 0-4 2-4 4z'),
  licht: WZ('M10 3v2M4 6l1.5 1.5M16 6l-1.5 1.5M7 11a3 3 0 1 1 6 0c0 1.5-1 2-1 3.5H8c0-1.5-1-2-1-3.5zM8 17h4'),
  runen: WZ('M7 3v14M7 6l6-3M7 10l6 3M13 13v4'),
  alchemie: WZ('M8 3h4M9 3v5l-5 8a1.3 1.3 0 0 0 1 2h10a1.3 1.3 0 0 0 1-2l-5-8V3M6 13h8')
};
/** Gebäude, das zur Skizze einer Erfindung gezeichnet wird: das erste, das sie freischaltet, sonst eines aus ihrem Wissensgebiet */
function erfGebaeude(id: ErfId): GebTyp {
  // eigens gewählte Bilder für Erfindungen ohne eigenes Gebäude oder mit unscheinbarem (Sprengfalle wäre nur ein flacher Block)
  const EIGEN: Partial<Record<ErfId, GebTyp>> = { sprengpulver: 'feuertopf', glutkern: 'kanone', sternenstaub: 'blitzspule' };
  if (EIGEN[id]) return EIGEN[id]!;
  const frei = (Object.keys(GEBAEUDE) as GebTyp[]).find((g) => GEBAEUDE[g].braucht === id && !GEBAEUDE[g].volk);
  if (frei) return frei;
  const ERSATZ: Record<Wissen, GebTyp> = { krieg: 'wachturm', bau: 'tor', wirtschaft: 'hof', licht: 'leuchtfeuer', runen: 'werkstatt', alchemie: 'feuertopf' };
  return ERSATZ[ERFINDUNGEN[id].wissen];
}
/** große Erfinderskizze (bei Schlüssel- und geheimen Erfindungen, im Rezeptbuch erneut) */
function zeigeSkizze(id: ErfId): void {
  const e = ERFINDUNGEN[id], g = erfGebaeude(id), el = $('skizze');
  const zut = Object.entries(e.zutaten).map(([b, n]) => `<span><i class="${b}"></i>${n} ${t(BAUSTEIN_NAME[b as Baustein])}</span>`).join('') + `<span><i class="kristall"></i>${e.kristall} ${t('Kristall')}</span>`;
  const za = e.zeitalter || e.ab;
  el.innerHTML = `<div class="sk-blatt sk-papier" role="dialog" aria-label="${t(e.name)}">
    <div class="sk-kopf"><div><h2>${t(e.name)}</h2><p>${e.zeitalter ? t('Erfindung des Zeitalters {a}', { a: t(ZA_NAMEN[e.zeitalter]) }) : t('Geheimes Rezept')}</p></div><span class="sk-siegel">${['', 'I', 'II', 'III', 'IV', 'V'][za]}</span></div>
    <div class="sk-mitte">${skizze(g, 620, 360, 1, spiel?.volk || '')}
      <div class="sk-notizen">${spiegelNotiz(t(GEBAEUDE[g].kurz))}${spiegelNotiz(t(e.wirkung))}</div></div>
    <div class="sk-fuss"><div class="sk-zut"><b>${t('Bausteine für das Werk')}</b>${zut}</div><p>${t(e.wirkung)}</p></div>
    <button type="button" class="knopf haupt" id="skizze-zu">${t('Weiter')}</button></div>`;
  el.hidden = false; klang.spiele('glocke', 0.6);
  $('skizze-zu').onclick = () => { el.hidden = true; };
}
function baumZeichnen(neu = false): void {
  const s = spiel; if (!s || $('baum').hidden) return;
  $('baum-za').textContent = `${t('Zeitalter {a} · {b} · {c} von {d} erfunden', { a: s.zeitalter(), b: t(s.zeitalterName()), c: s.erfindungen.size, d: Object.keys(ERFINDUNGEN).length })}`;
  $('baum-bst').innerHTML = (Object.keys(BAUSTEIN_NAME) as Baustein[]).map((b) => `<span><i class="${b}"></i>${t(BAUSTEIN_NAME[b])} ${s.bausteine[b]}</span>`).join('') + `<span><i class="kristall"></i>${t('Kristall {a}', { a: Math.floor(s.res.kristall) })}</span>`;
  document.querySelectorAll<HTMLButtonElement>('[data-reiter]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.reiter === baumReiter)));
  let html = '';
  if (baumReiter === 'baum') {
    const z = s.zeitalter(); if (!baumZa) baumZa = z;
    const kompakt = document.body.classList.contains('kompakt'); // auf dem Handy alle Zeitalter auf einer Seite
    const aus = (a: number) => (!kompakt && a !== baumZa ? ' z-aus' : '');
    $('baum-za-reiter').innerHTML = [1, 2, 3, 4, 5].map((a) => `<button type="button" data-za="${a}" aria-pressed="${a === baumZa}">${a}</button>`).join('');
    $('baum-za-reiter').querySelectorAll<HTMLButtonElement>('[data-za]').forEach((b) => { b.onclick = () => { baumZa = Number(b.dataset.za); baumZeichnen(true); }; });
    const alle = Object.keys(ERFINDUNGEN) as ErfId[];
    html = `<div class="baum-gitter"><div></div>${[1, 2, 3, 4, 5].map((a) => {
      const im = alle.filter((i) => ERFINDUNGEN[i].ab === a), fertig = im.filter((i) => s.erfindungen.has(i)).length;
      return `<div class="zkopf za${a}${aus(a)} ${a === z ? 'jetzt' : a > z ? 'zu' : ''}"><span class="za-nr">${['', 'I', 'II', 'III', 'IV', 'V'][a]}</span>${t(ZA_NAMEN[a])}<small>${a < z ? t('erreicht') : a === z ? t('jetziges Zeitalter') : t('noch verschlossen')} · ${fertig}/${im.length}</small><i class="za-balken"><i style="width:${Math.round((fertig / Math.max(1, im.length)) * 100)}%"></i></i></div>`;
    }).join('')}`;
    for (const w of Object.keys(WISSEN_NAME) as Wissen[]) {
      html += `<div class="wkopf" title="${t(WISSEN_NAME[w])}">${WISSEN_ZEICHEN[w]}<span>${t(WISSEN_NAME[w])}</span></div>`;
      for (const a of [1, 2, 3, 4, 5]) {
        const ids = (Object.keys(ERFINDUNGEN) as ErfId[]).filter((i) => ERFINDUNGEN[i].wissen === w && ERFINDUNGEN[i].ab === a);
        html += `<div class="zelle za${a}${aus(a)}">${ids.map((id) => {
          const e = ERFINDUNGEN[id], st = erfStatus(id);
          if (st === 'geheim') return `<button type="button" class="ekarte geheim" data-erf="${id}" aria-pressed="${baumWahl === id}"><b>???</b><span>${t('geheimes Rezept')}</span></button>`;
          const zut = Object.entries(e.zutaten).map(([b, n]) => `<span class="${st !== 'fertig' && s.bausteine[b as Baustein] < (n as number) ? 'fehlt' : ''}"><i class="${b}"></i>${n}</span>`).join('') + `<span class="${st !== 'fertig' && s.res.kristall < s.erfKristall(id) ? 'fehlt' : ''}"><i class="kristall"></i>${s.erfKristall(id)}</span>`;
          const zeichen = st === 'fertig' ? '<em class="e-zeichen fertig" aria-label="erfunden">✓</em>' : st === 'zu' ? `<em class="e-zeichen zu" aria-hidden="true">${SCHLOSS}</em>` : '';
          return `<button type="button" class="ekarte ${st} ${e.zeitalter ? 'schluessel' : ''}" data-erf="${id}" aria-pressed="${baumWahl === id}"><b>${e.zeitalter ? '<span class="raute" aria-hidden="true"></span>' : ''}${t(e.name)}${zeichen}</b><span class="zut">${zut}</span></button>`;
        }).join('')}</div>`;
      }
    }
    html += '</div>';
  } else if (baumReiter === 'buch') {
    const LN = { fern: t('Fernkampf'), flaeche: t('Fläche'), licht: t('Licht') };
    const LINIE: Record<'fern' | 'flaeche' | 'licht', GebTyp> = { fern: 'wachturm', flaeche: 'feuertopf', licht: 'leuchtfeuer' };
    const klein = (typ: GebTyp, zu = false) => `<span class="sk-klein${zu ? ' sk-zu' : ''}">${skizze(typ, 120, 96, 3, spiel!.volk)}</span>`;
    const schluessel = (Object.keys(ERFINDUNGEN) as ErfId[]).filter((i) => ERFINDUNGEN[i].zeitalter);
    const geheim = (Object.keys(ERFINDUNGEN) as ErfId[]).filter((i) => ERFINDUNGEN[i].geheim), gefunden = geheim.filter((i) => s.erfindungen.has(i));
    html = `<div class="buch">
      <section class="buch-teil"><h3>${t('Verschmelzungen')}</h3><p>${t('Zwei benachbarte Türme lassen sich am Tag verschmelzen. Was einmal gelungen ist, bleibt hier vermerkt.')}</p>
        <div class="buch-gitter">${VERSCHMELZUNGEN.map((v) => { const bek = s.entdeckt.has(v.ergebnis); return `<div class="rezept sk-papier${bek ? '' : ' unbekannt'}">
          <div class="rezept-formel">${klein(LINIE[v.a])}<b>+</b>${klein(LINIE[v.b])}<b>=</b>${klein(v.ergebnis, !bek)}</div>
          <div class="rezept-text"><small>${LN[v.a]} + ${LN[v.b]}</small><strong>${bek ? t(GEBAEUDE[v.ergebnis].name) : t('Noch nicht entdeckt')}</strong><span>${bek ? t(GEBAEUDE[v.ergebnis].kurz) : t('Stelle zwei solche Türme nebeneinander und probiere es aus.')}</span></div></div>`; }).join('')}</div></section>
      <section class="buch-teil"><h3>${t('Skizzen der großen Erfindungen')}</h3><p>${t('Jede Schlüsselerfindung öffnet ein Zeitalter. Ist sie gelungen, liegt hier ihre Skizze.')}</p>
        <div class="buch-galerie">${schluessel.map((id) => { const e = ERFINDUNGEN[id], da = s.erfindungen.has(id), g = erfGebaeude(id); return `<button type="button" class="galerie sk-papier${da ? '' : ' unbekannt'}" ${da ? `data-skizze="${id}"` : 'disabled'}>${klein(g, !da)}<strong>${t(e.name)}</strong><small>${t(ZA_NAMEN[e.zeitalter!])}</small></button>`; }).join('')}</div></section>
      <section class="buch-teil"><h3>${t('Geheime Rezepte')}</h3><p>${gefunden.length ? t('{a} von {b} gefunden.', { a: gefunden.length, b: geheim.length }) : t('Noch keines gefunden. Geheime Rezepte zeigen sich, wenn die richtigen Bausteine beisammen sind.')}</p>
        <div class="buch-liste">${gefunden.map((id) => `<div class="zeile sk-papier"><b>${t(ERFINDUNGEN[id].name)}</b><span>${t(ERFINDUNGEN[id].wirkung)}</span></div>`).join('')}${geheim.length - gefunden.length ? `<div class="zeile leer sk-papier"><b>???</b><span>${t('{a} weitere warten noch.', { a: geheim.length - gefunden.length })}</span></div>` : ''}</div></section>
    </div>`;
  } else {
    const alleG = Object.keys(GEGNER) as (keyof typeof GEGNER)[];
    html = `<div class="beute">
      <section class="beute-links"><h3>${t('Bausteine')}</h3><p>${t('Bausteine gibt es nur als Beute besiegter Wesen. Verborgene Schattenwölfe brauchen Licht, Drachlinge treffen nur Pfeile und Blitze.')}</p>
        ${(Object.keys(BAUSTEIN_NAME) as Baustein[]).map((bs) => `<div class="bst-karte sk-papier"><i class="${bs} bst-raute"></i><div><strong>${t(BAUSTEIN_NAME[bs])}</strong><small>${t('Vorrat: {a}', { a: s.bausteine[bs] })}</small>
          <div class="chips">${alleG.filter((gt) => GEGNER[gt].beute.some(([x]) => x === bs)).map((gt) => { const bt = GEGNER[gt].beute.find(([x]) => x === bs)!; return `<span class="chip">${t(GEGNER[gt].name)} ${Math.round(bt[1] * 100)} %${bt[2] && bt[2] > 1 ? ` ×${bt[2]}` : ''}</span>`; }).join('')}</div></div></div>`).join('')}
      </section>
      <section class="beute-rechts"><h3>${t('Die Wesen der Wildnis')}</h3>
        <div class="wesen-gitter">${alleG.map((gt) => { const G = GEGNER[gt]; return `<div class="wesen-karte sk-papier"><span class="wesen-bild">${wesenSkizze(gt, 96, 72, gt === 'rissfuerst' ? 2 : 1)}</span><strong>${t(G.name)}</strong><div class="chips">${G.flug ? `<span class="chip blau">${t('fliegt')}</span>` : ''}${G.verborgen ? `<span class="chip lila">${t('verborgen')}</span>` : ''}${G.boss ? `<span class="chip rot">${t('Anführer')}</span>` : ''}</div><span>${t(G.kurz)}</span><div class="chips">${G.beute.map(([b, w]) => `<span class="chip"><i class="${b}"></i>${Math.round(w * 100)} %</span>`).join('')}</div></div>`; }).join('')}</div>
      </section>
    </div>`;
  }
  if (neu || html !== baumHtmlAlt) {
    baumHtmlAlt = html; $('baum-inhalt').innerHTML = html;
    $('baum-inhalt').querySelectorAll<HTMLButtonElement>('[data-erf]').forEach((b) => { b.onclick = () => { baumWahl = b.dataset.erf as ErfId; baumZeichnen(); }; });
    $('baum-inhalt').querySelectorAll<HTMLButtonElement>('[data-skizze]').forEach((b) => { b.onclick = () => zeigeSkizze(b.dataset.skizze as ErfId); });
  }
  // Einzelheiten der gewählten Erfindung
  const d = $('baum-detail');
  if (!baumWahl || baumReiter !== 'baum') { d.hidden = true; return; }
  const e = ERFINDUNGEN[baumWahl], st = erfStatus(baumWahl);
  const grund = st === 'fertig' ? '' : st === 'geheim' ? t('Ein geheimes Rezept. Es zeigt sich, sobald die richtigen Bausteine beisammen sind.') : s.vorwissenFehlt(baumWahl) || (st === 'fehlt' ? t('Es fehlen noch Bausteine oder Kristall.') : '');
  const dhtml = `${st === 'geheim' ? '' : `<div class="detail-skizze sk-papier">${skizze(erfGebaeude(baumWahl), 300, 150, 2, s.volk)}</div>`}<h3>${st === 'geheim' ? '???' : t(e.name)}</h3><div class="baum-za">${t(WISSEN_NAME[e.wissen])} · ${t(ZA_NAMEN[e.ab])}${e.zeitalter ? ` · ${t('Schlüssel zu {a}', { a: t(ZA_NAMEN[e.zeitalter]) })}` : ''}</div>${st === 'geheim' ? '' : `<p>${t(e.wirkung)}</p>`}${grund ? `<p class="grund">${grund}</p>` : ''}${st === 'fertig' ? '<p>Erfunden.</p>' : st === 'geheim' ? '' : `<button type="button" class="aktion" id="erfinden" ${st === 'kann' ? '' : 'disabled'}>${t('Erfinden')}</button>`}`;
  // Karte auf die Seite gegenüber der gewählten Erfindung legen, damit sie den Baum an dieser Stelle nicht verdeckt
  { const knopf = $('baum-inhalt').querySelector<HTMLElement>(`[data-erf="${baumWahl}"]`), r = knopf?.getBoundingClientRect(); d.classList.toggle('links', !!r && r.left + r.width / 2 > window.innerWidth / 2); }
  if (d.dataset.html !== dhtml || d.hidden) {
    d.dataset.html = dhtml; d.innerHTML = `<button class="baum-detail-zu" id="baum-detail-zu" title="${t('Schließen')}">×</button>` + dhtml; d.hidden = false;
    $('baum-detail-zu').onclick = () => { baumWahl = null; d.hidden = true; baumZeichnen(true); };
    const k = document.getElementById('erfinden'); if (k) k.onclick = () => { const id = baumWahl!; if (befehl({ art: 'erfinden', erf: id })) { klang.spiele('glocke', 0.8); baumZeichnen(true); leisteAktualisieren(); if (ERFINDUNGEN[id].zeitalter || ERFINDUNGEN[id].geheim) zeigeSkizze(id); } };
  }
}
document.querySelectorAll<HTMLButtonElement>('[data-reiter]').forEach((b) => { b.onclick = () => { baumReiter = b.dataset.reiter as typeof baumReiter; baumZeichnen(true); }; });
$('baum-zu').onclick = baumZu;

// ================= Meldungen =================
function melde(text: string, ton: 'gut' | 'schlecht' | 'info' = 'info'): void {
  const box = $('meldungen');
  // gleiche Meldung kurz hintereinander: nur zählen statt doppelt zeigen
  const alt = [...box.children].find((c) => (c as HTMLElement).dataset.text === text && !c.classList.contains('aus')) as HTMLElement | undefined;
  if (alt) { const n = Number(alt.dataset.n || 1) + 1; alt.dataset.n = String(n); alt.textContent = `${text} (×${n})`; return; }
  const m = document.createElement('div'); m.dataset.text = text;
  m.className = `${t('meldung tafel {a}', { a: ton })}`; m.textContent = text; box.prepend(m);
  while (box.children.length > 4) box.lastElementChild!.remove();
  setTimeout(() => m.classList.add('aus'), 4800); setTimeout(() => m.remove(), 5500);
}

// ================= Tempo =================
function setzeTempo(t: number): void { tempo = t; document.querySelectorAll<HTMLButtonElement>('[data-tempo]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.tempo) === t))); }
document.querySelectorAll<HTMLButtonElement>('[data-tempo]').forEach((b) => { b.onclick = () => setzeTempo(Number(b.dataset.tempo)); });

// ================= Zeiger: Boden treffen, bauen, wählen, Späher =================
const ray = new THREE.Raycaster();
function bodenPunkt(cx: number, cy: number): THREE.Vector3 | null {
  ray.setFromCamera(new THREE.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1), camera);
  const o = ray.ray.origin, d = ray.ray.direction; if (d.y >= -0.01) return null;
  let t = Math.max(0, (o.y - 40) / -d.y); const p = new THREE.Vector3();
  for (let i = 0; i < 3000; i++, t += 0.5) {
    p.copy(o).addScaledVector(d, t);
    if (Math.abs(p.x) > WR || Math.abs(p.z) > WR) { if (p.y < 0) return null; continue; }
    const h = hoehe(p.x, p.z); if (p.y <= h) return p;
    if (p.y < -30) return null;
  }
  return null;
}
function ecke(typ: GebTyp, p: THREE.Vector3): [number, number] { const d = GEBAEUDE[typ]; return [Math.round(p.x - d.w / 2), Math.round(p.z - d.d / 2)]; }
function linie(a: [number, number], b: [number, number]): [number, number][] {
  const dx = b[0] - a[0], dz = b[1] - a[1], n = Math.max(Math.abs(dx), Math.abs(dz)), out: [number, number][] = [];
  for (let i = 0; i <= n; i++) out.push([Math.round(a[0] + (dx * i) / (n || 1)), Math.round(a[1] + (dz * i) / (n || 1))]);
  return out;
}
let unten: { x: number; y: number; t: number; mauer?: [number, number]; ebene?: [number, number] } | null = null;
let mauerZiel: [number, number] | null = null;
let rechts: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => { if (e.button === 2) rechts = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); if (werkzeug && rechts && Math.hypot(e.clientX - rechts.x, e.clientY - rechts.y) < 6) werkzeugSetzen(null); });
let langDruck = 0;
canvas.addEventListener('pointerdown', (e) => {
  unten = { x: e.clientX, y: e.clientY, t: performance.now() };
  // langer Druck mit dem Finger öffnet das Gebäude (auch wenn die Karte verschoben würde)
  if (e.pointerType === 'touch' && !werkzeug) { clearTimeout(langDruck); const u0 = unten; langDruck = window.setTimeout(() => { if (unten !== u0 || !spiel) return; const p = bodenPunkt(u0.x, u0.y); if (p) { const g = spiel.gebAn(p.x, p.z); if (g) { waehle(g); navigator.vibrate?.(15); unten = null; } } }, 520); }
  if (mitteModus()) return; // Finger: Wischen verschiebt die Karte unter dem Gebäude
  if (e.button === 0 && werkzeug?.art === 'bau' && GEBAEUDE[werkzeug.typ].w === 1) {
    const p = bodenPunkt(e.clientX, e.clientY); if (p) { unten.mauer = [Math.floor(p.x), Math.floor(p.z)]; controls.enabled = false; }
  }
  if (e.button === 0 && werkzeug?.art === 'ebnen') { const p = bodenPunkt(e.clientX, e.clientY); if (p) { unten.ebene = [Math.floor(p.x), Math.floor(p.z)]; mauerZiel = unten.ebene; controls.enabled = false; } }
});
canvas.addEventListener('pointermove', (e) => {
  if (mitteModus()) return;
  if (spiel && werkzeug?.art === 'ebnen') {
    const p = bodenPunkt(e.clientX, e.clientY); if (!p) return;
    const a: [number, number] = unten?.ebene || [Math.floor(p.x), Math.floor(p.z)], b: [number, number] = [Math.floor(p.x), Math.floor(p.z)];
    if (unten?.ebene) mauerZiel = b;
    const pr = spiel.ebnenPruefen(a[0], a[1], b[0], b[1]);
    obj?.zeigeFlaeche(a[0], a[1], b[0], b[1], pr.ziel + 1, pr.ok);
    zeigeTipp(`<b>${t('Ebnen')}</b> · ${t('{a} × {b} Blöcke auf Höhe {c}{d}{e}', { a: Math.abs(b[0] - a[0]) + 1, b: Math.abs(b[1] - a[1]) + 1, c: pr.ziel, d: pr.stein ? ` · ${t('{a} Stein', { a: pr.stein })}` : '', e: !pr.ok ? `<br><span class="grund">${pr.grund}</span>` : '' })}`);
    return;
  }
  if (!spiel || !werkzeug || werkzeug.art !== 'bau') return;
  const p = bodenPunkt(e.clientX, e.clientY); if (!p) { obj?.zeigeVorschau(null); return; }
  const typ = werkzeug.typ, [x0, z0] = GEBAEUDE[typ].w === 1 ? [Math.floor(p.x), Math.floor(p.z)] : ecke(typ, p);
  const pr = spiel.pruefe(typ, x0, z0), bezahlbar = spiel.kannBezahlen(spiel.kostenFuer(typ));
  obj?.zeigeVorschau(typ, x0, z0, pr.ok && bezahlbar, pr.ok ? pr.y : hoehe(x0 + 0.5, z0 + 0.5));
  if (unten?.mauer) { mauerZiel = [x0, z0]; const zug = linie(unten.mauer, mauerZiel);
    // Verlauf der Mauer auf dem Boden zeigen
    obj?.zeigeLinie(zug.map(([x, z]) => { const q = spiel!.pruefe(typ, x, z); return [x, q.ok ? q.y : hoehe(x + 0.5, z + 0.5), z, q.ok] as [number, number, number, boolean]; }));
  } else obj?.zeigeLinie(null);
  if (unten?.mauer) { const n = linie(unten.mauer, mauerZiel!).length; zeigeTipp(`<b>${t(GEBAEUDE[typ].name)}</b> · ${t('{a} Blöcke · {b}', { a: n, b: kostenHtml(Object.fromEntries(Object.entries(GEBAEUDE[typ].kosten).map(([k, v]) => [k, (v as number) * n]))) })}`); }
  else zeigeTipp(`<b>${t(GEBAEUDE[typ].name)}</b> · ${kostenHtml(spiel.kostenFuer(typ))}${!pr.ok ? `<br><span class="grund">${pr.grund}</span>` : !bezahlbar ? t('<br><span class="grund">Nicht genug Rohstoffe.</span>') : ''}`);
});
canvas.addEventListener('pointerup', (e) => {
  const u = unten; unten = null; controls.enabled = true;
  if (!u || !spiel || e.button !== 0) return;
  if (u.ebene && mauerZiel) { if (befehl({ art: 'ebnen', x0: u.ebene[0], z0: u.ebene[1], x1: mauerZiel[0], z1: mauerZiel[1] })) klang.spiele('hieb_stein'); mauerZiel = null; return; }
  if (u.mauer && mauerZiel) {
    const typ = werkzeug?.art === 'bau' ? werkzeug.typ : 'mauer';
    let n = 0; for (const [x, z] of linie(u.mauer, mauerZiel)) if (befehl({ art: 'bauen', typ, x, z, still: true })) n++;
    if (!n) melde(`${t('Hier lässt sich {a} nicht bauen.', { a: t(GEBAEUDE[typ].name) })}`, 'schlecht'); else if (!e.shiftKey) werkzeugSetzen(null);
    mauerZiel = null; obj?.zeigeLinie(null); return;
  }
  if (Math.hypot(e.clientX - u.x, e.clientY - u.y) > 6 || performance.now() - u.t > 600) return;
  const p = bodenPunkt(e.clientX, e.clientY); if (!p) return;
  if (mitteModus()) { // Tipp holt die Stelle in die Bildmitte, gebaut wird erst mit ✓
    const m = bodenPunkt(innerWidth / 2, innerHeight / 2); if (m) { const d = new THREE.Vector3(p.x - m.x, 0, p.z - m.z); controls.target.add(d); camera.position.add(d); controls.update(); }
    return;
  }
  if (werkzeug?.art === 'bau') { const [x0, z0] = GEBAEUDE[werkzeug.typ].w === 1 ? [Math.floor(p.x), Math.floor(p.z)] : ecke(werkzeug.typ, p); if (befehl({ art: 'bauen', typ: werkzeug.typ, x: x0, z: z0 }) && !e.shiftKey) werkzeugSetzen(null); return; }
  if (werkzeug?.art === 'spaeher') { if (spiel.erkundetAn(p.x, p.z)) melde(t('Hier ist schon erkundet. Klick in den Nebel.'), 'info'); else if (befehl({ art: 'spaeher', x: p.x, z: p.z })) { spaeherGeschickt = true; werkzeugSetzen(null); } return; }
  if (werkzeug?.art === 'feuerregen') { if (befehl({ art: 'faehigkeit', name: 'feuerregen', x: p.x, z: p.z })) klang.spiele('horn', 0.6); werkzeugSetzen(null); return; }
  const g = spiel.gebAn(p.x, p.z);
  const wer = !g && !werkzeug ? bewohnerAn(p.x, p.z) : null;
  if (wer) { zeigeTipp(wer); if (!document.body.classList.contains('kompakt')) setTimeout(() => { if (!werkzeug) zeigeTipp(null); }, 2500); return; }
  if (!g) { const ru = spiel.ruineAn(p.x, p.z); if (ru) { waehle(null); ruineGew = ru; panelArt = 'ruine'; $('panel').dataset.html = ''; panelRuine(); return; } }
  if (!g && document.body.classList.contains('kompakt')) { // Tipp ins Leere: alles Offene weg, Blick frei
    gruppeZeigen(null); schliessePanel(); zeigeTipp(null); document.querySelector('.oben-links')!.classList.remove('offen');
    if (einfuehrungSchritt >= 0) { einfZu = true; einfuehrung(); }
  }
  waehle(g || null);
});

// ================= Bewohner mit Namen =================
// Sechs Bewohner tragen Namen und eine farbige Mütze. Wer welche Arbeit macht, wechselt mit jeder Partie und jedem Tag.
const BEWOHNER = ['Lara', 'Marie', 'Tom', 'Ben', 'Luana', 'Leo'];
const MUETZEN = ['#c94a3a', '#3f78c9', '#d9a92e', '#3f9a62', '#a35ac9', '#e07a2a'];
/** markiert Texte für die Übersetzung (übersetzt wird beim Anzeigen) */
const tx = (x: string) => x;
const TAETIGKEIT: Record<string, string> = { holz: tx('fällt Bäume'), stein: tx('bricht Stein'), kristall: tx('schürft Kristall'), nahrung: tx('sorgt für Essen'), erz: tx('gräbt Erz'), stahl: tx('schmiedet Stahl'), balken: tx('sägt Balken'), linsen: tx('schleift Linsen') };
const ERZAEHLT: Record<string, string[]> = {
  holz: [tx('{a} hat einen besonders großen Baum gefällt.'), tx('{a} hat beim Holzfällen ein Vogelnest gerettet.'), tx('{a} schleppt einen Stamm, so dick wie ein Fass.')],
  stein: [tx('{a} hat im Steinbruch eine glitzernde Ader gefunden.'), tx('{a} hat den schwersten Block des Tages gebrochen.')],
  kristall: [tx('{a} hat einen funkelnden Kristall entdeckt.'), tx('{a} sagt, die Kristalle summen heute leise.')],
  nahrung: [tx('{a} bringt frisches Essen in die Feste.'), tx('{a} hat die erste reife Ernte eingebracht.')],
  erz: [tx('{a} singt beim Erzgraben so laut, dass man es bis zur Burg hört.'), tx('{a} hat ein großes Stück Eisenerz ausgegraben.')],
  stahl: [tx('{a} hat neue Klingen geschmiedet.'), tx('{a} lässt den Amboss klingen.')],
  balken: [tx('{a} hat Balken für die Mauern gesägt.')],
  linsen: [tx('{a} poliert die Linsen, bis sie glänzen.')]
};
const NACHT_ERZAEHLT = [tx('{a} hat in der Nacht die Fackeln am Tor gehütet.'), tx('{a} hat in der Nacht einen Schattenwolf entdeckt und Alarm gegeben.'), tx('{a} hat nach der Nacht die Verwundeten versorgt.'), tx('{a} hat die ganze Nacht Pfeile zu den Türmen getragen.')];
let bewohnerTag = -1, bewohnerUhr = 60 + Math.random() * 60;
const bewohner = new Map<number, number>(); // Arbeiter-ID → Index in BEWOHNER
function bewohnerVerteilen(s: Spiel): void {
  // je Partie (Weltcode) und Tag eine andere Reihenfolge; gleich für alle Geräte einer Partie
  let h = (s.seed ^ Math.imul(s.nacht + 1, 0x9e3779b1)) >>> 0; const zufall = () => { h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; return h / 4294967296; };
  const liste = [...s.arbeiter].sort((a, b) => a.id - b.id), aus: typeof liste = [];
  while (liste.length && aus.length < BEWOHNER.length) aus.push(liste.splice(Math.floor(zufall() * liste.length), 1)[0]);
  const reihe = BEWOHNER.map((_, i) => i).sort(() => zufall() - 0.5);
  bewohner.clear(); aus.forEach((a, i) => bewohner.set(a.id, reihe[i]));
  if (obj) { obj.benannt.clear(); for (const [id, i] of bewohner) obj.benannt.set(id, MUETZEN[i]); }
  bewohnerTag = s.nacht;
}
function bewohnerRes(s: Spiel, id: number): string | null {
  const a = s.arbeiter.find((x) => x.id === id); const g = a && s.gebaeude.find((o) => o.id === a.geb); if (!g) return null;
  return GEBAEUDE[g.typ].arbeit?.res ?? GEBAEUDE[g.typ].umwandeln?.nach ?? null;
}
function bewohnerSchritt(dt: number): void {
  const s = spiel; if (!s || imMenue || prolog) return;
  if (bewohnerTag !== s.nacht || [...bewohner.keys()].some((id) => !s.arbeiter.some((a) => a.id === id))) bewohnerVerteilen(s);
  if (s.phase !== 'tag' || dt <= 0) return;
  bewohnerUhr -= dt;
  if (bewohnerUhr > 0 || !bewohner.size) return;
  bewohnerUhr = 100 + Math.random() * 80; // gelegentlich, nicht ständig
  const ids = [...bewohner.keys()], id = ids[Math.floor(Math.random() * ids.length)], res = bewohnerRes(s, id), saetze = res && ERZAEHLT[res];
  if (saetze) melde(t(saetze[Math.floor(Math.random() * saetze.length)], { a: BEWOHNER[bewohner.get(id)!] }), 'info');
}
function bewohnerNacht(): void { // nach überstandener Nacht manchmal ein Satz über einen der sechs
  if (!bewohner.size || Math.random() < 0.4) return;
  const i = [...bewohner.values()][Math.floor(Math.random() * bewohner.size)];
  setTimeout(() => melde(t(NACHT_ERZAEHLT[Math.floor(Math.random() * NACHT_ERZAEHLT.length)], { a: BEWOHNER[i] }), 'gut'), 6000);
}
/** Bewohner mit Namen an dieser Stelle? (für Antippen und Klicken) */
function bewohnerAn(x: number, z: number): string | null {
  const s = spiel; if (!s) return null; let best: string | null = null, bd = 2.2;
  for (const [id, i] of bewohner) { const a = s.arbeiter.find((o) => o.id === id); if (!a || a.zustand === 'drin') continue; const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; const r = bewohnerRes(s, id); best = `<b style="color:${MUETZEN[i]}">${BEWOHNER[i]}</b>${r ? ` · ${t(TAETIGKEIT[r])}` : ''}`; } }
  return best;
}

// ================= Prolog: Erzähler, Text und Kamerafahrt =================
// Langfassung beim ersten neuen Spiel und über „Prolog“ im Menü, danach vor neuen Partien die Kurzfassung.
// Zeitgeber ist die Aufnahme; fehlt sie (blockiert, offline ohne Zwischenspeicher), läuft die Uhr allein weiter.
interface Prolog { art: 'lang' | 'kurz'; text: string[][]; zeiten: ProlZeiten | null; ton: HTMLAudioElement; t: number; laeuft: boolean; vonTon: boolean; ende: () => void; zuende: boolean;
  zielPos: THREE.Vector3; zielBlick: THREE.Vector3; absatz: number;
  /** die eigentliche Partie ruht, solange die Schau-Feste gezeigt wird */ echt: Spiel | null; schau: Spiel | null; menue: boolean; auftritt: number }
let prolog: Prolog | null = null;
function prologSprache(): ProlSprache { const s = sprache(); return (['de', 'en', 'fr', 'es'] as const).includes(s as ProlSprache) ? s as ProlSprache : 'en'; }
function prologStarten(art: 'lang' | 'kurz', danach: () => void = () => {}): void {
  prologBeenden(false);
  const sp = prologSprache();
  const ton = new Audio(`prolog/${sp}-${art}.mp3`); ton.preload = 'auto'; ton.volume = Math.min(1, 0.4 + einst.effekte * 0.8);
  const p: Prolog = { art, text: PROLOG[sp][art], zeiten: null, ton, t: 0, laeuft: true, vonTon: false, ende: danach, zuende: false,
    zielPos: camera.position.clone(), zielBlick: controls.target.clone(), absatz: -1, echt: null, schau: null, menue: imMenue, auftritt: -1 };
  prolog = p;
  // Bühne: eine ausgebaute, belebte Feste derselben Welt (Arbeiter, Bürger, Tiere), die dann in der Nacht angegriffen wird
  if (spiel && obj) {
    try {
      p.echt = spiel; const sch = schauFeste(spiel.code, spiel.volk);
      sch.aufdecken(RISSE[0].x, RISSE[0].z, 60); p.schau = sch;
      obj.ende(); spiel = sch; obj = neueObjekte(sch); lichtkarteSetzen(sch.lichtquellen()); welt?.nebelAktualisieren();
      imMenue = false;
    } catch (err) { console.error(err); }
  }
  fetch(`prolog/${sp}-${art}.json`).then((r) => r.json()).then((z: ProlZeiten) => { if (prolog === p) p.zeiten = z; }).catch(() => { /* Zeiten geschätzt */ });
  ton.play().then(() => { p.vonTon = true; }).catch(() => { p.vonTon = false; }); // im Klick gestartet, damit iOS es erlaubt
  ton.onended = () => { if (prolog === p) prologBeenden(true); };
  klang.setzeLautstaerke(einst.musik * 0.35, einst.effekte);
  const el = $('prolog'); el.innerHTML = `<div class="prolog-text" id="prolog-text"></div><button type="button" class="prolog-weiter" id="prolog-weiter">${t('Überspringen')} ›</button>`;
  el.hidden = false; el.classList.remove('aus'); document.body.classList.add('im-prolog');
  $('prolog-weiter').onclick = () => prologBeenden(true);
}
/** Zeiten je Zeile; ohne Datei grob geschätzt (Zeichen / 14 je Sekunde) */
function prologZeiten(p: Prolog): ProlZeiten {
  if (p.zeiten) return p.zeiten;
  let t = 0.8; const zeilen: [number, number][][] = [];
  for (const absatz of p.text) { zeilen.push(absatz.map((z) => { const von = t; t += z.length / 14; const bis = t; t += 0.35; return [von, bis] as [number, number]; })); t += 0.8; }
  return { dauer: t + 1, zeilen };
}
function prologBeenden(weiter: boolean): void {
  const p = prolog; if (!p) return;
  prolog = null; p.ton.pause(); p.ton.src = '';
  if (p.echt) { obj?.ende(); spiel = p.echt; obj = neueObjekte(p.echt); lichtkarteSetzen(p.echt.lichtquellen()); welt?.nebelAktualisieren(); imMenue = p.menue; }
  klang.setzeLautstaerke(einst.musik, einst.effekte);
  const el = $('prolog'); el.classList.add('aus'); setTimeout(() => { if (!prolog) { el.hidden = true; el.innerHTML = ''; } }, 900);
  document.body.classList.remove('im-prolog');
  if (!imMenue) { controls.target.copy(p.zielBlick); camera.position.copy(p.zielPos); controls.update(); anzeigeDunkel = 0.75; } // dann dämmert der Tag
  if (weiter) p.ende();
}
const sanft = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** je Bild: Zeit, Text, Kamera und Licht des Prologs. Gibt das gewünschte Dunkel (0 Tag … 1 Nacht) zurück */
function prologSchritt(dt: number): number {
  const p = prolog!; const z = prologZeiten(p);
  if (p.vonTon && !p.ton.paused) p.t = p.ton.currentTime; else if (!(enth.aktiv && enth.phase === 0)) p.t += dt;
  if (!p.vonTon && p.t > z.dauer) { prologBeenden(true); return 0; }
  // Text: aktueller Absatz, Zeilen erscheinen nacheinander
  let a = 0; for (let i = 0; i < z.zeilen.length; i++) if (z.zeilen[i][0][0] - 0.3 <= p.t) a = i;
  const el = document.getElementById('prolog-text');
  if (el) {
    if (a !== p.absatz) { p.absatz = a; el.innerHTML = p.text[a].map((zl, i) => `<div class="zeile${a === p.text.length - 1 && i === p.text[a].length - 1 ? ' schluss' : ''}">${zl}</div>`).join(''); }
    const kinder = el.children; for (let i = 0; i < kinder.length; i++) kinder[i].classList.toggle('an', z.zeilen[a][i][0] - 0.15 <= p.t);
    const absEnde = z.zeilen[a][z.zeilen[a].length - 1][1], naechster = z.zeilen[a + 1]?.[0][0];
    el.classList.toggle('weg', naechster !== undefined && p.t > absEnde + 0.25 && p.t < naechster - 0.3);
  }
  prologAuftritt(p, a);
  // Kamera: Absätze als Stationen zwischen Riss und Feste
  const R = new THREE.Vector3(RISSE[0].x, 4, RISSE[0].z), F = new THREE.Vector3(B.x + 0.5, 7, B.z + 16);
  const n = z.zeilen.length, stationen: { blick: THREE.Vector3; weg: THREE.Vector3 }[] = p.art === 'kurz'
    ? [{ blick: R.clone().lerp(F, 0.25), weg: new THREE.Vector3(-70, 85, 60) }, { blick: F.clone(), weg: p.zielPos.clone().sub(p.zielBlick) }]
    : [
      { blick: F.clone().add(new THREE.Vector3(-4, 0, -8)), weg: new THREE.Vector3(36, 40, 46) },      // stille Welt: Dorf am Tag, Menschen und Tiere
      { blick: R.clone(), weg: new THREE.Vector3(-60, 95, -70) },                                     // die Erde reißt auf
      { blick: R.clone().lerp(F, 0.25), weg: new THREE.Vector3(55, 45, 50) },                          // die Wildnis kriecht heraus
      { blick: R.clone().lerp(F, 0.65), weg: new THREE.Vector3(-95, 80, 60) },                         // die Völker bleiben
      { blick: F.clone(), weg: new THREE.Vector3(48, 34, -52) },                                       // sie bauen und erfinden
      { blick: F.clone().lerp(R, 0.35), weg: new THREE.Vector3(30, 150, 110) },                        // vierzig Nächte
      { blick: p.zielBlick.clone(), weg: p.zielPos.clone().sub(p.zielBlick) }                          // die Sonne sinkt: Ausgangsblick
    ];
  const start = (i: number) => (i < n ? z.zeilen[i][0][0] : z.dauer);
  let i = 0; while (i < stationen.length - 1 && p.t >= start(i + 1)) i++;
  // an jeder Station erst verweilen (ruhig kreisen), dann im letzten Drittel zur nächsten fliegen
  const j = Math.min(i + 1, stationen.length - 1), dauer = Math.max(0.1, start(j) - start(i)), halt = dauer * (i === 0 ? 0.75 : 0.6);
  const f = j === i ? 1 : sanft((p.t - start(i) - halt) / Math.max(0.1, dauer - halt));
  const blick = stationen[i].blick.clone().lerp(stationen[j].blick, f), weg = stationen[i].weg.clone().lerp(stationen[j].weg, f);
  const dreh = p.art === 'lang' && i < stationen.length - 1 ? p.t * 0.012 : 0; // langsames Kreisen
  weg.applyAxisAngle(new THREE.Vector3(0, 1, 0), dreh * (1 - (i === stationen.length - 2 ? f : 0)));
  controls.target.copy(blick); camera.position.copy(blick).add(weg); camera.lookAt(blick);
  // Licht: goldene Stille, dann Nacht, zuletzt Abendrot
  const dunkel = p.art === 'kurz' ? 0.85 - 0.6 * sanft(p.t / z.dauer) : a === 0 ? 0.15 + 0.85 * sanft((p.t - (z.zeilen[1]?.[0][0] ?? 9) + 2) / 2.5) : a >= n - 1 ? 0.55 : 1;
  return dunkel;
}
/** Die Wildnis greift an: Nacht einläuten und Wesen dort auftauchen lassen, wohin die Kamera gerade blickt */
function prologAuftritt(p: Prolog, a: number): void {
  const s = p.schau; if (!s || a === p.auftritt) return; p.auftritt = a;
  const R = { x: RISSE[0].x, z: RISSE[0].z }, F = { x: B.x, z: B.z + 14 };
  const bei = (f: number) => ({ x: R.x + (F.x - R.x) * f, z: R.z + (F.z - R.z) * f });
  const schar = (o: { x: number; z: number }, typen: [GegTyp, number][], streu = 9) => { for (const [typ, n] of typen) for (let i = 0; i < n; i++) { const w = i * 2.4 + typ.length, r = 2 + (i * 3.7) % streu; try { s.zeigeWesen(typ, o.x + Math.cos(w) * r, o.z + Math.sin(w) * r); } catch { /* Platz ungeeignet */ } } };
  const nacht = () => { if (s.phase === 'tag') s.befehl({ art: 'nacht' }); };
  if (p.art === 'kurz') {
    if (a === 0) { nacht(); schar(bei(0.55), [['moorwicht', 7], ['troll', 2], ['wolf', 3]]); schar(bei(0.75), [['drachling', 3]], 14); }
    return;
  }
  if (a === 1) { nacht(); schar(bei(0.12), [['moorwicht', 5], ['wolf', 2]]); }
  if (a === 2) { schar(bei(0.28), [['moorwicht', 8], ['troll', 2], ['wolf', 4]]); schar(bei(0.4), [['drachling', 3], ['rochen', 1]], 14); }
  if (a === 3) { schar(bei(0.6), [['moorwicht', 6], ['troll', 2], ['wolf', 2]]); schar(bei(0.8), [['drachling', 2]], 14); }
  if (a === 4) schar(bei(0.72), [['troll', 2], ['moorwicht', 6], ['drachling', 2]]);
  if (a === 5) { schar(bei(0.5), [['moorwicht', 8], ['troll', 3], ['wolf', 3]], 14); schar(bei(0.7), [['drachling', 4], ['rochen', 1]], 18); }
}
addEventListener('keydown', (e) => { if (prolog && (e.key === 'Escape' || e.key === 'Enter')) { e.preventDefault(); e.stopPropagation(); prologBeenden(true); } }, true);

// ================= Platzieren über die Bildmitte (Finger) =================
// Mit dem Finger gibt es keinen Mauszeiger: Das Gebäude steht als Vorschau in der Bildmitte, Wischen verschiebt die Karte darunter,
// gebaut wird mit ✓. Mauern, Dornenfelder, Ölgräben und Ebnen: erstes ✓ setzt den Anfang, zweites ✓ baut.
let fingerZuletzt = matchMedia('(pointer: coarse)').matches, mitteStart: [number, number] | null = null, mitteLetzt = '';
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') fingerZuletzt = true; else if (e.pointerType === 'mouse') fingerZuletzt = false; }, true);
const LINIE = new Set<GebTyp>(['mauer', 'dornenfeld', 'oelgraben']);
function mitteModus(): boolean { return !!werkzeug && (werkzeug.art === 'bau' || werkzeug.art === 'ebnen') && fingerZuletzt && !document.body.classList.contains('pad') && !imMenue; }
function mitteZiel(): [number, number] | null {
  const p = bodenPunkt(innerWidth / 2, innerHeight / 2); if (!p || !werkzeug) return null;
  return werkzeug.art === 'bau' && GEBAEUDE[werkzeug.typ].w > 1 ? ecke(werkzeug.typ, p) : [Math.floor(p.x), Math.floor(p.z)];
}
function mitteSchritt(): void {
  const an = mitteModus(), el = $('platz'); document.body.classList.toggle('mitte', an);
  if (!an || !spiel || !werkzeug) { el.hidden = true; mitteStart = null; mitteLetzt = ''; return; }
  el.hidden = false;
  const z = mitteZiel(); if (!z) return;
  const w = werkzeug, schluessel = `${w.art}:${w.art === 'bau' ? w.typ : ''}:${z}:${mitteStart}:${Math.floor(spiel.takt / 10)}`;
  if (schluessel === mitteLetzt) return; mitteLetzt = schluessel;
  const ok = $('platz-ok'); let geht = true;
  if (w.art === 'ebnen') {
    const a = mitteStart || z, pr = spiel.ebnenPruefen(a[0], a[1], z[0], z[1]); geht = pr.ok || !mitteStart;
    obj?.zeigeFlaeche(a[0], a[1], z[0], z[1], pr.ziel + 1, pr.ok);
    zeigeTipp(mitteStart ? `<b>${t('Ebnen')}</b> · ${t('{a} × {b} Blöcke auf Höhe {c}{d}{e}', { a: Math.abs(z[0] - a[0]) + 1, b: Math.abs(z[1] - a[1]) + 1, c: pr.ziel, d: pr.stein ? ` · ${t('{a} Stein', { a: pr.stein })}` : '', e: !pr.ok && pr.grund ? `<br><span class="grund">${pr.grund}</span>` : '' })}` : `<b>${t('Ebnen')}</b> · ${t('Erste Ecke in die Mitte schieben, dann ✓.')}`);
    ok.textContent = mitteStart ? `✓ ${t('Ebnen')}` : `✓ ${t('Ecke setzen')}`;
  } else {
    if (w.art !== 'bau') return;
    const typ = w.typ, pr = spiel.pruefe(typ, z[0], z[1]), bezahlbar = spiel.kannBezahlen(spiel.kostenFuer(typ));
    geht = pr.ok && bezahlbar;
    obj?.zeigeVorschau(typ, z[0], z[1], geht, pr.ok ? pr.y : hoehe(z[0] + 0.5, z[1] + 0.5));
    const linieAn = LINIE.has(typ);
    if (linieAn && mitteStart) {
      const zug = linie(mitteStart, z);
      obj?.zeigeLinie(zug.map(([x, zz]) => { const q = spiel!.pruefe(typ, x, zz); return [x, q.ok ? q.y : hoehe(x + 0.5, zz + 0.5), zz, q.ok] as [number, number, number, boolean]; }));
      geht = zug.some(([x, zz]) => spiel!.pruefe(typ, x, zz).ok);
      zeigeTipp(`<b>${t(GEBAEUDE[typ].name)}</b> · ${t('{a} Blöcke · {b}', { a: zug.length, b: kostenHtml(Object.fromEntries(Object.entries(GEBAEUDE[typ].kosten).map(([k, v]) => [k, (v as number) * zug.length]))) })}`);
    } else {
      obj?.zeigeLinie(null);
      zeigeTipp(`<b>${t(GEBAEUDE[typ].name)}</b> · ${kostenHtml(spiel.kostenFuer(typ))}${!pr.ok ? `<br><span class="grund">${pr.grund}</span>` : !bezahlbar ? t('<br><span class="grund">Nicht genug Rohstoffe.</span>') : ''}`);
    }
    ok.textContent = linieAn && !mitteStart ? `✓ ${t('Anfang setzen')}` : `✓ ${t('Bauen')}`;
    if (linieAn && !mitteStart) geht = pr.ok;
  }
  ok.classList.toggle('geht-nicht', !geht);
}
function mitteBauen(): void {
  const z = mitteZiel(); if (!z || !spiel || !werkzeug) return;
  const nein = () => navigator.vibrate?.(40);
  mitteLetzt = '';
  if (werkzeug.art === 'ebnen') {
    if (!mitteStart) { mitteStart = z; return; }
    if (befehl({ art: 'ebnen', x0: mitteStart[0], z0: mitteStart[1], x1: z[0], z1: z[1] })) { klang.spiele('hieb_stein'); werkzeugSetzen(null); } else nein();
    mitteStart = null; return;
  }
  if (werkzeug.art !== 'bau') return;
  const typ = werkzeug.typ;
  if (LINIE.has(typ)) {
    if (!mitteStart) { if (spiel.pruefe(typ, z[0], z[1]).ok) mitteStart = z; else { melde(spiel.pruefe(typ, z[0], z[1]).grund || t('Hier lässt sich {a} nicht bauen.', { a: t(GEBAEUDE[typ].name) }), 'schlecht'); nein(); } return; }
    let n = 0; for (const [x, zz] of linie(mitteStart, z)) if (befehl({ art: 'bauen', typ, x, z: zz, still: true })) n++;
    mitteStart = null; obj?.zeigeLinie(null);
    if (n) { klang.spiele('bau', 0.8); werkzeugSetzen(null); } else { melde(t('Hier lässt sich {a} nicht bauen.', { a: t(GEBAEUDE[typ].name) }), 'schlecht'); nein(); }
    return;
  }
  if (befehl({ art: 'bauen', typ, x: z[0], z: z[1] })) werkzeugSetzen(null); else nein();
}
$('platz-ok').onclick = mitteBauen;
$('platz-ab').onclick = () => { if (mitteStart) { mitteStart = null; mitteLetzt = ''; obj?.zeigeLinie(null); } else werkzeugSetzen(null); };

// ================= Tastatur =================
const tasten = new Set<string>();
addEventListener('keydown', (e) => {
  if (!spiel || imMenue || (e.target as HTMLElement).tagName === 'INPUT') return;
  const k = e.key.toLowerCase(); tasten.add(k);
  const typ = BAULEISTE.find((t) => GEBAEUDE[t].taste?.toLowerCase() === k);
  if (typ) werkzeugSetzen(werkzeug?.art === 'bau' && werkzeug.typ === typ ? null : { art: 'bau', typ });
  if (berichtPause && (k === 'enter' || k === ' ' || k === 'escape')) { e.preventDefault(); $('bericht').hidden = true; berichtPause = false; return; }
  if (k === 'f1' || k === '?') { e.preventDefault(); if ($('hilfe').hidden) zeigeHilfe(); else $('hilfe').hidden = true; }
  if (k === 'escape') { $('skizze').hidden = true; $('hilfe').hidden = true; gruppeZeigen(null); werkzeugSetzen(null); waehle(null); schliessePanel(); baumZu(); $('bericht').hidden = true; }
  if (k === '9') werkzeugSetzen(werkzeug?.art === 'ebnen' ? null : { art: 'ebnen' });
  const gr = BAUGRUPPEN.find((g) => g.taste.toLowerCase() === k); if (gr) gruppeZeigen(gruppeOffen === gr.id ? null : gr.id);
  if (k === 'x') werkzeugSetzen(werkzeug?.art === 'spaeher' ? null : { art: 'spaeher' });
  if (k === 't') $('baum').hidden ? zeigeWerkstatt() : baumZu();
  if (k === 'm') karteSetzen(!einst.karte);
  if (k === 'n') befehl({ art: 'nacht' });
  if (k === ' ') { e.preventDefault(); setzeTempo(tempo === 0 ? 1 : 0); }
  if (k === 'delete' && gewaehlt) { befehl({ art: 'abreissen', geb: gewaehlt.id }); waehle(null); }
});
addEventListener('keyup', (e) => tasten.delete(e.key.toLowerCase()));
addEventListener('blur', () => tasten.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden) speichern(); });
function tastenBewegung(dt: number): void {
  const vor = new THREE.Vector3().subVectors(controls.target, camera.position).setY(0).normalize(), rechts = new THREE.Vector3(-vor.z, 0, vor.x);
  const v = new THREE.Vector3(), sp = camera.position.distanceTo(controls.target) * 0.9 * dt;
  if (tasten.has('w') || tasten.has('arrowup')) v.add(vor); if (tasten.has('s') || tasten.has('arrowdown')) v.sub(vor);
  if (tasten.has('d') || tasten.has('arrowright')) v.add(rechts); if (tasten.has('a') || tasten.has('arrowleft')) v.sub(rechts);
  if (v.lengthSq()) { v.normalize().multiplyScalar(sp); controls.target.add(v); camera.position.add(v); }
  const dreh = (tasten.has('q') ? 1 : 0) - (tasten.has('e') ? 1 : 0);
  if (dreh) { const off = camera.position.clone().sub(controls.target); off.applyAxisAngle(new THREE.Vector3(0, 1, 0), dreh * dt * 1.4); camera.position.copy(controls.target).add(off); }
}

// ================= Gamepad =================
/**
 * Steuerung mit dem Gamepad (Standardbelegung, Xbox/PlayStation):
 * linker Stick schiebt, rechter Stick dreht und zoomt, Schultertasten zoomen; A klickt am Fadenkreuz in der Bildmitte
 * (halten und schieben zieht Mauern), B bricht ab, X Erfindungsbaum, Y Karte, Start Menü, Zurück Pause,
 * Steuerkreuz: hoch/runter Baugruppen, links/rechts Gebäude der Gruppe. In Fenstern wandert der Fokus mit dem Steuerkreuz.
 */
let padAktiv = false, padFokus: HTMLElement | null = null, padWiederholung = 0, padADruck = false;
const padAlt: boolean[] = [];
const taste = (key: string) => { dispatchEvent(new KeyboardEvent('keydown', { key })); dispatchEvent(new KeyboardEvent('keyup', { key })); };
function sichtbar(el: HTMLElement | null): boolean { return !!el && !el.hidden && el.offsetParent !== null; }
/** oberstes offenes Fenster, in dem der Fokus wandert (null = Spielwelt) */
function padFenster(): HTMLElement | null {
  for (const id of ['skizze', 'ende', 'bericht', 'leitsatz', 'hilfe', 'sieg', 'baum-detail', 'baum', 'start', 'panel']) { const el = $(id); if (sichtbar(el) || (id === 'start' && !el.hidden)) return el; }
  return null;
}
function padZiele(f: HTMLElement): HTMLElement[] {
  return [...f.querySelectorAll<HTMLElement>('button:not(:disabled), input, [role="button"], [data-seite]')].filter((e) => e.offsetParent !== null);
}
function fokusSetzen(el: HTMLElement | null): void {
  padFokus?.classList.remove('pad-fokus'); padFokus = el;
  if (el) { el.classList.add('pad-fokus'); el.focus({ preventScroll: false }); el.scrollIntoView({ block: 'nearest' }); }
}
function zeigerAnMitte(art: 'pointerdown' | 'pointermove' | 'pointerup'): void {
  const cx = innerWidth / 2, cy = innerHeight / 2, war = controls.enabled;
  controls.enabled = false; // die Kamerasteuerung soll den nachgemachten Klick nicht als Ziehen deuten
  try { canvas.dispatchEvent(new PointerEvent(art, { clientX: cx, clientY: cy, button: 0, buttons: art === 'pointerup' ? 0 : 1, bubbles: true, pointerType: 'mouse' })); }
  finally { controls.enabled = art === 'pointerup' ? true : war; }
}
function padSchritt(dt: number): void {
  const gp = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected); if (!gp) return;
  const ax = (i: number) => { const v = gp.axes[i] || 0; return Math.abs(v) < 0.2 ? 0 : v; };
  const kn = (i: number) => !!gp.buttons[i]?.pressed, neu = (i: number) => kn(i) && !padAlt[i];
  const irgendwas = gp.buttons.some((b) => b.pressed) || gp.axes.some((a) => Math.abs(a) > 0.3);
  if (irgendwas && !padAktiv) { padAktiv = true; document.body.classList.add('pad'); }
  const f = padFenster();
  padWiederholung -= dt;
  const hoch = kn(12) || ax(1) < -0.6, runter = kn(13) || ax(1) > 0.6, links = kn(14) || ax(0) < -0.6, rechts = kn(15) || ax(0) > 0.6;
  if (f && f.id !== 'panel') { // Fenster: Fokus wandern lassen
    const ziele = padZiele(f);
    if (padFokus && !ziele.includes(padFokus)) fokusSetzen(null);
    if ((hoch || runter || links || rechts) && padWiederholung <= 0) {
      padWiederholung = 0.18; const i = padFokus ? ziele.indexOf(padFokus) : -1, schritt = hoch || links ? -1 : 1;
      fokusSetzen(ziele[(i + schritt + ziele.length) % ziele.length] || null);
    }
    if (!hoch && !runter && !links && !rechts) padWiederholung = 0;
    if (neu(0) && padFokus) padFokus.click();
    if (neu(1)) { taste('Escape'); if (f.id === 'bericht') $('bericht-zu')?.click(); }
  } else if (spiel && !imMenue) { // Spielwelt
    const vor = new THREE.Vector3().subVectors(controls.target, camera.position).setY(0).normalize(), re = new THREE.Vector3(-vor.z, 0, vor.x);
    const dist = camera.position.distanceTo(controls.target), v = new THREE.Vector3().addScaledVector(vor, -ax(1)).addScaledVector(re, ax(0));
    if (v.lengthSq()) { v.multiplyScalar(dist * 0.9 * dt); controls.target.add(v); camera.position.add(v); }
    const dreh = -ax(2), zoom = ax(3) + ((gp.buttons[6]?.value || 0) - (gp.buttons[7]?.value || 0));
    if (dreh) { const off = camera.position.clone().sub(controls.target); off.applyAxisAngle(new THREE.Vector3(0, 1, 0), dreh * dt * 1.8); camera.position.copy(controls.target).add(off); }
    if (zoom) { const off = camera.position.clone().sub(controls.target); off.setLength(THREE.MathUtils.clamp(off.length() * (1 + zoom * dt * 1.6), controls.minDistance, controls.maxDistance)); camera.position.copy(controls.target).add(off); }
    if (v.lengthSq() || dreh || zoom || werkzeug) zeigerAnMitte('pointermove');
    // Baugruppen und Gebäude mit dem Steuerkreuz
    if (neu(12) || neu(13)) { const ids = BAUGRUPPEN.map((g) => g.id), i = gruppeOffen ? ids.indexOf(gruppeOffen) : -1, n = (i + (neu(12) ? -1 : 1) + ids.length + 1) % (ids.length + 1); gruppeZeigen(n === ids.length ? null : ids[n]); fokusSetzen(null); }
    if ((neu(14) || neu(15)) && gruppeOffen) { const ziele = [...$('aufklapp').querySelectorAll<HTMLElement>('.bau')]; const i = padFokus ? ziele.indexOf(padFokus) : -1; fokusSetzen(ziele[(i + (neu(14) ? -1 : 1) + ziele.length) % ziele.length] || null); }
    if (neu(0)) {
      if (padFokus && sichtbar(padFokus)) { padFokus.click(); fokusSetzen(null); }
      else { // Mauern und Ebnen: halten und schieben; sonst ein kurzer Klick
        const ziehen = werkzeug?.art === 'ebnen' || (werkzeug?.art === 'bau' && GEBAEUDE[werkzeug.typ].w === 1);
        zeigerAnMitte('pointerdown'); if (ziehen) padADruck = true; else zeigerAnMitte('pointerup');
      }
    }
    if (padADruck && !kn(0)) { zeigerAnMitte('pointerup'); padADruck = false; }
    if (neu(1)) { fokusSetzen(null); taste('Escape'); }
    if (neu(2)) taste('t');
    if (neu(3)) taste('m');
    if (neu(8)) taste(' ');
    // Gebäudefenster: Schultertasten wählen die Knöpfe darin
    if (f && (neu(4) || neu(5))) { const ziele = padZiele(f); const i = padFokus ? ziele.indexOf(padFokus) : -1; fokusSetzen(ziele[(i + (neu(4) ? -1 : 1) + ziele.length) % ziele.length] || null); }
  } else if (imMenue) {
    const z = padZiele($('start')); if ((hoch || runter) && padWiederholung <= 0) { padWiederholung = 0.2; const i = padFokus ? z.indexOf(padFokus) : -1; fokusSetzen(z[(i + (hoch ? -1 : 1) + z.length) % z.length] || null); }
    if (!hoch && !runter) padWiederholung = 0; if (neu(0) && padFokus) padFokus.click();
  }
  if (neu(9)) $('menue').click();
  gp.buttons.forEach((b, i) => { padAlt[i] = b.pressed; });
}
addEventListener('mousemove', () => { if (padAktiv) { padAktiv = false; document.body.classList.remove('pad'); fokusSetzen(null); } });

// ================= Übersichtskarte =================
const mk = $<HTMLCanvasElement>('minikarte'), mx = mk.getContext('2d')!;
const kartenGrund = document.createElement('canvas'); kartenGrund.width = kartenGrund.height = 256;
function zeichneKartenGrund(): void { welt?.kartenBild(kartenGrund.getContext('2d')!); }
const ebene = new THREE.Plane(new THREE.Vector3(0, 1, 0), -7), hit = new THREE.Vector3();
function zeichneKarte(): void {
  if (!spiel || !einst.karte) return;
  const s = 256 / (2 * WR); mx.drawImage(kartenGrund, 0, 0);
  for (const g of spiel.gebaeude) { mx.fillStyle = g.typ === 'haupt' ? '#ffe2a0' : '#ebe3d2'; mx.fillRect((g.x + WR) * s - 0.5, (g.z + WR) * s - 0.5, Math.max(1.5, g.w * s), Math.max(1.5, g.d * s)); }
  mx.fillStyle = '#ff5a4a'; for (const e of spiel.gegner) if (spiel.erkundetAn(e.x, e.z)) mx.fillRect((e.x + WR) * s - 1, (e.z + WR) * s - 1, 2, 2);
  mx.strokeStyle = '#ffffff'; mx.lineWidth = 1.2; mx.beginPath();
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => {
    ray.setFromCamera(new THREE.Vector2(a, b), camera); if (!ray.ray.intersectPlane(ebene, hit) || hit.distanceTo(controls.target) > 1500) hit.copy(controls.target);
    const px = (hit.x + WR) * s, pz = (hit.z + WR) * s; if (i) mx.lineTo(px, pz); else mx.moveTo(px, pz);
  });
  mx.closePath(); mx.stroke();
}
$('karte').addEventListener('click', (e) => {
  const r = mk.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 2 * WR - WR, z = ((e.clientY - r.top) / r.height) * 2 * WR - WR;
  const d = new THREE.Vector3(x - controls.target.x, 0, z - controls.target.z); controls.target.add(d); camera.position.add(d);
});

// ================= Anzeige oben =================
function anzeige(): void {
  if (!spiel) return;
  fensterOrdnen();
  const s = spiel, R = s.anzeigeRes();
  koopAnzeige();
  $('res').innerHTML = (['holz', 'stein', 'kristall', 'nahrung', 'erz', 'balken', 'stahl', 'linsen'] as Res[]).filter((r) => ['holz', 'stein', 'kristall', 'nahrung'].includes(r) || R[r] > 0).map((r) => `<span title="${t(RES_NAME[r])}"><i class="${r}"></i>${Math.floor(R[r])}</span>`).join('');
  const bed = s.arbeiterBedarf(), arb = s.arbeiter.length, essen = s.essen(), rk = s.runenkraftBedarf();
  $('bewohner').innerHTML = `<span>${t('Einwohner')} <b>${s.einwohner}</b> / ${s.wohnraum()}</span><span${arb < bed ? t(' class="warn"') : ''}>${t('Arbeiter')} <b>${arb}</b> / ${bed}</span><span${s.res.nahrung < essen ? t(' class="warn"') : ''}>${t('Essen je Tag')} <b>${essen}</b></span><span>${t('Türme')} <b>${s.turmZahl()}</b> / ${s.turmGrenze()}</span><span${s.res.kristall < rk ? t(' class="warn"') : ''}>${t('Runenkraft')} <b>${rk}</b></span>`;
  if (/class="warn"/.test($('bewohner').innerHTML)) $('res').insertAdjacentHTML('beforeend', '<em class="warnpunkt"></em>');
  $('bausteine').innerHTML = (Object.keys(BAUSTEIN_NAME) as Baustein[]).map((b) => `<span class="${s.bausteine[b] ? '' : 'null'}" title="${t(BAUSTEIN_NAME[b])}"><i class="${b}"></i>${t(BAUSTEIN_NAME[b])} ${s.bausteine[b]}</span>`).join('');
  const u = $('uhr');
  u.classList.toggle('nacht', s.phase === 'nacht');
  $('zeitalter').textContent = t(s.zeitalterName());
  if (s.phase === 'tag') {
    u.dataset.html = '';
    const rest = Math.ceil(s.restTag()), mm = Math.floor(rest / 60), ss = String(rest % 60).padStart(2, '0');
    const vorschau = s.welleVorschau().map((w) => `${w.zahl} ${w.zahl === 1 ? t(GEGNER[w.typ].name) : t(MEHRZAHL[w.typ])}`).join(' · ');
    const om = s.omenFuer(s.nacht), akt = s.akt();
    const siegelInfo = akt.nr === 4 ? ` · ${t('Risse versiegelt {a} / {b}', { a: s.versiegelt.size, b: s.alleRisse().length })}` : '';
    u.innerHTML = `<div class="akt-zeile">${t('Akt {a} · {b} · Nacht {c} von {d}{e}', { a: akt.nr, b: t(akt.name), c: s.nacht, d: ENDE_NACHT, e: siegelInfo })}</div>${om ? `<div class="omen">${t('Omen heute Nacht:')} <b>${t(OMEN[om].name)}</b> · ${t(OMEN[om].kurz)}</div>` : ''}<div class="titel">${t('Tag {a}', { a: s.nacht })}</div><div class="balken"><div style="width:${(100 * s.zeit) / TAG_DAUER}%"></div></div>
      <div class="unter">${s.abend() ? `${t('Heute Nacht: {a}', { a: vorschau })}` : `${t('Ruhig. Nacht in {a}:{b}', { a: mm, b: ss })}`}</div><div><button type="button" id="einlaeuten">${t('Nacht einläuten')}</button>${s.beschaedigt().length ? ` <button type="button" id="allerep" ${s.kannBezahlen(s.alleReparaturKosten()) ? '' : 'disabled'}>${t('Alles reparieren · {a}', { a: kostenHtml(s.alleReparaturKosten()) })}</button>` : ''}</div>`;
    $('einlaeuten').onclick = () => befehl({ art: 'nacht' });
    const ar = document.getElementById('allerep'); if (ar) ar.onclick = () => { if (s.alleReparieren()) klang.spiele('bau', 0.8); };
  } else if (s.phase === 'nacht') {
    const f = s.faehigkeiten(), gf = s.grossFaehigkeiten();
    const om = s.omenFuer(s.nacht);
    const html = `<div class="akt-zeile">${t('Akt {a} · {b}', { a: s.akt().nr, b: t(s.akt().name) })}</div>${om ? `<div class="omen"><b>${t(OMEN[om].name)}</b></div>` : ''}<div class="titel">${t('Nacht {a}', { a: s.nacht })}</div><div class="unter">${t('Die Welle kommt · {a} Wesen unterwegs', { a: s.gegner.length })}</div>${f.length || gf.length ? `<div class="faehig">${f.map((n) => `<button type="button" data-faehig="${n}" ${s.faehigkeitFrei(n) ? '' : 'disabled'}>${t(FAEHIGKEIT_NAME[n])}</button>`).join(' ')}${gf.map((x) => `<button type="button" class="gross" data-faehig="gb:${x.geb.id}" title="${t(GEBAEUDE[x.geb.typ].name)}" ${x.frei > 0 ? '' : 'disabled'}>${t(x.name)} <small>${x.frei}×</small></button>`).join(' ')}</div>` : ''}`;
    if (u.dataset.html !== html) {
      u.dataset.html = html; u.innerHTML = html;
      u.querySelectorAll<HTMLButtonElement>('[data-faehig]').forEach((b) => { b.onclick = () => { const n = b.dataset.faehig!; if (n === 'feuerregen') werkzeugSetzen({ art: 'feuerregen' }); else if (befehl({ art: 'faehigkeit', name: n })) klang.spiele('glocke', 0.8); }; });
    }
  } else if (s.phase === 'morgen') u.dataset.html = '', u.innerHTML = `<div class="titel">${t('Morgen')}</div><div class="unter">${t('Die Nacht ist überstanden')}</div>`;
  leisteAktualisieren(); einfuehrung();
  document.body.classList.toggle('panel-offen', !$('panel').hidden);
  document.body.classList.toggle('bericht-offen', !$('bericht').hidden);
  if (s.leitsatzOffen && $('leitsatz').hidden && s.phase === 'tag' && !document.getElementById('leit-hinweis')) $('meldungen').insertAdjacentHTML('afterbegin', t('<button type="button" class="meldung tafel info" id="leit-hinweis">Ein Leitsatz wartet auf deine Wahl. Hier klicken.</button>'));
  const lh = document.getElementById('leit-hinweis'); if (lh) { if (!s.leitsatzOffen) lh.remove(); else lh.onclick = () => { lh.remove(); zeigeLeitsatz(); }; }
  if (panelArt === 'geb' && gewaehlt) { if (!s.gebaeude.includes(gewaehlt)) waehle(null); else panelGeb(); }
  if (panelArt === 'ruine') panelRuine();
  baumZeichnen();
  if (werkzeug?.art === 'feuerregen' && s.phase !== 'nacht') werkzeugSetzen(null);
}

// ================= Einführung =================
const SCHRITTE: { text: () => string; fertig: (s: Spiel) => boolean }[] = [
  { text: () => t('Stelle einen zweiten <b>Wachturm</b> an den Pfad (Taste 1 oder Bauleiste <b>Abwehr</b>). Der Pfad zeigt, woher die Wesen kommen.'), fertig: (s) => s.gebaeude.filter((g) => g.typ === 'wachturm').length >= 2 },
  { text: () => t('Mach Licht vor dem Tor: ein <b>Fackelmast</b> (Taste 3). Im Licht treffen Türme nachts weiter und besser.'), fertig: (s) => s.gebaeude.some((g) => g.typ === 'fackel') },
  { text: () => t('Deine Feste braucht Leute: Baue ein zweites <b>Wohnhaus</b> (Bauleiste <b>Dorf</b>). Wer Platz und Nahrung hat, zieht zu.'), fertig: (s) => s.gebaeude.filter((g) => g.typ === 'haus').length >= 2 },
  { text: () => t('Mehr Leute essen mehr: Ein zweiter <b>Bauernhof</b> (Taste H) sorgt für Nahrung. Oben siehst du Einwohner, Arbeiter und das Essen je Tag.'), fertig: (s) => s.gebaeude.filter((g) => g.typ === 'hof').length >= 2 },
  { text: () => t('Schicke einen <b>Späher</b> in den Nebel (Taste X) und klicke an den Rand des Erkundeten.'), fertig: () => spaeherGeschickt },
  { text: () => t('Bereit? <b>Nacht einläuten</b> (Taste N). Die leuchtende Linie zeigt den Weg der Welle. Am Morgen wartet der Bericht, bis du ihn bestätigst.'), fertig: (s) => s.phase !== 'tag' || s.nacht > 1 },
  { text: () => t('Wesen lassen Bausteine fallen. Öffne den <b>Erfindungsbaum</b> (Taste T) und erfinde etwas, zum Beispiel Steinmetzkunst.'), fertig: (s) => s.erfindungen.size >= 1 || s.nacht > 4 },
  { text: () => t('Goldene Pfeile zeigen, was sich verbessern lässt. Klicke ein Gebäude an und baue es auf <b>Stufe II</b> aus. Mit F1 öffnest du jederzeit die Hilfe.'), fertig: (s) => s.gebaeude.some((g) => g.stufe > 1) || s.nacht > 6 }
];
function einfuehrung(): void {
  const el = $('einfuehrung'); if (!spiel || einfuehrungSchritt < 0) { el.hidden = true; return; }
  while (einfuehrungSchritt < SCHRITTE.length && SCHRITTE[einfuehrungSchritt].fertig(spiel)) einfuehrungSchritt++;
  if (einfuehrungSchritt >= SCHRITTE.length) { einfuehrungSchritt = -1; el.hidden = true; return; }
  if (einfuehrungSchritt >= 6 && spiel.nacht < 2) { el.hidden = true; return; }
  el.hidden = false;
  const kopf = t('Einführung {a} / {b}', { a: einfuehrungSchritt + 1, b: SCHRITTE.length });
  const zu = einfZu && document.body.classList.contains('kompakt');
  el.classList.toggle('zu', zu);
  const html = zu ? `<button type="button" id="einf-auf">? ${kopf}</button>` : `<div class="schritt">${kopf}<button type="button" id="einf-zu" aria-label="${t('Einklappen')}">×</button></div><p>${SCHRITTE[einfuehrungSchritt].text()}</p><button type="button" id="ueberspringen">${t('Einführung ausblenden')}</button>`;
  if (el.dataset.html === html) return;
  el.dataset.html = html; el.innerHTML = html;
  if (zu) { $('einf-auf').onclick = () => { einfZu = false; einfuehrung(); }; return; }
  $('einf-zu').onclick = () => { einfZu = true; einfuehrung(); };
  $('ueberspringen').onclick = () => { einfuehrungSchritt = -1; einst.einfuehrung = false; einstSpeichern(); el.hidden = true; };
}
// ================= Einstellungen =================
function zeigeEinstellungen(): void {
  panelArt = 'einst'; const p = $('panel');
  p.innerHTML = `<button class="schliessen" type="button" aria-label="Schließen">×</button><h2>${t('Einstellungen')}</h2>
    <label class="regler">${t('Musik')} <input type="range" id="e-musik" min="0" max="1" step="0.05" value="${einst.musik}"></label>
    <label class="regler">${t('Klänge')} <input type="range" id="e-effekte" min="0" max="1" step="0.05" value="${einst.effekte}"></label>
    ${grafikHtml()}
    <h3 style="margin:6px 0 0;font-family:var(--display);color:var(--ember)">${t('Spielstand speichern')}</h3>
    ${plaetze().map((pl, i) => `<button type="button" class="aktion" data-platz="${i}">${t('Platz {a}{b}', { a: i + 1, b: pl ? ` · ${t('überschreibt {a}', { a: t(pl.name) })}` : t(' · leer') })}</button>`).join('')}
    <button type="button" class="aktion" id="e-datei">${t('Als Datei sichern')}</button>
    <button type="button" class="aktion" id="e-einf">${t('Einführung neu zeigen')}</button>
    <button type="button" class="aktion" id="e-menue">${t('Speichern und zum Menü')}</button>`;
  p.hidden = false;
  p.querySelector<HTMLButtonElement>('.schliessen')!.onclick = schliessePanel;
  const m = $<HTMLInputElement>('e-musik'), f = $<HTMLInputElement>('e-effekte');
  m.oninput = f.oninput = () => { einst.musik = Number(m.value); einst.effekte = Number(f.value); klang.setzeLautstaerke(einst.musik, einst.effekte); einstSpeichern(); };
  grafikVerbinden(p, zeigeEinstellungen);
  p.querySelectorAll<HTMLButtonElement>('[data-platz]').forEach((b) => { b.onclick = () => { if (platzSpeichern(Number(b.dataset.platz))) zeigeEinstellungen(); }; });
  $('e-datei').onclick = () => { if (!spiel) return; if (koop?.gast) { melde(t('Im Mehrspieler speichert der Gastgeber.'), 'info'); return; } if (spiel.phase === 'nacht') { melde(t('In der Nacht lässt sich nicht speichern.'), 'schlecht'); return; } standAlsDatei(spiel.speichern()); };
  $('e-einf').onclick = () => { einfZu = false; einst.einfuehrung = true; einstSpeichern(); einfuehrungSchritt = 0; schliessePanel(); einfuehrung(); };
  $('e-menue').onclick = () => { speichern(); schliessePanel(); zeigeStart(); };
}

// ================= Akte, Leitsätze, Abspann =================
function zeigeAkt(nr: number): void {
  const a = AKTE[nr - 1], el = $('akt');
  el.innerHTML = `<div class="akt-nr">${t('Akt {a}', { a: ['I', 'II', 'III', 'IV'][nr - 1] })}</div><h2>${t(a.name)}</h2><p>${t(a.text)}</p>`;
  el.hidden = false; el.classList.remove('weg'); void el.offsetWidth; el.classList.add('zeigen');
  klang.spiele('horn', 0.7);
  setTimeout(() => { el.classList.add('weg'); setTimeout(() => { el.hidden = true; el.classList.remove('zeigen', 'weg'); }, 1200); }, 6500);
}
function zeigeLeitsatz(): void {
  const s = spiel; if (!s || !s.leitsatzOffen) return;
  const z = s.leitsatzOffen, el = $('leitsatz');
  el.innerHTML = `<div class="akt-nr">${t('Neues Zeitalter · {a}', { a: t(ZA_NAMEN[z]) })}</div><h2>${t('Wähle einen Leitsatz')}</h2><p>${t('Die Wahl gilt für den Rest der Partie.')}</p>
    <div class="leit-wahl">${LEITSAETZE[z].map((l) => `<button type="button" data-leit="${l.id}"><b>${t(l.name)}</b><span>${t(l.kurz)}</span></button>`).join('')}</div>
    <button type="button" class="spaeter" id="leit-spaeter">${t('Später entscheiden')}</button>`;
  el.hidden = false;
  el.querySelectorAll<HTMLButtonElement>('[data-leit]').forEach((b) => { b.onclick = () => { if (befehl({ art: 'leitsatz', id: b.dataset.leit! })) { el.hidden = true; klang.spiele('glocke', 0.8); } }; });
  $('leit-spaeter').onclick = () => { el.hidden = true; };
}
function zeigeAbspann(): void {
  const s = spiel; if (!s || !s.sieg) return;
  imAbspann = true; menueZeit = 0;
  const st = s.stat, el = $('sieg');
  const zeile = (a: string, b: string | number) => `<div class="zeile"><span>${a}</span><b>${b}</b></div>`;
  el.innerHTML = `<div class="abspann">
    <div class="akt-nr">${s.sieg.versiegelt ? t('Alle Risse sind versiegelt') : t('Die letzte Nacht ist überstanden')}</div>
    <h1 class="titel">${t('rune')}<b>${t('BOOM')}</b></h1>
    <p class="sieg-text">${s.sieg.versiegelt ? `${t('Nach {a} Nächten ist die Wildnis gebannt. Die Feste der {b} wird in Liedern weiterleben.', { a: s.sieg.nacht, b: t(VOELKER[s.volk].name) })}` : `${t('Vierzig Nächte hat die Feste der {a} gehalten. {b} von {c} Rissen sind versiegelt.', { a: t(VOELKER[s.volk].name), b: s.versiegelt.size, c: s.alleRisse().length })}`}</p>
    <div class="stat">${zeile(t('Weltcode'), s.code)}${zeile(t('Volk · Schwierigkeit'), `${t(VOELKER[s.volk].name)} · ${t(SCHWIERIGKEIT[s.schwierigkeit].name)}`)}${zeile(t('Überstandene Nächte'), s.sieg.nacht)}${zeile(t('Besiegte Wesen'), s.besiegt)}${zeile(t('Gefallene Rissfürsten'), st.bosse)}${zeile(t('Erfindungen'), `${t('{a} von {b}', { a: s.erfindungen.size, b: Object.keys(ERFINDUNGEN).length })}`)}${zeile(t('Zeitalter'), ZA_NAMEN[s.zeitalter()])}${zeile(t('Meiste Einwohner'), st.maxEinwohner)}${zeile(t('Gebäude gebaut'), st.gebaut)}${zeile(t('Verlorene Gebäude'), st.zerstoert)}${zeile(t('Wunder'), st.wunder.join(', ') || 'keines')}${zeile(t('Versiegelte Risse'), `${s.versiegelt.size} / ${s.alleRisse().length}`)}</div>
    <div class="rolle"><div class="rolle-inhalt">
      <p><b>${t('runeBOOM · Die Feste der Erfinder')}</b></p><p>${t('Ein Spiel aus der Familie von overBOOM')}</p>
      <p>${t('Idee und Spielleitung')}<br><b>${t('HOAI-droid')}</b></p><p>${t('Welten, Wesen und Voxel')}<br>${t('prozedural aus deinem Weltcode')}</p>
      <p>${t('Musik und Klänge')}<br>${t('live im Browser erzeugt')}</p><p>${t('Danke fürs Spielen!')}</p></div></div>
    <div class="reihe"><button type="button" class="knopf haupt" id="sieg-menue">${t('Zum Hauptmenü')}</button><button type="button" class="knopf" id="sieg-neu">${t('Neue Welt')}</button></div></div>`;
  el.hidden = false; $('hud').hidden = true;
  $('sieg-menue').onclick = () => { imAbspann = false; el.hidden = true; zeigeStart(); };
  $('sieg-neu').onclick = () => { imAbspann = false; el.hidden = true; zeigeStart(); seite('neu'); };
}

// ================= Hilfe (F1) =================
function zeigeHilfe(): void {
  const el = $('hilfe');
  const karte = (titel: string, text: string) => `<div class="hkarte"><h3>${titel}</h3><p>${text}</p></div>`;
  el.innerHTML = `<div class="hilfe-kopf"><h2>${t('Hilfe')}</h2><button type="button" class="schliessen" id="hilfe-zu" aria-label="${t('Schließen')}">×</button></div>
    <div class="hilfe-gitter">
      ${karte(t('Tag und Nacht'), t('Am Tag ist es ruhig: bauen, sammeln, erfinden. Mit „Nacht einläuten“ kürzt du den Tag ab und bekommst etwas Kristall. In der Nacht kommt die Welle aus den Rissen. Am Morgen zeigt der Bericht, was geschah; das Spiel wartet, bis du ihn bestätigst.'))}
      ${karte(t('Rohstoffe'), t('Holzfäller, Steinbruch und Kristallmine sammeln im Umkreis. Erzmine, Sägewerk, Schmelze und Schleiferei veredeln zu Roherz, Balken, Stahl und Linsen. Rohstoffgebäude brauchen die Burg oder einen Außenposten in der Nähe.'))}
      ${karte(t('Bevölkerung'), t('Wohnhäuser geben Wohnraum, Höfe und Fischer Nahrung. Jeden Morgen essen alle; mit Vorrat und Platz zieht die Feste neue Leute an. Arbeitsgebäude brauchen Arbeiter aus der Bevölkerung.'))}
      ${karte(t('Licht'), t('Nachts sieht man ohne Licht nur Umrisse. Im Licht treffen Türme weiter und öfter. Leuchtfeuer und höhere Lichter machen verborgene Schattenwölfe sichtbar.'))}
      ${karte(t('Runenkraft und Turmgrenze'), t('Jeder Turm verbraucht in der Nacht Kristall. Fehlt er, feuern die äußeren Türme nur halb so schnell. Wie viele Türme erlaubt sind, bestimmt die Stufe der Burg.'))}
      ${karte(t('Erfinden'), t('Wesen lassen Bausteine fallen. Im Erfindungsbaum (T) werden daraus Erfindungen. Schlüsselerfindungen öffnen ein neues Zeitalter und brauchen Vorwissen. Bei jedem neuen Zeitalter wählst du einen Leitsatz.'))}
      ${karte(t('Ausbauen'), t('Klicke ein Gebäude an: Stufe II und III, Umrüsten mit zwei Zweigen, Verschmelzen mit dem Nachbarturm, Reparieren. Goldene Pfeile zeigen, was gerade geht. Je Zeitalter gibt es ein Wunder aus zweien.'))}
      ${karte(t('Die Partie'), t('40 Nächte in vier Akten. Alle fünf Nächte kommt ein Rissfürst, Omen kündigen besondere Nächte an. In Akt IV versiegeln Siegelsteine die Risse: Sind alle versiegelt oder ist die 40. Nacht überstanden, ist die Partie gewonnen.'))}
      ${karte(t('Tasten'), t('Ziehen: verschieben · Rad: zoomen · rechte Maustaste: drehen · Z R V B: Bauleiste · T: Erfindungsbaum · X: Späher · 9: Ebnen · N: Nacht · Leertaste: Pause · Umschalt + Klick: Auswahl behalten · F1: Hilfe'))}
      ${karte(t('Klänge'), t('Geräusche von Kenney (CC0). Instrumente aus dem FluidR3 GM SoundFont von Frank Wen (CC BY 3.0). Die Musik setzt sich je Volk immer neu zusammen.') + ' ' + t('Stimme des Prologs: Brian von ElevenLabs.'))}
    </div>`;
  el.hidden = false;
  $('hilfe-zu').onclick = () => { el.hidden = true; };
}

// ================= Bericht der Nacht =================
function zeigeBericht(b: import('@runeboom/core').Nachtbericht): void {
  const el = $('bericht');
  el.innerHTML = `<h2>${t('Bericht der {a}. Nacht', { a: b.nacht })}</h2>
    <div class="zeile"><span>${t('Besiegte Wesen')}</span><span>${b.besiegt}</span></div>
    <div class="zeile"><span>${t('Beute')}</span><span>${b.beute}</span></div>
    <div class="zeile"><span>${t('Schaden an Gebäuden')}</span><span>${b.schaden}</span></div>
    ${b.zerstoert.length ? `<div class="zeile"><span>${t('Zerstört')}</span><span style="color:var(--rot)">${[...new Set(b.zerstoert)].map((n) => `${b.zerstoert.filter((x) => x === n).length}× ${n}`).join(', ')}</span></div>` : ''}
    ${b.kraftFehlt ? `<div class="zeile"><span>${t('Runenkraft')}</span><span style="color:var(--rot)">${t('{a} Kristall fehlten', { a: b.kraftFehlt })}</span></div>` : ''}
    ${b.tuerme.length ? `<div class="zeile"><span>${t('Beste Türme')}</span><span></span></div><ol>${b.tuerme.map((tu) => `<li>${t('{a} · {b} Schaden', { a: t(tu.name), b: tu.schaden })}</li>`).join('')}</ol>` : ''}
    <button type="button" id="bericht-zu">${t('Weiter')}</button>`;
  el.hidden = false;
  berichtPause = true;
  $('bericht-zu').onclick = () => { el.hidden = true; berichtPause = false; };
}

// ================= Jahreszeiten =================
/** s = 0…4 über die Partie (je Akt eine Jahreszeit: Frühling, Sommer, Herbst, Winter), Übergang über etwa zwei Nächte */
let jzTest: number | null = null; // nur für Tests: feste Jahreszeit (window.runeboom.jz = 2.5)
function jahreszeit(s: number): void {
  if (jzTest !== null) s = jzTest;
  const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  s = ((s % 4) + 4) % 4;
  jahreszeitSetzen(1 - sm(0.85, 1.05, s) + sm(3.85, 4, s), sm(1.85, 2.05, s) * (1 - sm(2.85, 3.05, s)), sm(2.85, 3.05, s) * (1 - sm(3.85, 4, s)));
}

// ================= Querformat =================
/** Handy und Tablet nur quer: hochkant erscheint ein Hinweis und das Spiel wartet */
let hochkant = false;
const fingerGeraet = matchMedia('(pointer: coarse)');
function lagePruefen(): void {
  hochkant = fingerGeraet.matches && innerHeight > innerWidth * 1.05;
  $('drehen').hidden = !hochkant;
}
addEventListener('resize', lagePruefen); addEventListener('orientationchange', lagePruefen);
/** in Apps und im Vollbild wird das Querformat festgehalten, wo der Browser es erlaubt */
function querSperren(): void { const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }; try { void o.lock?.('landscape')?.catch(() => { /* nicht erlaubt */ }); } catch { /* */ } }
addEventListener('pointerdown', () => { if (fingerGeraet.matches) querSperren(); }, { once: true });

// ================= Hauptschleife =================
let letzte = performance.now();
/** Messwerte: Bildrate, Rechenzeit von Spiel und Grafik, Zeichenaufrufe, Dreiecke */
const mess = { zeit: 0, bilder: 0, spiel: 0, bild: 0, aufrufe: 0, dreiecke: 0, letzt: { fps: 0, ms: 0, spiel: 0, bild: 0, aufrufe: 0, dreiecke: 0 } };
renderer.info.autoReset = false;
const zahl = (v: number, st = 1) => v.toLocaleString(sprache(), { maximumFractionDigits: st, minimumFractionDigits: st });
function messAnzeige(roh: number): void {
  mess.bilder++; mess.zeit += roh; mess.aufrufe += (renderer.info.render as { drawCalls?: number }).drawCalls ?? renderer.info.render.calls; mess.dreiecke += renderer.info.render.triangles;
  if (mess.zeit < 0.5) return;
  const n = mess.bilder, l = mess.letzt;
  Object.assign(l, { fps: n / mess.zeit, ms: (mess.zeit * 1000) / n, spiel: mess.spiel / n, bild: mess.bild / n, aufrufe: mess.aufrufe / n, dreiecke: mess.dreiecke / n });
  Object.assign(mess, { zeit: 0, bilder: 0, spiel: 0, bild: 0, aufrufe: 0, dreiecke: 0 });
  if (!einst.fps) return;
  $('fps').innerHTML = `<b>${Math.round(l.fps)} ${t('Bilder/s')}</b> · ${zahl(l.ms)} ms · ${gpuWeg()}<br>${t('Spiel')} ${zahl(l.spiel)} ms · ${t('Grafik')} ${zahl(l.bild)} ms<br>${Math.round(l.aufrufe)} ${t('Zeichenaufrufe')} · ${zahl(l.dreiecke / 1e6, 2)} ${t('Mio. Dreiecke')} · ${t('Auflösung')} ${Math.round(aufl.faktor * 100)} %${aufl.begrenzt ? `<br>${t('Bildrate von außen begrenzt (Energiesparmodus?)')}` : ''}`;
}
let schattenBild = 0; const schattenZiel = new THREE.Vector3(), schattenKamera = new THREE.Vector3();
/** Schatten nur jedes zweite Bild neu, außer die Kamera bewegt sich (sonst wandern sie sichtbar) */
function schattenPlanen(): void {
  const bewegt = schattenZiel.distanceToSquared(controls.target) > 1e-4 || schattenKamera.distanceToSquared(camera.position) > 1e-4;
  schattenZiel.copy(controls.target); schattenKamera.copy(camera.position);
  licht.sun.shadow.needsUpdate = bewegt || einst.grafik === 'hoch' && !!(++schattenBild & 1) || einst.grafik !== 'hoch' && schattenBild++ % 3 === 0;
}
licht.sun.shadow.autoUpdate = false;
function zeichnen(): void {
  const t0 = performance.now(); schattenPlanen();
  welt?.messSichtbar(!messAus.has('nebel'), !messAus.has('wald'), !messAus.has('kacheln'));
  const schatten = !messAus.has('schatten'); if (licht.sun.castShadow !== schatten) licht.sun.castShadow = schatten;
  if (einst.grafik === 'niedrig' || messAus.has('nach')) { renderer.toneMappingExposure = licht.werte.exp; renderer.render(scene, camera); } else post.render();
  mess.bild += performance.now() - t0;
}
renderer.setAnimationLoop(() => {
  const jetzt = performance.now(), roh = (jetzt - letzte) / 1000, dt = Math.min(0.1, roh); letzte = jetzt;
  messAnzeige(roh); renderer.info.reset(); auflSchritt(roh); detailSchritt(roh);
  try { padSchritt(dt); } catch (err) { console.error(err); }
  ZEIT.value += dt;
  if (spiel && welt && obj) {
    enthuellungSchritt(dt);
    if (imMenue && !prolog) { // Menü: die Feste lebt, Tag und Nacht wechseln langsam, keine Wellen
      if (spiel.phase !== 'tag' || spiel.zeit > TAGD - 12) { spiel.phase = 'tag'; spiel.zeit = 5; }
      try { spiel.schritt(); } catch (err) { console.error(err); }
      obj.ereignisse(spiel.ereignisse.splice(0).filter((e) => e.art !== 'meldung'));
      let d = 0.5 - 0.5 * Math.cos(menueZeit * 2 * Math.PI / 70);
      if (prolog) { anzeigeDunkel += (prologSchritt(dt) - anzeigeDunkel) * Math.min(1, dt * 0.9); d = anzeigeDunkel; }
      jahreszeit(menueZeit / 60);
      licht.setze(Math.min(1, d * 1.15)); post.setze(licht); welt.nebelFarbe(licht.werte.nebel, licht.werte.dunst); welt.ueberblendSchritt(dt);
      obj.bild(dt, (x, z) => spiel!.licht(x, z), d > 0.5, camera, 0);
      if (!prolog) menueKamera(enth.aktiv && enth.phase === 0 ? 0 : dt);
      const dist = camera.position.distanceTo(controls.target);
      licht.fog.far = 360 + dist * 2.4; licht.fog.near = licht.fog.far * 0.45; licht.folge(controls.target, camera);
      planZeit -= dt; if (planZeit <= 0) { welt.planen(controls.target, dist, camera); planZeit = 0.12; }
      zeichnen();
      return;
    }
    jahreszeit(Math.min(3.999, (spiel.nacht - 1 + (spiel.phase === 'tag' ? spiel.zeit / TAGD : 1)) / 10));
    koop?.wunsch(hochkant ? 0 : tempo, berichtPause);
    const tp = prolog ? (prolog.schau ? 1 : 0) : koop ? koop.tempo : berichtPause ? 0 : tempo;
    akku += (enth.aktiv && enth.phase === 0) || hochkant ? 0 : dt * tp; let n = 0; const ts = performance.now();
    // Ein Fehler in einem Takt darf nie das ganze Spiel anhalten: melden, weiterlaufen
    const fehler = (err: unknown) => { console.error(err); if (performance.now() - fehlerGemeldet > 10000) { fehlerGemeldet = performance.now(); melde(t('Ein Fehler im Spielablauf wurde abgefangen. Das Spiel läuft weiter.'), 'schlecht'); } };
    if (koop?.gast) { koop.nachrechnen(spiel, fehler); akku = 0; } // der Gast rechnet so weit, wie der Gastgeber vorgibt
    else {
      while (akku >= DT && n < 12) {
        try { spiel.schritt(); } catch (err) { fehler(err); }
        koop?.nachSchritt(spiel);
        akku -= DT; n++;
      }
      if (n >= 12) akku = 0;
    }
    if (koop && !koop.gast) koop.senden(spiel);
    try { mitteSchritt(); } catch (err) { console.error(err); }
    try { bewohnerSchritt(dt * (koop ? koop.tempo : tempo)); } catch (err) { console.error(err); }
    if (!spiel || !obj || !welt) return;
    mess.spiel += performance.now() - ts;
    // im Prolog nur Bild und Klang, keine Fenster, kein Speichern, kein Ende
    const ev = spiel.ereignisse.splice(0).filter((e) => !prolog || !(e.art === 'meldung' || e.art === 'bericht' || e.art === 'akt' || e.art === 'leitsatz' || (e.art === 'phase' && e.phase !== 'nacht')));
    let lichtNeu = false, trampelNeu = spiel.nacht !== trampelNacht;
    for (const e of ev) {
      if (e.art === 'gebaut' || e.art === 'weg' || e.art === 'umgebaut') lichtNeu = true;
      if (e.art === 'gebaut' || e.art === 'weg') trampelNeu = true;
      if (e.art === 'umgebaut' && e.geb.typ !== 'mauer' && !GEBAEUDE[e.geb.typ].falle) klang.spiele('glocke', naehe(e.geb.x, e.geb.z) * 0.5);
      if (e.art === 'blitz') klang.spiele('blitz', naehe(e.punkte[0][0], e.punkte[0][2]) * 0.6);
      if (e.art === 'feuer') klang.spiele('feuer', naehe(e.x, e.z) * 0.5);
      if (e.art === 'brand') klang.spiele('feuer', naehe(e.geb.x, e.geb.z) * 0.6);
      if (e.art === 'ruine' && e.neu) klang.spiele('einsturz', naehe(e.ruine.x, e.ruine.z));
      if (e.art === 'gelaende') { for (let cx = Math.floor((e.x0 - 1) / CH); cx <= Math.floor((e.x1 + 1) / CH); cx++) for (let cz = Math.floor((e.z0 - 1) / CH); cz <= Math.floor((e.z1 + 1) / CH); cz++) welt.kachelNeu(cx, cz); for (let x = e.x0; x <= e.x1; x++) for (let z = e.z0; z <= e.z1; z++) welt.grobDeko(x, z, false); }
      if (e.art === 'deko') { welt.kachelNeu(Math.floor(e.x / CH), Math.floor(e.z / CH)); welt.grobDeko(e.x, e.z, !spiel.dekoZustand(e.x, e.z)); }
      if (e.art === 'schuss') klang.spiele(e.geschoss === 'pfeil' ? 'sehne' : 'wurf', Math.max(0.25, naehe(e.geb.x + e.geb.w / 2, e.geb.z + e.geb.d / 2)) * 0.9);
      if (e.art === 'treffer') klang.spiele('treffer', Math.max(0.25, naehe(e.x, e.z)) * 0.8);
      if (e.art === 'schaden' && spiel.phase === 'nacht') { const [gx, gz] = [e.geb.x + e.geb.w / 2, e.geb.z + e.geb.d / 2]; klang.spiele('schlag', Math.max(0.2, naehe(gx, gz)) * 0.8); }
      if (e.art === 'explosion') klang.spiele('explosion', naehe(e.x, e.z));
      if (e.art === 'hieb') klang.spiele(e.res === 'holz' ? 'hieb_holz' : e.res === 'stein' ? 'hieb_stein' : 'hieb_kristall', naehe(e.x, e.z) * 0.6);
      if (e.art === 'abgeliefert') klang.spiele('abgeliefert', naehe(e.x, e.z) * 0.6);
      if (e.art === 'gebaut') klang.spiele('bau', naehe(e.geb.x, e.geb.z));
      if (e.art === 'weg' && e.zerstoert) klang.spiele('einsturz', naehe(e.geb.x, e.geb.z));
      if (e.art === 'tod') { const tt = e.typ === 'troll' || e.typ === 'schildwaechter' || e.typ === 'steinwerfer' ? 'tod_schwer' : e.typ === 'drachling' || e.typ === 'rochen' ? 'tod_flieger' : e.typ === 'aschegeist' || e.typ === 'schamane' ? 'tod_geist' : e.typ === 'rissfuerst' ? 'tod_boss' : 'tod'; klang.spiele(tt, Math.max(0.2, naehe(e.x, e.z)) * (tt === 'tod_boss' ? 1.2 : 0.8)); }
      if (e.art === 'reparatur') klang.spiele(e.fertig ? 'glocke' : 'reparatur', naehe(e.geb.x, e.geb.z) * (e.fertig ? 0.3 : 0.8));
      if (e.art === 'phase' && e.phase === 'nacht') klang.spiele('horn');
      if (e.art === 'phase' && e.phase === 'morgen') { klang.spiele('glocke', 0.8); if (!prolog) bewohnerNacht(); }
      if (e.art === 'erkundet') { welt.nebelAktualisieren(); zeichneKartenGrund(); }
      if (e.art === 'meldung') melde(e.text, e.ton);
      if (e.art === 'bericht') zeigeBericht(e.bericht);
      if (e.art === 'akt') zeigeAkt(e.nr);
      if (e.art === 'leitsatz') zeigeLeitsatz();
      if (e.art === 'versiegelt') klang.spiele('siegel', 1);
      if (e.art === 'sternschnuppe') klang.spiele('abgeliefert', naehe(e.x, e.z) * 0.5);
      if (e.art === 'falle') klang.spiele('falle', naehe(e.x, e.z));
      if (e.art === 'umgebaut' && GEBAEUDE[e.geb.typ].wunder && !e.geb.umbau) klang.spiele('wunder', 1);
      if (e.art === 'phase' && e.phase === 'nacht' && spiel.omenFuer(spiel.nacht)) klang.spiele('omen', 0.9);
      if (e.art === 'phase' && e.phase === 'nacht' && spiel.nacht % 5 === 0) setTimeout(() => klang.spiele('boss', 1), 9000);
      if (e.art === 'phase' && e.phase === 'gewonnen') { try { localStorage.removeItem(SPEICHER); } catch { /* */ } setTimeout(zeigeAbspann, 2500); }
      if (e.art === 'riss') klang.spiele('horn', 0.9);
      if (e.art === 'phase' && e.phase === 'tag') speichern();
      if (e.art === 'phase' && e.phase === 'verloren') { obj.einsturz(); sturzKamera = 0; klang.spiele('einsturz', 1); setTimeout(() => klang.spiele('einsturz', 0.9), 900); setTimeout(() => klang.spiele('explosion', 0.7), 2200); setTimeout(() => klang.spiele('einsturz', 1), 3300); }
      if (e.art === 'phase' && e.phase === 'verloren') { $('ende-text').textContent = `${t('Nach {a} überstandenen Nächten und {b} besiegten Wesen hat die Welt {c} gesiegt. Mit demselben Weltcode lässt sich genau diese Welt noch einmal versuchen.', { a: spiel.nacht - 1, b: spiel.besiegt, c: spiel.code })}`; setTimeout(() => { $('ende').hidden = false; }, 5600); try { localStorage.removeItem(SPEICHER); } catch { /* */ } }
    }
    obj.ereignisse(ev);
    kegelZeit -= dt;
    let kegelNeu = false;
    if (!lichtNeu && kegelZeit <= 0) { kegelZeit = 0.2; kegelNeu = anzeigeDunkel > 0.3 || kegelWarAn; kegelWarAn = anzeigeDunkel > 0.3; }
    if (trampelNeu && welt) { trampelNacht = spiel.nacht; welt.setzeTrampel(trampelNetz(spiel.gebaeude, spiel.nacht), bautenListe(spiel.gebaeude)); }
    if (welt && spiel.strassenVersion !== strassenStand) { strassenStand = spiel.strassenVersion; welt.setzeStrassen([...spiel.strassen.values()]); } // Straßen von den Rissen zur Burg
    if (lichtNeu || kegelNeu) lichtkarteSetzen(spiel.lichtquellen(), lichtNeu, anzeigeDunkel > 0.3);
    const dunkelZiel = prolog ? prologSchritt(dt) : spiel.dunkel();
    anzeigeDunkel += (dunkelZiel - anzeigeDunkel) * Math.min(1, dt * (prolog ? 0.9 : 1.5));
    licht.setze(anzeigeDunkel); post.setze(licht); welt.nebelFarbe(licht.werte.nebel, licht.werte.dunst); welt.ueberblendSchritt(dt);
    const wegStaerke = spiel.phase === 'tag' ? (spiel.abend() ? 1 : werkzeug ? 0.6 : 0.3) : 0;
    obj.bild(tempo ? dt * Math.min(tempo, 2) : 0, (x, z) => spiel!.licht(x, z), anzeigeDunkel > 0.5, camera, wegStaerke);
    { const h = spiel.haupt; let nah = 0; if (h) for (const g of spiel.gegner) if (Math.hypot(g.x - h.x - 6, g.z - h.z - 6) < 45) nah++; klang.setzeVolk(spiel.volk); klang.stimmung(spiel.phase === 'nacht', nah / 25, spiel.abend(), spiel.phase === 'nacht' && spiel.gegner.some((e) => e.typ === 'rissfuerst')); }
    if (imAbspann) menueKamera(dt);
    else if (obj.sturzZeit >= 0 && obj.sturzZeit < 6 && spiel.haupt) { // Fall der Feste: langsam um die Burg, leichtes Beben
      const h = spiel.haupt, ziel = new THREE.Vector3(h.x + h.w / 2, h.y + 6, h.z + h.d / 2), tg = controls.target;
      tg.lerp(ziel, Math.min(1, dt * 1.5)); sturzKamera += dt;
      const off = camera.position.clone().sub(tg); off.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.22);
      const soll = THREE.MathUtils.clamp(off.length() - dt * 6, 70, 400); off.setLength(soll);
      camera.position.copy(tg).add(off);
      if (obj.sturzZeit < 4.2) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.35, 0));
      camera.lookAt(tg);
    } else { tastenBewegung(dt); controls.update(); }
    const tg = controls.target, cx = THREE.MathUtils.clamp(tg.x, -WR + 20, WR - 20), cz = THREE.MathUtils.clamp(tg.z, -WR + 20, WR - 20);
    if (cx !== tg.x || cz !== tg.z) { const d = new THREE.Vector3(cx - tg.x, 0, cz - tg.z); tg.add(d); camera.position.add(d); }
    const dist = camera.position.distanceTo(tg);
    licht.fog.far = 360 + dist * 2.4; licht.fog.near = licht.fog.far * 0.45;
    licht.folge(tg, camera);
    planZeit -= dt; if (planZeit <= 0) { welt.planen(tg, dist, camera); planZeit = 0.12; }
    uiZeit -= dt; if (uiZeit <= 0) { anzeige(); zeichneKarte(); uiZeit = 0.15; }
  } else controls.update();
  zeichnen();
});

/** Übersichtskarte ein- und ausblenden (gemerkt) */
function karteSetzen(an: boolean): void {
  einst.karte = an; einstSpeichern();
  $('karte').hidden = !an; document.body.classList.toggle('karte-an', an); $('karte-knopf').setAttribute('aria-pressed', String(an));
  if (an) zeichneKarte();
}
$('karte-knopf').onclick = () => karteSetzen(!einst.karte);

// ================= Offline (installierbare Web-App) =================
// nur im Browser über https; Desktop- und Handy-Apps bringen alles selbst mit
const W = window as unknown as { __TAURI_INTERNALS__?: unknown; Capacitor?: { isNativePlatform?: () => boolean } };
if ('serviceWorker' in navigator && location.protocol === 'https:' && !W.__TAURI_INTERNALS__ && !W.Capacitor?.isNativePlatform?.()) {
  addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* ohne Offline weiter */ }); });
}

// ================= Start (am Ende, wenn alles definiert ist) =================
karteSetzen(einst.karte); lagePruefen();
// kompakte Oberfläche bei wenig Höhe (Handy quer); Tipp auf die Rohstofftafel klappt Einzelheiten auf
const kompaktMq = matchMedia('(max-height: 520px)');
// schlanke Oberfläche ist Standard: auto = schlank, auf größeren Bildschirmen etwas größer (gross); kompakt = immer klein; normal = alte große Tafeln
const kompaktSetzen = () => { const k = einst.oberflaeche !== 'normal'; document.body.classList.toggle('kompakt', k); document.body.classList.toggle('gross', einst.oberflaeche === 'auto' && !kompaktMq.matches); };
kompaktMq.addEventListener('change', kompaktSetzen); kompaktSetzen();
// das Fenster rechts übernimmt Breite und Unterkante der Tempo-Leiste (kompakte Oberfläche)
{
  const rechts = document.querySelector<HTMLElement>('.oben-rechts')!, kn = rechts.querySelector<HTMLElement>('.knoepfe')!;
  const mass = () => { const r = rechts.getBoundingClientRect(), k = kn.getBoundingClientRect(); const st = document.documentElement.style; st.setProperty('--rechts-breite', `${Math.round(k.width)}px`); st.setProperty('--rechts-links', `${Math.round(k.left)}px`); st.setProperty('--rechts-unten', `${Math.round(r.bottom)}px`); };
  new ResizeObserver(mass).observe(rechts); addEventListener('resize', mass); mass();
}
document.querySelector('.oben-links')!.addEventListener('click', () => { if (document.body.classList.contains('kompakt')) document.querySelector('.oben-links')!.classList.toggle('offen'); });
$('fps').hidden = !einst.fps;
uebersetzeStatisch();
zeigeStart();
