import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FABRIK } from './grafik.ts';

/**
 * Glatte Modelle im „Foto-Look“ (Branch foto-look): statt Voxeln echte Geometrie mit Stein-, Holz- und Schindeltexturen.
 * Die Materialien sind normale Standardmaterialien (mit Lichtkarte über FABRIK.licht), laufen also bei WebGL und WebGPU.
 * Maße in Blöcken (1 Block ≈ 1 m), Mitte der Burg bei 0, Boden bei y = 0.
 */

export { GLATT } from './schalter.ts';

// ---------- Texturen aus Rauschen (einmal erzeugt) ----------
function rauschZahl(x: number, y: number, s: number): number { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); }
function leinwand(n: number, malen: (c: CanvasRenderingContext2D, n: number) => void, wiederholen = 1): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d')!; malen(c, n);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(wiederholen, wiederholen); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function koernung(c: CanvasRenderingContext2D, n: number, menge: number, stark: number, s: number): void {
  for (let i = 0; i < menge; i++) { const x = rauschZahl(i, 1, s) * n, y = rauschZahl(i, 2, s) * n, a = rauschZahl(i, 3, s); c.fillStyle = a > 0.5 ? `rgba(255,255,255,${stark * a})` : `rgba(0,0,0,${stark * (1 - a)})`; c.fillRect(x, y, 1 + a * 2, 1 + a * 2); }
}
const TEX: { stein?: THREE.Texture; holz?: THREE.Texture; schindel?: THREE.Texture; putz?: THREE.Texture; mat?: Record<string, THREE.Material> } = {};
/** Rauer Bruchstein: unregelmäßige, verschieden große Steine in grob versetzten Lagen, dunkler Mörtel, Schmutzstreifen, Moos, Flechten */
function steinTex(): THREE.Texture {
  return TEX.stein ??= leinwand(512, (c, n) => {
    c.fillStyle = '#26231f'; c.fillRect(0, 0, n, n);
    let y = 0, reihe = 0;
    while (y < n) {
      const h = 32 + rauschZahl(reihe, 1, 11) * 50; let x = -rauschZahl(reihe, 2, 11) * 70, i = 0;
      while (x < n) {
        const b = 40 + rauschZahl(reihe, i + 3, 12) * 90, g = 0.5 + rauschZahl(reihe, i, 13) * 0.6, w = (rauschZahl(reihe, i, 14) - 0.5) * 16, k = (rauschZahl(reihe, i, 15) - 0.5) * 22;
        const j = (a: number): number => (rauschZahl(reihe * 7 + i, a, 21) - 0.5) * 11;
        c.fillStyle = `rgb(${Math.round((122 + k) * g + w)},${Math.round(118 * g)},${Math.round((108 - k) * g - w)})`;
        c.beginPath(); c.moveTo(x + 3 + j(1), y + 3 + j(2)); c.lineTo(x + b * 0.5 + j(3), y + 1 + j(4)); c.lineTo(x + b - 3 + j(5), y + 3 + j(6)); c.lineTo(x + b - 1 + j(7), y + h * 0.5 + j(8));
        c.lineTo(x + b - 3 + j(9), y + h - 3 + j(10)); c.lineTo(x + b * 0.5 + j(11), y + h - 1 + j(12)); c.lineTo(x + 3 + j(13), y + h - 3 + j(14)); c.lineTo(x + 1 + j(15), y + h * 0.5 + j(16)); c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,244,228,0.10)'; c.fillRect(x + 5, y + 4, b - 10, 3); c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(x + 5, y + h - 7, b - 10, 4);
        for (let m = 0; m < 6; m++) { c.fillStyle = `rgba(${rauschZahl(i, m, 16) > 0.5 ? '255,250,240' : '16,12,10'},${0.05 + rauschZahl(i, m, 17) * 0.12})`; c.beginPath(); c.arc(x + rauschZahl(i + reihe, m, 18) * b, y + rauschZahl(i, m + reihe, 19) * h, 4 + rauschZahl(i, m, 20) * 13, 0, 6.3); c.fill(); }
        x += b; i++;
      }
      y += h; reihe++;
    }
    koernung(c, n, 20000, 0.22, 1);
    for (let i = 0; i < 30; i++) { const x = rauschZahl(i, 1, 30) * n, y2 = rauschZahl(i, 2, 30) * n * 0.7, l = 60 + rauschZahl(i, 3, 30) * 200, gr = c.createLinearGradient(0, y2, 0, y2 + l); gr.addColorStop(0, 'rgba(12,10,8,0)'); gr.addColorStop(0.25, `rgba(12,10,8,${0.12 + rauschZahl(i, 4, 30) * 0.2})`); gr.addColorStop(1, 'rgba(12,10,8,0)'); c.fillStyle = gr; c.fillRect(x, y2, 3 + rauschZahl(i, 5, 30) * 12, l); }
    for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(${rauschZahl(i, 6, 31) > 0.4 ? '66,92,40' : '90,110,52'},${0.12 + rauschZahl(i, 7, 31) * 0.3})`; c.beginPath(); c.arc(rauschZahl(i, 7, 32) * n, rauschZahl(i, 8, 32) * n, 5 + rauschZahl(i, 4, 32) * 24, 0, 6.3); c.fill(); }
    for (let i = 0; i < 90; i++) { c.fillStyle = rauschZahl(i, 1, 33) > 0.5 ? `rgba(200,190,100,${0.2 + rauschZahl(i, 2, 33) * 0.3})` : `rgba(180,190,150,${0.2 + rauschZahl(i, 2, 33) * 0.3})`; c.beginPath(); c.arc(rauschZahl(i, 3, 33) * n, rauschZahl(i, 4, 33) * n, 2 + rauschZahl(i, 5, 33) * 5, 0, 6.3); c.fill(); }
    for (let i = 0; i < 16; i++) { const x = rauschZahl(i, 1, 34) * n, y2 = rauschZahl(i, 2, 34) * n, r = 20 + rauschZahl(i, 3, 34) * 50, g = c.createRadialGradient(x, y2, 0, x, y2, r); g.addColorStop(0, 'rgba(30,24,18,0.22)'); g.addColorStop(1, 'rgba(30,24,18,0)'); c.fillStyle = g; c.fillRect(x - r, y2 - r, 2 * r, 2 * r); }
  }, 1);
}
/** Schmutziger Kalkputz für Fachwerkfelder */
function putzTex(): THREE.Texture {
  return TEX.putz ??= leinwand(512, (c, n) => {
    c.fillStyle = '#8c8372'; c.fillRect(0, 0, n, n);
    for (let i = 0; i < 90; i++) { const x = rauschZahl(i, 1, 40) * n, y = rauschZahl(i, 2, 40) * n, r = 18 + rauschZahl(i, 3, 40) * 60, g = c.createRadialGradient(x, y, 0, x, y, r), k = rauschZahl(i, 4, 40) > 0.5 ? '70,58,42' : '210,200,180'; g.addColorStop(0, `rgba(${k},${0.08 + rauschZahl(i, 5, 40) * 0.16})`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let i = 0; i < 18; i++) { let x = rauschZahl(i, 1, 41) * n, y = rauschZahl(i, 2, 41) * n, a = rauschZahl(i, 3, 41) * 6.28; c.strokeStyle = 'rgba(30,24,18,0.5)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 8; k++) { a += (rauschZahl(i, k, 42) - 0.5) * 1.4; x += Math.cos(a) * 10; y += Math.sin(a) * 10; c.lineTo(x, y); } c.stroke(); }
    for (let i = 0; i < 4; i++) { const x = rauschZahl(i, 1, 43) * (n - 100), y = rauschZahl(i, 2, 43) * (n - 80); c.fillStyle = '#6c665c'; c.beginPath(); c.roundRect(x, y, 50 + rauschZahl(i, 3, 43) * 60, 36 + rauschZahl(i, 4, 43) * 40, 10); c.fill(); } // abgeplatzt: Bruchstein darunter
    koernung(c, n, 12000, 0.18, 4);
    for (let i = 0; i < 22; i++) { const x = rauschZahl(i, 1, 44) * n, y = rauschZahl(i, 2, 44) * n * 0.7, l = 60 + rauschZahl(i, 3, 44) * 180, gr = c.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(25,20,14,0)'); gr.addColorStop(0.3, 'rgba(25,20,14,0.22)'); gr.addColorStop(1, 'rgba(25,20,14,0)'); c.fillStyle = gr; c.fillRect(x, y, 3 + rauschZahl(i, 4, 44) * 10, l); }
  });
}
function holzTex(): THREE.Texture {
  return TEX.holz ??= leinwand(256, (c, n) => {
    c.fillStyle = '#6b4a2f'; c.fillRect(0, 0, n, n);
    for (let x = 0; x < n; x += 2) { const f = 0.8 + rauschZahl(x, 0, 3) * 0.3; c.fillStyle = `rgba(${Math.round(120 * f)},${Math.round(80 * f)},${Math.round(48 * f)},0.9)`; c.fillRect(x, 0, 2, n); }
    for (let i = 0; i < 70; i++) { const x = rauschZahl(i, 1, 4) * n; c.fillStyle = 'rgba(30,18,8,0.25)'; c.fillRect(x, rauschZahl(i, 2, 4) * n, 1, 10 + rauschZahl(i, 3, 4) * 50); }
    for (let x = 0; x < n; x += 32) { c.fillStyle = 'rgba(20,12,6,0.55)'; c.fillRect(x, 0, 2, n); }
  });
}
function schindelTex(farbe: string): THREE.Texture {
  return leinwand(256, (c, n) => {
    c.fillStyle = '#20252f'; c.fillRect(0, 0, n, n); const reihen = 8, h = n / reihen, b = n / 6;
    for (let r = 0; r < reihen; r++) for (let x = -b; x < n + b; x += b) { const v = 0.55 + rauschZahl(r, x, 8) * 0.6, w = x + (r % 2) * b / 2;
      c.fillStyle = farbe; c.globalAlpha = Math.min(1, v); c.fillRect(w + 1, r * h, b - 2, h - 1); c.globalAlpha = 1;
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(w + 1, r * h + h - 4, b - 2, 3); c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(w + 1, r * h, b - 2, 2); }
    koernung(c, n, 2500, 0.1, 6);
    for (let i = 0; i < 50; i++) { c.fillStyle = `rgba(70,96,46,${0.08 + rauschZahl(i, 1, 9) * 0.22})`; c.beginPath(); c.arc(rauschZahl(i, 2, 9) * n, rauschZahl(i, 3, 9) * n, 3 + rauschZahl(i, 4, 9) * 14, 0, 6.3); c.fill(); }
    for (let i = 0; i < 24; i++) { const x = rauschZahl(i, 5, 9) * n, y = rauschZahl(i, 6, 9) * n * 0.6, gr = c.createLinearGradient(0, y, 0, y + 90); gr.addColorStop(0, 'rgba(8,8,10,0)'); gr.addColorStop(0.3, 'rgba(8,8,10,0.28)'); gr.addColorStop(1, 'rgba(8,8,10,0)'); c.fillStyle = gr; c.fillRect(x, y, 3 + rauschZahl(i, 7, 9) * 8, 90); }
  });
}

// ---------- Materialien ----------
function stoff(name: string, bau: () => THREE.Material): THREE.Material { TEX.mat ??= {}; return (TEX.mat[name] ??= bau()); }
const stein = (wdh: number) => { const t = steinTex().clone(); t.repeat.set(wdh, wdh); t.needsUpdate = true; return FABRIK.licht({ map: t, roughness: 0.92, metalness: 0 }, 1.2); };
const matStein = () => stoff('stein', () => stein(1));
const matHolz = () => stoff('holz', () => FABRIK.licht({ map: holzTex(), roughness: 0.85, metalness: 0 }, 1.2));
const matDach = (farbe: string) => stoff('dach' + farbe, () => FABRIK.licht({ map: schindelTex(farbe), roughness: 0.7, metalness: 0.05 }, 1.2));
const matFenster = () => stoff('fenster', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc06a').multiplyScalar(1.4), toneMapped: false }));
const matGold = () => stoff('gold', () => new THREE.MeshStandardMaterial({ color: '#d4a640', roughness: 0.35, metalness: 0.9 }));
const matKristall = () => stoff('kristall', () => new THREE.MeshPhysicalMaterial({ color: '#bff7ff', emissive: '#4fe0ff', emissiveIntensity: 1.6, roughness: 0.08, metalness: 0, transmission: 0.2, transparent: true, opacity: 0.92 }));
const matFahne = () => stoff('fahne', () => new THREE.MeshStandardMaterial({ color: '#9c2f2f', roughness: 0.9, side: THREE.DoubleSide }));

/** UV so skalieren, dass die Textur nicht gedehnt wird (Wandflächen: 1 Texturkachel ≈ 4 Blöcke) */
function weltUV(geo: THREE.BufferGeometry, kachel = 4): THREE.BufferGeometry {
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal'), uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = Math.abs(nor.getX(i)), nz = Math.abs(nor.getZ(i));
    uv[2 * i] = (nx > nz ? z : x) / kachel; uv[2 * i + 1] = y / kachel; if (Math.abs(nor.getY(i)) > 0.8) { uv[2 * i] = x / kachel; uv[2 * i + 1] = z / kachel; } }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}
function teil(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, schatten = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = schatten; m.receiveShadow = true; g.add(m); return m;
}
const quader = (b: number, h: number, t: number) => weltUV(new THREE.BoxGeometry(b, h, t));
const zyl = (r: number, h: number) => weltUV(new THREE.CylinderGeometry(r, r * 1.04, h, 28, 1, false));
/** Dach als Kegel mit Schindeln; Vierkantdach als Pyramide */
const kegel = (r: number, h: number, seiten = 28) => { const g = new THREE.ConeGeometry(r, h, seiten, 1); const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 2); return g; };
const pyramide = (b: number, h: number) => { const g = new THREE.ConeGeometry(b / Math.SQRT2, h, 4, 1); g.rotateY(Math.PI / 4); const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 2); return g; };

/** Zinnenkranz auf einer Rechteckmauer */
function zinnen(g: THREE.Group, bx: number, bz: number, y: number, rand = 0.5): void {
  const n = Math.round(bx / 1.4), m = Math.round(bz / 1.4);
  for (let i = 0; i < n; i++) { const x = -bx / 2 + (i + 0.5) * bx / n; for (const s of [-1, 1]) { const hh = 0.7 + hz(i, bx + s) * 0.35; teil(g, quader(0.6 + hz(i, s) * 0.2, hh, 0.6), matStein(), x + (hz(i, 5) - 0.5) * 0.2, y + hh / 2, s * (bz / 2 - rand / 2)); } }
  for (let i = 1; i < m - 1; i++) { const z = -bz / 2 + (i + 0.5) * bz / m; for (const s of [-1, 1]) { const hh = 0.7 + hz(i, bz + s) * 0.35; teil(g, quader(0.6, hh, 0.6 + hz(i, s + 2) * 0.2), matStein(), s * (bx / 2 - rand / 2), y + hh / 2, z + (hz(i, 6) - 0.5) * 0.2); } }
}
const matEisen = () => stoff('eisen', () => FABRIK.licht({ color: '#3a3a40', roughness: 0.6, metalness: 0.5 }, 1.2));
const matSchatten = () => stoff('schatten', () => new THREE.MeshBasicMaterial({ color: '#1a1410' }));
const hz = (a: number, b: number): number => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
/** Rundbogenform (Fuß bei y = 0, Scheitel bei y = h) */
function bogen(w: number, h: number): THREE.Shape { const r = w / 2, s = new THREE.Shape(); s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0); return s; }
/** Steinrahmen mit Bogenöffnung: Rechteck unten, Bogen oben, Öffnung ausgespart, mit Tiefe (die Laibung sieht man) */
function rahmen(w: number, h: number, rand: number, tiefe: number): THREE.BufferGeometry {
  const o = new THREE.Shape(), r = w / 2 + rand; o.moveTo(-r, -rand * 0.6); o.lineTo(r, -rand * 0.6); o.lineTo(r, h - w / 2); o.absarc(0, h - w / 2, r, 0, Math.PI, false); o.lineTo(-r, -rand * 0.6); o.holes.push(bogen(w, h));
  return weltUV(new THREE.ExtrudeGeometry(o, { depth: tiefe, bevelEnabled: false, curveSegments: 10 }), 2);
}
/** Eingelassenes Fenster: Steinrahmen mit tiefer Laibung, Glas dahinter, Sprossenkreuz, Sohlbank, auf Wunsch Läden; z zeigt nach außen (ry dreht) */
function fenster(g: THREE.Group, x: number, y: number, z: number, ry: number, w = 0.55, h = 1.3, laden = false): void {
  const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.y = ry; g.add(f);
  teil(f, rahmen(w, h, 0.17, 0.42), matStein(), 0, 0, -0.1);
  teil(f, new THREE.ShapeGeometry(bogen(w, h), 10), matFenster(), 0, 0, 0.1, false);
  teil(f, new THREE.BoxGeometry(0.05, h - w / 2, 0.05), matHolz(), 0, (h - w / 2) / 2, 0.15, false); teil(f, new THREE.BoxGeometry(w, 0.05, 0.05), matHolz(), 0, h * 0.45, 0.15, false);
  teil(f, new THREE.BoxGeometry(w + 0.55, 0.12, 0.5), matStein(), 0, -0.14, 0.13);
  if (laden) for (const s of [-1, 1]) { const l = teil(f, new THREE.BoxGeometry(w * 0.5, h * 0.95, 0.05), matHolz(), s * (w / 2 + 0.38), h * 0.48, 0.42); l.rotation.y = -s * 0.7; }
}
/** Schießscharte: schmaler Schlitz mit Laibung */
function scharte(g: THREE.Group, x: number, y: number, z: number, ry: number): void {
  const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.y = ry; g.add(f);
  teil(f, rahmen(0.16, 1.0, 0.13, 0.4), matStein(), 0, 0, -0.1); teil(f, new THREE.PlaneGeometry(0.16, 0.9), matSchatten(), 0, 0.5, 0.1, false);
}
/** Gurtgesims und Konsolenkranz (Zinnenkranz kragt über die Wand vor, darunter Konsolsteine) */
function gesims(g: THREE.Group, bx: number, bz: number, y: number, vor = 0.18, hoch = 0.28): void {
  teil(g, quader(bx + vor * 2, hoch, bz + vor * 2), matStein(), 0, y, 0);
}
function konsolen(g: THREE.Group, bx: number, bz: number, y: number): void {
  const n = Math.round(bx / 0.9);
  for (let i = 0; i < n; i++) { const x = -bx / 2 + (i + 0.5) * bx / n; for (const sg of [-1, 1]) { teil(g, quader(0.36, 0.5, 0.4), matStein(), x, y, sg * (bz / 2 + 0.12)); teil(g, quader(0.4, 0.5, 0.36), matStein(), sg * (bx / 2 + 0.12), y, x); } }
}
/** Pfeiler (Strebe) mit Anlauf */
function strebe(g: THREE.Group, x: number, z: number, h: number, ry: number): void {
  const p = new THREE.Group(); p.position.set(x, 0, z); p.rotation.y = ry; g.add(p);
  teil(p, quader(0.9, h, 0.7), matStein(), 0, h / 2, 0.25); teil(p, quader(1.1, 0.5, 0.9), matStein(), 0, 0.25, 0.3); teil(p, quader(0.9, 0.35, 0.8), matStein(), 0, h * 0.62, 0.3); teil(p, quader(1.05, 0.3, 0.9), matStein(), 0, h + 0.05, 0.3);
}
function rundturm(g: THREE.Group, x: number, z: number, h: number, r: number, dach: string, fenster2 = true): void {
  const t = new THREE.Group(); t.position.set(x, 0, z); g.add(t);
  teil(t, new THREE.CylinderGeometry(r * 1.14, r * 1.2, 0.8, 28), matStein(), 0, 0.4, 0); teil(t, zyl(r, h), matStein(), 0, h / 2, 0);
  for (const f of [0.34, 0.68]) teil(t, new THREE.CylinderGeometry(r * 1.06, r * 1.06, 0.22, 28), matStein(), 0, h * f, 0);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; teil(t, quader(0.34, 0.5, 0.36), matStein(), Math.cos(a) * (r * 1.1), h - 0.1, Math.sin(a) * (r * 1.1)).rotation.y = -a; }
  teil(t, new THREE.CylinderGeometry(r * 1.2, r * 1.2, 0.4, 28), matStein(), 0, h + 0.2, 0);
  teil(t, kegel(r * 1.38, r * 3.4), matDach(dach), 0, h + 0.4 + r * 1.7, 0); teil(t, new THREE.CylinderGeometry(r * 1.38, r * 1.38, 0.1, 28), matDach(dach), 0, h + 0.42, 0);
  teil(t, new THREE.SphereGeometry(0.25, 12, 8), matGold(), 0, h + 0.4 + r * 3.5, 0, false);
  if (fenster2) { for (const [i, a] of [0.7, 2.4, 4.0, 5.5].entries()) { const ry = Math.atan2(Math.cos(a), Math.sin(a)); fenster(t, Math.cos(a) * (r - 0.05), h * 0.7, Math.sin(a) * (r - 0.05), ry, 0.42, 1.0, i % 2 === 0); }
    for (const a of [1.5, 3.2, 4.8, 0.05]) scharte(t, Math.cos(a) * (r - 0.05), h * 0.38, Math.sin(a) * (r - 0.05), Math.atan2(Math.cos(a), Math.sin(a))); }
}
/** Torhaus: Steinblock mit tiefem Rundbogen, zurückgesetzte Torflügel mit Eisenbändern, Zinnen, Laternen */
function torhaus(g: THREE.Group, z0: number, volk = ''): void {
  const B = 3.8, H = 5.4, T = 1.8, ow = 1.9, oh = 3.0, t = new THREE.Group(); t.position.set(0, 0, z0); g.add(t);
  const o = new THREE.Shape(); o.moveTo(-B / 2, 0); o.lineTo(B / 2, 0); o.lineTo(B / 2, H); o.lineTo(-B / 2, H); o.lineTo(-B / 2, 0); o.holes.push(bogen(ow, oh));
  teil(t, weltUV(new THREE.ExtrudeGeometry(o, { depth: T, bevelEnabled: false, curveSegments: 12 }), 4), matStein(), 0, 0, -0.3);
  teil(t, rahmen(ow + 0.2, oh + 0.1, 0.22, 0.3), matStein(), 0, 0, T - 0.45); // Bogeneinfassung vorn
  teil(t, quader(B + 0.5, 0.3, T + 0.5), matStein(), 0, H, T / 2 - 0.3); const zg = new THREE.Group(); zg.position.set(0, H + 0.15, T / 2 - 0.3); g.add(zg); zg.position.add(new THREE.Vector3(0, 0, z0)); zinnen(zg, B + 0.5, T + 0.5, 0.0, 0.4);
  teil(t, quader(B + 0.4, 0.4, 0.5), matStein(), 0, 0.2, T - 0.2);
  // Torflügel
  const flg = bogen(ow, oh); flg.holes = [];
  teil(t, weltUV(new THREE.ExtrudeGeometry(flg, { depth: 0.24, bevelEnabled: false, curveSegments: 12 }), 2), matHolz(), 0, 0, 0.35);
  teil(t, quader(0.07, oh - ow / 2, 0.1), matSchatten(), 0, (oh - ow / 2) / 2, 0.62, false);
  for (const yy of [0.5, 1.5, 2.45]) { teil(t, quader(ow - 0.04, 0.13, 0.08), matEisen(), 0, yy, 0.62); for (const sg of [-1, 1]) teil(t, new THREE.SphereGeometry(0.075, 6, 5), matEisen(), sg * (ow / 2 - 0.2), yy + 0.07, 0.66, false); }
  for (const sg of [-1, 1]) { teil(t, new THREE.TorusGeometry(0.12, 0.025, 6, 12), matEisen(), sg * 0.22, 1.2, 0.64, false); teil(t, quader(0.18, 0.14, 0.04), matEisen(), sg * 0.5, 0.9, 0.62, false); }
  for (const sg of [-1, 1]) { teil(t, quader(0.05, 0.6, 0.05), matEisen(), sg * 2.35, 2.4, T - 0.1); teil(t, new THREE.BoxGeometry(0.2, 0.28, 0.2), matFenster(), sg * 2.35, 3.1, T - 0.1, false); teil(t, quader(0.3, 0.06, 0.3), matEisen(), sg * 2.35, 3.38, T - 0.1); }
  for (const sg of [-1, 1]) { const f = teil(t, new THREE.PlaneGeometry(0.9, 2.4), matFahne(), sg * 1.25, H - 1.6, T - 0.18, false); f.position.y = H - 1.6; teil(t, quader(1.0, 0.08, 0.08), matEisen(), sg * 1.25, H - 0.4, T - 0.18, false); }
  void volk;
}

// ---------- Burg im Stil des Konzeptbilds: rauer Bruchstein, Fachwerk, steile Schieferdächer, Kristalle in den Mauern ----------
const matPutz = () => stoff('putz', () => FABRIK.licht({ map: putzTex(), roughness: 0.95, metalness: 0 }, 1.2));
const matHolzD = () => stoff('holzd', () => FABRIK.licht({ map: holzTex(), color: '#7d6a5a', roughness: 0.9, metalness: 0 }, 1.2));
const matSteinMoos = () => stoff('steinmoos', () => { const t = steinTex().clone(); t.needsUpdate = true; return FABRIK.licht({ map: t, color: '#8fa078', roughness: 0.97, metalness: 0 }, 1.2); });
const matSteinHell = () => stoff('steinhell', () => FABRIK.licht({ map: steinTex(), color: '#cfc6b8', roughness: 0.92, metalness: 0 }, 1.2));
function dachUV(geo: THREE.BufferGeometry): THREE.BufferGeometry { const p = geo.getAttribute('position'), uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[2 * i] = p.getX(i) / 2.4; uv[2 * i + 1] = p.getZ(i) / 2.4; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo; }
function kristall(g: THREE.Group, x: number, y: number, z: number, rx: number, rz: number, s: number): void {
  for (const [dx, dz, k, a, b] of [[0, 0, 1, 0, 0], [0.32 * s, 0.1 * s, 0.62, 0.35, -0.3], [-0.25 * s, -0.14 * s, 0.5, -0.4, 0.4]]) {
    const m = teil(g, new THREE.OctahedronGeometry(1, 0), matKristall(), x + dx, y, z + dz, false); m.scale.set(0.28 * s * k, 1.0 * s * k, 0.28 * s * k); m.rotation.set(rx + a, 0, rz + b); }
}
/** Satteldach: First entlang x (lokal), Spannweite span in z; ry dreht um y. Giebeldreiecke in Fachwerk an den Enden (nur wenn giebel) */
function satteldach(g: THREE.Group, x: number, y: number, z: number, len: number, span: number, h: number, ry: number, dach: string, giebel = true): THREE.Group {
  const r = new THREE.Group(); r.position.set(x, y, z); r.rotation.y = ry; g.add(r);
  const halb = span / 2 + 0.45, schraeg = Math.hypot(halb, h + 0.25), w = Math.atan2(h + 0.25, halb);
  for (const sg of [-1, 1]) { const m = teil(r, dachUV(new THREE.BoxGeometry(len + 0.9, 0.24, schraeg)), matDach(dach), 0, (h - 0.25) / 2 + 0.06, sg * halb / 2); m.rotation.x = sg * w; }
  teil(r, new THREE.BoxGeometry(len + 0.95, 0.22, 0.4), matDach(dach), 0, h + 0.1, 0);
  if (giebel) for (const sg of [-1, 1]) {
    const f = new THREE.Group(); f.position.set(sg * len / 2, 0, 0); f.rotation.y = sg * Math.PI / 2; r.add(f);
    const tri = new THREE.Shape(); tri.moveTo(-span / 2, 0); tri.lineTo(span / 2, 0); tri.lineTo(0, h); tri.lineTo(-span / 2, 0); teil(f, new THREE.ShapeGeometry(tri), matPutz(), 0, 0, 0.0, true);
    const bw = 0.17, dl = Math.hypot(span / 2, h);
    teil(f, new THREE.BoxGeometry(bw, h, 0.16), matHolzD(), 0, h / 2, 0.06); teil(f, new THREE.BoxGeometry(span, bw, 0.16), matHolzD(), 0, 0.1, 0.06); teil(f, new THREE.BoxGeometry(span * 0.62, bw, 0.16), matHolzD(), 0, h * 0.38, 0.06);
    for (const q of [-1, 1]) { const d = teil(f, new THREE.BoxGeometry(bw, dl - 0.2, 0.16), matHolzD(), q * span / 4 * 0.96, h / 2 - 0.05, 0.06); d.rotation.z = q * Math.atan2(span / 2, h); }
    for (const q of [-1, 1]) { const d = teil(f, new THREE.BoxGeometry(bw * 0.8, 0.9, 0.14), matHolzD(), q * span * 0.2, h * 0.22, 0.06); d.rotation.z = q * 0.6; }
    if (h > 2) { teil(f, new THREE.BoxGeometry(0.5, 0.8, 0.06), matFenster(), 0, h * 0.5, 0.09, false); teil(f, new THREE.BoxGeometry(0.62, 0.9, 0.1), matHolzD(), 0, h * 0.5, 0.04); teil(f, new THREE.BoxGeometry(0.5, 0.8, 0.06), matFenster(), 0, h * 0.5, 0.115, false); }
  }
  return r;
}
/** Fachwerkfeld (Wand im lokalen System, Blick +z): Putz, Pfosten, Riegel, Streben, Fenster in jedem zweiten Feld */
function fachwerk(f: THREE.Group, w: number, h: number, fensterY: number[] = [], zufall = 0): void {
  teil(f, new THREE.BoxGeometry(w, h, 0.08), matPutz(), 0, h / 2, 0, true);
  const nc = Math.max(1, Math.round(w / 2.1)), cw = w / nc, bw = 0.18;
  for (let i = 0; i <= nc; i++) teil(f, quader(bw, h, 0.17), matHolzD(), -w / 2 + i * cw, h / 2, 0.03);
  for (const yy of h > 3.2 ? [0.1, h / 2, h - 0.1] : [0.1, h - 0.1]) teil(f, quader(w, 0.2, 0.17), matHolzD(), 0, yy, 0.03);
  for (let c = 0; c < nc; c++) {
    const cx = -w / 2 + (c + 0.5) * cw;
    if (fensterY.length && (c + zufall) % 2 === 0) for (const yy of fensterY) {
      teil(f, new THREE.BoxGeometry(cw * 0.42, 1.0, 0.04), matFenster(), cx, yy, 0.1, false);
      for (const [bx, by, bw2, bh] of [[0, 0.52, cw * 0.48, 0.1], [0, -0.52, cw * 0.52, 0.12], [-cw * 0.23, 0, 0.1, 1.1], [cw * 0.23, 0, 0.1, 1.1], [0, 0, 0.05, 1.0], [0, 0.05, cw * 0.42, 0.05]] as number[][]) teil(f, quader(bw2, bh, 0.12), matHolzD(), cx + bx, yy + by, 0.1);
    } else { const len = Math.hypot(cw - bw, h - 0.4), d = teil(f, new THREE.BoxGeometry(0.15, len, 0.15), matHolzD(), cx, h / 2, 0.03); d.rotation.z = ((c + zufall) % 2 ? -1 : 1) * Math.atan2(cw - bw, h - 0.4); }
  }
}
/** Auskragendes Obergeschoss in Fachwerk (vier Wände, Unterzug und Konsolen) */
function obergeschoss(g: THREE.Group, x: number, y0: number, z: number, w: number, d: number, h: number, fensterY: number[] = []): void {
  teil(g, quader(w - 0.3, h, d - 0.3), matPutz(), x, y0 + h / 2, z);
  for (const [dx, dz, ry, bw, zu] of [[0, d / 2, 0, w, 0], [0, -d / 2, Math.PI, w, 1], [w / 2, 0, Math.PI / 2, d, 0], [-w / 2, 0, -Math.PI / 2, d, 1]] as number[][]) { const f = new THREE.Group(); f.position.set(x + dx, y0, z + dz); f.rotation.y = ry; g.add(f); fachwerk(f, bw, h, fensterY, zu); }
  teil(g, quader(w + 0.2, 0.3, d + 0.2), matHolzD(), x, y0 - 0.15, z);
  for (let i = 0; i < Math.round(w / 1.3); i++) { const px = x - w / 2 + (i + 0.5) * w / Math.round(w / 1.3); for (const sg of [-1, 1]) { teil(g, quader(0.28, 0.35, 0.7), matHolzD(), px, y0 - 0.5, z + sg * (d / 2 - 0.05)); } }
  for (let i = 0; i < Math.round(d / 1.3); i++) { const pz = z - d / 2 + (i + 0.5) * d / Math.round(d / 1.3); for (const sg of [-1, 1]) teil(g, quader(0.7, 0.35, 0.28), matHolzD(), x + sg * (w / 2 - 0.05), y0 - 0.5, pz); }
}
/** Mauerklotz aus rauem Stein mit bemoosem Fuß, helleren Eckquadern und unregelmäßig vorspringenden Steinen */
function bruchstein(g: THREE.Group, x: number, z: number, w: number, d: number, y0: number, h: number, seed = 0): void {
  teil(g, quader(w, h, d), matStein(), x, y0 + h / 2, z);
  teil(g, quader(w + 0.22, Math.min(1.1, h * 0.3), d + 0.22), matSteinMoos(), x, y0 + Math.min(1.1, h * 0.3) / 2, z);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let i = 0; i * 0.62 < h - 0.4; i++) { const l = i % 2 ? 0.62 : 0.4, t = i % 2 ? 0.4 : 0.62; teil(g, quader(l + hz(i, seed) * 0.15, 0.48 + hz(i, seed + 1) * 0.1, t + hz(sx, i + seed) * 0.15), matSteinHell(), x + sx * (w / 2 - 0.1), y0 + 0.4 + i * 0.62, z + sz * (d / 2 - 0.1)); }
  for (let i = 0; i < Math.round(w * d / 9 + h / 2); i++) { const face = Math.floor(hz(i, seed + 3) * 4), u = (hz(i, seed + 4) - 0.5) * (face % 2 ? d : w) * 0.8, yy = y0 + 0.7 + hz(i, seed + 5) * (h - 1.4); const bx = 0.4 + hz(i, seed + 6) * 0.4, by = 0.28 + hz(i, seed + 7) * 0.25;
    if (face === 0) teil(g, quader(bx, by, 0.2), matSteinHell(), x + u, yy, z + d / 2 + 0.02); else if (face === 1) teil(g, quader(bx, by, 0.2), matSteinHell(), x + u, yy, z - d / 2 - 0.02); else if (face === 2) teil(g, quader(0.2, by, bx), matSteinHell(), x + w / 2 + 0.02, yy, z + u); else teil(g, quader(0.2, by, bx), matSteinHell(), x - w / 2 - 0.02, yy, z + u); }
}
/** Alle Teile je Material (und Schattenwurf) zu wenigen Netzen verschmelzen: eine Burg = ein paar Zeichenaufrufe */
function verschmelzen(g: THREE.Group): THREE.Group {
  g.updateMatrixWorld(true);
  const gruppen = new Map<string, { mat: THREE.Material; wirft: boolean; geos: THREE.BufferGeometry[] }>();
  g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; let geo = m.geometry.clone(); if (geo.index) geo = geo.toNonIndexed(); geo.applyMatrix4(m.matrixWorld);
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
    if (!geo.getAttribute('uv')) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 2), 2)); geo.clearGroups();
    const key = (m.material as THREE.Material).uuid + (m.castShadow ? 'a' : 'n'); const e = gruppen.get(key) ?? gruppen.set(key, { mat: m.material as THREE.Material, wirft: m.castShadow, geos: [] }).get(key)!; e.geos.push(geo); });
  const aus = new THREE.Group();
  for (const e of gruppen.values()) { const geo = mergeGeometries(e.geos, false); if (!geo) continue; const m = new THREE.Mesh(geo, e.mat); m.castShadow = e.wirft; m.receiveShadow = true; aus.add(m); }
  return aus;
}

/** Burg im Stil des Konzeptbilds, stufe 1–6 wie `burg()` in modelle.ts: Torhalle, Bergfried mit Fachwerk-Obergeschoss und Kreuzdach, Holzturm, Wehrgang mit Rundturm, Kristalle in den Mauern */
export function glatteBurg(stufe: number): THREE.Group {
  const g = new THREE.Group(), dach = stufe >= 5 ? '#8a5a3a' : '#3a4660';
  teil(g, quader(13.2, 0.5, 12.6), matSteinMoos(), 0.1, 0.25, -0.1); teil(g, quader(11.0, 0.4, 11.8), matStein(), -0.4, 0.2, 0.2);
  // Torhalle (vorn links): Bruchsteinhalle, Satteldach, Torhaus mit Rundbogen
  bruchstein(g, -2.25, 1.5, 6.5, 6.0, 0.4, 4.7, 1); satteldach(g, -2.25, 5.1, 1.5, 6.5, 6.0, 3.3, 0, dach);
  for (const [x, ry] of [[-4.85, 0], [0.35, 0]] as number[][]) fenster(g, x, 2.5, 4.5, ry, 0.5, 1.2, hz(x, 1) > 0.4);
  for (const z of [0.4, 2.8]) fenster(g, -5.5, 2.6, z, -Math.PI / 2, 0.5, 1.2, z > 1);
  { const tg = new THREE.Group(); tg.position.set(-2.25, 0, 0); g.add(tg); torhaus(tg, 4.5); }
  // Dachgauben der Halle
  for (const x of [-4.2, -0.3]) { const zl = 1.5 + 1.3; teil(g, quader(1.5, 1.3, 1.1), matPutz(), x - 0, 5.1 + 1.3 * 0.9 + 0.35, zl + 0.2); teil(g, new THREE.BoxGeometry(0.6, 0.8, 0.06), matFenster(), x, 5.1 + 1.7, zl + 0.78, false); teil(g, new THREE.BoxGeometry(0.75, 0.95, 0.1), matHolzD(), x, 5.1 + 1.7, zl + 0.73);
    const r = satteldach(g, x, 5.1 + 2.5, zl + 0.2, 1.5, 1.5, 0.9, Math.PI / 2, dach, false); void r; }
  // Bergfried (hinten rechts): rauer Stein, Fachwerk-Obergeschoss, Kreuzdach, Eckspitzen, Schornstein
  bruchstein(g, 3.0, -1.5, 6.4, 6.4, 0.4, 7.9, 3);
  for (const x of [2.0, 4.7]) for (const y of [3.6, 6.3]) fenster(g, x, y, 1.7, 0, 0.5, 1.2, hz(x, y) > 0.5);
  for (const z of [-3.3, -0.6]) for (const y of [3.6, 6.3]) fenster(g, 6.2, y, z, Math.PI / 2, 0.5, 1.2, hz(z, y) > 0.5);
  for (const x of [1.0, 4.6]) fenster(g, x, 4.2, -4.7, Math.PI, 0.5, 1.2, true);
  scharte(g, 3.4, 5.6, 1.72, 0);
  obergeschoss(g, 3.0, 8.3, -1.5, 7.4, 7.4, 3.2, [1.8]);
  satteldach(g, 3.0, 11.5, -1.5, 7.4, 7.4, 4.8, 0, dach); satteldach(g, 3.0, 11.5, -1.5, 7.4, 7.4, 4.8, Math.PI / 2, dach);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const px = 3.0 + sx * 3.7, pz = -1.5 + sz * 3.7; teil(g, new THREE.CylinderGeometry(0.62, 0.7, 3.8, 14), matStein(), px, 8.3 + 1.7, pz); teil(g, kegel(0.95, 3.6, 14), matDach(dach), px, 8.3 + 3.6 + 1.8, pz); teil(g, new THREE.SphereGeometry(0.16, 8, 6), matGold(), px, 8.3 + 3.6 + 3.7, pz, false); }
  teil(g, quader(1.1, 5.2, 1.1), matStein(), 5.4, 11.6, -3.2); teil(g, quader(1.4, 0.3, 1.4), matStein(), 5.4, 16.6, -3.2); teil(g, quader(1.0, 0.05, 1.0), matSchatten(), 5.4, 16.92, -3.2, false);
  kristall(g, 6.3, 5.0, -1.5, 0, -1.15, 1.1); kristall(g, 1.2, 7.2, 1.75, 1.2, 0, 0.9); kristall(g, -0.15, 3.4, -2.6, 0, 1.1, 0.8); kristall(g, 3.0, 15.4, -1.5, 0, 0, 1.2); kristall(g, -1.2, 5.3, 4.2, 0.5, 0.3, 0.8);
  // Holzturm (hinten links): Bruchsteinfuß, hohes Fachwerk, auskragende Spitze mit steilem Pyramidendach
  bruchstein(g, -4.4, -3.2, 3.4, 3.4, 0.4, 2.1, 5); obergeschoss(g, -4.4, 2.5, -3.2, 3.2, 3.2, 5.8, [4.2]); obergeschoss(g, -4.4, 8.5, -3.2, 3.9, 3.9, 1.9, [1.0]);
  teil(g, pyramide(5.2, 4.2), matDach(dach), -4.4, 10.4 + 2.1, -3.2); teil(g, new THREE.CylinderGeometry(0.06, 0.06, 1.8, 6), matGold(), -4.4, 15.4, -3.2, false); kristall(g, -4.4, 15.7, -3.2, 0, 0, 0.55);
  // Wehrgang rechts vorn mit Rundturm
  bruchstein(g, 3.9, 4.0, 5.2, 1.3, 0.4, 3.3, 7); const zk = new THREE.Group(); zk.position.set(3.9, 3.7, 4.0); g.add(zk); zinnen(zk, 5.2, 1.3, 0, 0.45);
  fenster(g, 3.0, 2.5, 4.67, 0, 0.45, 1.0, false); scharte(g, 5.2, 2.2, 4.67, 0);
  rundturm(g, 6.2, 4.0, 6.4, 1.3, dach); kristall(g, 7.4, 1.1, 5.0, 0.2, -0.9, 0.9);
  if (stufe < 2) { teil(g, new THREE.CylinderGeometry(0.08, 0.08, 4, 8), matHolz(), 3.0, 17.9, -1.5, false); teil(g, new THREE.PlaneGeometry(1.8, 1), matFahne(), 3.9, 19.4, -1.5, false); }
  else { teil(g, new THREE.CylinderGeometry(0.12, 0.12, 3.4, 8), matGold(), 3.0, 17.2, -1.5, false); const k = teil(g, new THREE.OctahedronGeometry(1, 0), matKristall(), 3.0, 19.8, -1.5, false); k.scale.set(0.7, 1.7, 0.7); }
  if (stufe >= 3) { rundturm(g, -5.7, 4.6, 6.2, 1.05, dach); rundturm(g, 6.0, -4.6, 7.4, 1.2, dach); }
  if (stufe >= 4) { // Ringmauer mit Torlücke vor dem Torhaus, Eckwehrtürme
    const R = 7.0, H = 2.8, L = R - 3.45, Rr = R + 1.05, seg: number[][] = [[2 * R, 0.9, 0, -R], [0.9, 2 * R, -R, 0], [0.9, 2 * R, R, 0], [L, 0.9, -(R + 3.45) / 2, R], [Rr, 0.9, (R - 1.05) / 2, R]];
    for (const [bx, bz, x, z] of seg) { teil(g, quader(bx, H, bz), matStein(), x, H / 2, z); teil(g, quader(bx + 0.1, Math.min(0.9, H), bz + 0.1), matSteinMoos(), x, 0.45, z); const z2 = new THREE.Group(); zinnen(z2, bx, bz, H, 0.3); z2.position.set(x, 0, z); g.add(z2); }
    for (const [x, z] of [[-R, -R], [R, -R], [-R, R], [R, R]]) rundturm(g, x, z, 4.9, 1.0, dach, false);
  }
  if (stufe >= 6) for (const [x, z] of [[-4.4, -3.2], [6.2, 4.0]]) kristall(g, x, 8.6, z, 0, 0, 1.0);
  return verschmelzen(g);
}

const matRune = () => stoff('rune', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#6fc3ff').multiplyScalar(1.7), toneMapped: false }));
const DACH_VOLK: Record<string, string> = { glutborn: '#7a4a38', hainmar: '#46583a', sturmweber: '#3a5a86' };
/** Wachturm im Stil des Konzeptbilds: Bruchsteinfuß, Fachwerkschaft mit Fenstern, auskragende Wehrplattform, steiles Schieferdach mit Gaube, Runenstein am Eingang */
export function glatteWachturm(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), dach = DACH_VOLK[volk] ?? '#3a4660';
  teil(g, quader(6.2, 0.35, 6.0), matSteinMoos(), 0.05, 0.175, 0); teil(g, quader(5.6, 0.3, 5.5), matStein(), -0.05, 0.12, 0.05);
  bruchstein(g, 0, 0, 5.0, 5.0, 0.3, 2.4, 11);
  scharte(g, -2.5, 1.5, 0.4, -Math.PI / 2); scharte(g, 2.5, 1.5, -0.6, Math.PI / 2); scharte(g, 0.8, 1.6, -2.5, Math.PI);
  // Eingang: Rundbogen mit Holztür und Laterne
  teil(g, rahmen(1.0, 1.7, 0.2, 0.45), matStein(), 0, 0.3, 2.35);
  teil(g, weltUV(new THREE.ExtrudeGeometry(bogen(1.0, 1.7), { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), 2), matHolzD(), 0, 0.3, 2.45);
  for (const yy of [0.7, 1.5]) teil(g, quader(1.0, 0.1, 0.06), matEisen(), 0, yy, 2.6, false);
  teil(g, quader(0.05, 0.6, 0.05), matEisen(), 1.1, 1.7, 2.55); teil(g, new THREE.BoxGeometry(0.2, 0.3, 0.2), matFenster(), 1.1, 2.4, 2.6, false); teil(g, quader(0.3, 0.06, 0.3), matEisen(), 1.1, 2.7, 2.6);
  // Schaft in Fachwerk, darüber die auskragende Plattform
  obergeschoss(g, 0, 2.7, 0, 4.2, 4.2, 5.5, [2.9]);
  obergeschoss(g, 0, 8.2, 0, 5.3, 5.3, 1.9, [0.95]);
  // Steiles Schieferdach mit Gaube, Spitze und Wetterfahne
  teil(g, pyramide(7.0, 5.4), matDach(dach), 0, 10.1 + 2.7, 0);
  teil(g, quader(1.3, 1.1, 1.0), matPutz(), 0, 10.95, 2.0); teil(g, new THREE.BoxGeometry(0.5, 0.7, 0.05), matFenster(), 0, 11.0, 2.53, false); teil(g, new THREE.BoxGeometry(0.7, 0.9, 0.1), matHolzD(), 0, 11.0, 2.5);
  satteldach(g, 0, 11.5, 2.0, 1.2, 1.5, 0.75, Math.PI / 2, dach, false);
  teil(g, new THREE.CylinderGeometry(0.07, 0.07, 3.2, 6), matGold(), 0, 15.7, 0, false);
  if (stufe < 2) teil(g, new THREE.PlaneGeometry(1.5, 0.9), matFahne(), 0.75, 16.8, 0, false);
  else { const k = teil(g, new THREE.OctahedronGeometry(1, 0), matKristall(), 0, 17.2, 0, false); k.scale.set(0.5, 1.2, 0.5); }
  // Kristalle aus der Mauer, Runenstein vorn links
  kristall(g, 2.55, 1.4, 1.0, 0, -1.1, 0.8); kristall(g, -2.4, 6.2, -1.2, 0.2, 1.1, 0.55);
  teil(g, quader(1.5, 3.3, 0.55), matStein(), -1.9, 1.65, 3.35).rotation.y = 0.12; teil(g, quader(1.7, 0.3, 0.7), matSteinMoos(), -1.9, 0.15, 3.35);
  for (const [x, y] of [[-0.3, 1.0], [-0.1, 1.9], [0.1, 2.5], [-0.2, 0.5]] as number[][]) teil(g, new THREE.BoxGeometry(0.14, 0.34, 0.05), matRune(), -1.9 + x * 1.2, y + 0.3, 3.65, false);
  if (stufe >= 3) { kristall(g, 2.1, 10.3, 2.0, 0.4, -0.6, 0.6); kristall(g, -2.1, 10.3, 2.0, 0.4, 0.6, 0.6); teil(g, new THREE.SphereGeometry(0.18, 8, 6), matGold(), 0, 15.2, 0, false); }
  return verschmelzen(g);
}

/**
 * Wohnhaus im Stil des Konzeptbilds, 3 Ausbaustufen, je Instanz eine von drei Varianten (Dachfarbe, Dachrichtung, Tür- und Schornsteinseite, Beiwerk):
 * I Bruchsteinfuß mit einem Fachwerkgeschoss, II zwei Fachwerkgeschosse (oben auskragend), III Steinhaus mit Fachwerkobergeschoss, Kreuzdach, Eckspitze und Laternen.
 * Grundriss ≈ 4 × 4 Blöcke, Eingang nach +z.
 */
export function glatteHaus(stufe: number, volk = '', v = 0): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), seed = 20 + v * 5 + n;
  const dach = DACH_VOLK[volk] ?? (n >= 3 ? '#3a4660' : ['#8a3a2c', '#6c4a36', '#4a5a72'][v % 3]), ry = v % 2 ? Math.PI / 2 : 0, dx = (v - 1) * 0.75;
  teil(g, quader(4.3, 0.3, 4.3), matSteinMoos(), 0, 0.15, 0);
  const stein = n >= 3 ? 3.0 : 1.9, B = n >= 3 ? 3.8 : 3.6, face = B / 2;
  bruchstein(g, 0, 0, B, B, 0.3, stein, seed);
  // Eingang: Rundbogen mit Holztür, Eisenbändern, Laterne
  teil(g, rahmen(1.0, 1.7, 0.2, 0.45), matStein(), dx, 0.3, face - 0.15);
  teil(g, weltUV(new THREE.ExtrudeGeometry(bogen(1.0, 1.7), { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), 2), matHolzD(), dx, 0.3, face - 0.05);
  for (const yy of [0.7, 1.5]) teil(g, quader(1.0, 0.1, 0.06), matEisen(), dx, yy, face + 0.15, false);
  const lx = dx + (v === 1 ? -1.0 : 1.0);
  teil(g, quader(0.05, 0.55, 0.05), matEisen(), lx, 1.4, face + 0.1); teil(g, new THREE.BoxGeometry(0.2, 0.26, 0.2), matFenster(), lx, 2.0, face + 0.15, false); teil(g, quader(0.28, 0.06, 0.28), matEisen(), lx, 2.28, face + 0.15);
  // Steinfenster im Fuß
  fenster(g, dx + (v === 1 ? 1.2 : -1.2), 1.1, face, 0, 0.5, 0.85, v !== 0);
  fenster(g, face, 1.15, 0.2 * (v - 1), Math.PI / 2, 0.5, 0.85, true); fenster(g, -face, 1.15, -0.2 * (v - 1), -Math.PI / 2, 0.5, 0.85, v === 2);
  let y = 0.3 + stein, rw = B;
  if (n === 1) { obergeschoss(g, 0, y, 0, 3.5, 3.5, 1.7, [0.9]); y += 1.7; rw = 3.5; }
  else if (n === 2) { obergeschoss(g, 0, y, 0, 3.5, 3.5, 2.0, [1.0]); y += 2.0; obergeschoss(g, 0, y, 0, 3.9, 3.9, 1.8, [0.9]); y += 1.8; rw = 3.9; }
  else { obergeschoss(g, 0, y, 0, 4.2, 4.2, 2.4, [1.1]); y += 2.4; rw = 4.2; fenster(g, -1.1, 2.0, face, 0, 0.5, 0.9, true); }
  const h = n === 1 ? 1.9 : n === 2 ? 2.2 : 2.9;
  satteldach(g, 0, y, 0, rw, rw, h, ry, dach);
  if (n >= 3) satteldach(g, 0, y, 0, rw, rw, h, ry + Math.PI / 2, dach);
  // Schornstein auf dem First
  { const cx = ry === 0 ? 1.1 : 0, cz = ry === 0 ? 0 : 1.1; teil(g, quader(0.75, h + 1.3, 0.75), matStein(), cx, y - 0.2 + (h + 1.3) / 2, cz); teil(g, quader(0.95, 0.2, 0.95), matStein(), cx, y + h + 1.1, cz); teil(g, quader(0.55, 0.05, 0.55), matSchatten(), cx, y + h + 1.32, cz, false); }
  // Beiwerk je Variante
  if (v === 0) { teil(g, new THREE.CylinderGeometry(0.34, 0.34, 0.8, 10), matHolzD(), face * -0.6, 0.7, face + 0.55); teil(g, new THREE.CylinderGeometry(0.36, 0.36, 0.06, 10), matEisen(), face * -0.6, 0.45, face + 0.55); }
  else if (v === 1) { teil(g, quader(0.6, 0.55, 0.6), matHolzD(), face * 0.6, 0.57, face + 0.5); teil(g, quader(0.5, 0.45, 0.5), matHolzD(), face * 0.6 + 0.1, 1.07, face + 0.45).rotation.y = 0.5; }
  else { for (let i = 0; i < 3; i++) teil(g, new THREE.CylinderGeometry(0.15, 0.15, 1.2, 8), matHolzD(), -face * 0.55 + i * 0.3, 0.6, face + 0.4).rotation.z = Math.PI / 2; }
  if (n >= 3) { kristall(g, face + 0.05, 2.2, 1.0, 0, -1.0, 0.6); teil(g, new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), matGold(), 0, y + h + 0.5, 0, false); teil(g, new THREE.ConeGeometry(0.16, 0.4, 6), matGold(), 0, y + h + 1.1, 0, false); }
  return verschmelzen(g);
}

const matFarbe = (hex: string, rauh = 0.95) => stoff('farbe' + hex, () => FABRIK.licht({ color: hex, roughness: rauh, metalness: 0 }, 1.2));
const rundholz = (g: THREE.Group, x: number, y: number, z: number, laenge: number, r: number, achseX: boolean, mat: THREE.Material = matHolzD()): void => {
  const m = teil(g, new THREE.CylinderGeometry(r, r, laenge, 8), mat, x, y, z); if (achseX) m.rotation.z = Math.PI / 2; else m.rotation.x = Math.PI / 2;
};
/** Rundturm mit Kegeldach (Silo, Mühle) */
function silo(g: THREE.Group, x: number, z: number, h: number, r: number, dach: string): void {
  bruchstein(g, x, z, r * 2 - 0.2, r * 2 - 0.2, 0.3, 0.9, 40);
  teil(g, new THREE.CylinderGeometry(r, r * 1.05, h, 20), matPutz(), x, 1.2 + h / 2, z); for (const f of [0.35, 0.7]) teil(g, new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.14, 20), matHolzD(), x, 1.2 + h * f, z);
  teil(g, kegel(r * 1.3, r * 2.4, 20), matDach(dach), x, 1.2 + h + r * 1.2, z); teil(g, new THREE.CylinderGeometry(r * 1.3, r * 1.3, 0.1, 20), matDach(dach), x, 1.22 + h, z);
  teil(g, new THREE.BoxGeometry(0.4, 0.5, 0.06), matFenster(), x, 1.2 + h * 0.6, z + r + 0.02, false);
}
/**
 * Bauernhof (6 × 6): Feldstreifen, Scheune in Fachwerk mit großem Tor und Heuboden, Zaun, Heuballen; II: Silo; III: Windmühle mit Flügeln.
 */
export function glatterHof(stufe: number, volk = '', v = 0): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), dach = DACH_VOLK[volk] ?? ['#8a3a2c', '#6c4a36', '#5a4a3a'][v % 3];
  teil(g, quader(6.2, 0.2, 6.2), matSteinMoos(), 0, 0.1, 0);
  // Felder: Furchenstreifen in Gold und Grün
  for (let i = 0; i < 6; i++) { const farbe = ['#b8a040', '#7a9a3a', '#c9b04a', '#6a8a34', '#9a8a3a', '#8aa63e'][(i + v) % 6]; teil(g, quader(2.3, 0.22, 0.42), matFarbe('#4a3524', 1), 1.55, 0.3, -2.2 + i * 0.85 + 0.2, false); for (let k = 0; k < 6; k++) teil(g, new THREE.BoxGeometry(0.25 + 0.05 * ((i + k) % 3), 0.34, 0.3), matFarbe(farbe), 0.45 + k * 0.4 + 0.2, 0.45, -2.2 + i * 0.85 + 0.2, false); }
  // Scheune: Steinfuß, Fachwerkwand, Satteldach, Tor
  bruchstein(g, -1.4, -1.2, 3.6, 2.8, 0.2, 0.7, 45 + v);
  obergeschoss(g, -1.4, 0.9, -1.2, 3.4, 2.6, 1.9, [1.1]);
  satteldach(g, -1.4, 2.8, -1.2, 3.4, 2.6, 1.6, 0, dach);
  for (const sg of [-1, 1]) { const t = teil(g, quader(0.62, 1.7, 0.08), matHolzD(), -1.4 + sg * 0.33, 0.9 + 0.85, 0.2); void t; teil(g, quader(0.08, 1.9, 0.1), matHolzD(), -1.4 + sg * 0.33, 0.9 + 0.85, 0.24); for (const d of [-1, 1]) { const b = teil(g, new THREE.BoxGeometry(0.07, 1.9, 0.08), matHolzD(), -1.4 + sg * 0.33, 1.75, 0.25); b.rotation.z = d * 0.32; } }
  teil(g, quader(1.6, 0.14, 0.2), matHolzD(), -1.4, 2.68, 0.22);
  // Heu, Zaun, Fass
  for (let i = 0; i < 3; i++) teil(g, new THREE.CylinderGeometry(0.34, 0.34, 0.5, 12), matFarbe('#cbb25a'), 0.2 + i * 0.7, 0.45, 2.55, false).rotation.z = Math.PI / 2;
  for (let i = 0; i < 9; i++) teil(g, quader(0.1, 0.8, 0.1), matHolzD(), -2.8 + i * 0.7, 0.2, 2.85); teil(g, quader(6.0, 0.08, 0.08), matHolzD(), 0, 0.55, 2.85); teil(g, quader(6.0, 0.08, 0.08), matHolzD(), 0, 0.85, 2.85);
  if (n >= 2) silo(g, 2.4, -2.3, 2.6, 0.85, dach);
  if (n >= 3) { // Windmühle: Steinturm mit Haube und vier Flügeln
    bruchstein(g, -2.3, 1.2, 1.5, 1.5, 0.2, 3.2, 52); teil(g, kegel(1.15, 1.8, 16), matDach(dach), -2.3, 4.3, 1.2);
    const fl = new THREE.Group(); fl.position.set(-2.3, 3.5, 2.05); g.add(fl);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4, arm = teil(fl, quader(0.12, 2.0, 0.08), matHolzD(), Math.cos(a + Math.PI / 2) * 0.0, 0, 0); arm.rotation.z = a; arm.position.set(-Math.sin(a) * 1.0, Math.cos(a) * 1.0, 0); const sb = teil(fl, quader(0.55, 1.3, 0.04), matPutz(), 0, 0, 0.04); sb.rotation.z = a; sb.position.set(-Math.sin(a) * 1.4 - Math.cos(a) * 0.3, Math.cos(a) * 1.4 - Math.sin(a) * 0.3, 0.04); }
    kristall(g, 2.9, 0.4, 2.4, 0, -0.9, 0.5);
  }
  return verschmelzen(g);
}
/**
 * Fischerhütte (4 × 4): Hütte auf Stelzen mit Bretterwand und Schindeldach, Steg, Trockengestell mit Netz, Boot; II: Balkon und Fenster; III: Schornstein und Laterne.
 */
export function glatteFischerhuette(stufe: number, volk = '', v = 0): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), dach = DACH_VOLK[volk] ?? ['#6a5a3a', '#4a5a4a', '#7a5a3a'][v % 3];
  for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.1], [1.3, 1.1]]) teil(g, new THREE.CylinderGeometry(0.14, 0.17, 1.4, 8), matHolzD(), x, 0.7, z);
  teil(g, quader(3.2, 0.2, 3.0), matHolzD(), 0, 1.4, -0.1);
  // Bretterwand: senkrechte Bohlen
  for (const [w, d, x, z] of [[3.0, 0.12, 0, -1.4], [3.0, 0.12, 0, 1.2], [0.12, 2.6, -1.4, -0.1], [0.12, 2.6, 1.4, -0.1]] as number[][]) teil(g, quader(w, 2.0, d), matHolzD(), x, 1.5, z);
  for (const [x, z] of [[-1.5, -1.4], [1.5, -1.4], [-1.5, 1.2], [1.5, 1.2]]) teil(g, quader(0.18, 2.1, 0.18), matHolz(), x, 1.5, z);
  satteldach(g, 0, 3.5, -0.1, 3.2, 3.0, 1.5, v % 2 ? Math.PI / 2 : 0, dach, false);
  const tx = n >= 2 ? -0.5 : 0;
  teil(g, rahmen(0.8, 1.5, 0.12, 0.3), matHolz(), tx, 1.6, 1.15); teil(g, quader(0.8, 1.5, 0.1), matHolzD(), tx, 1.6, 1.22);
  fenster(g, 0.9, 2.1, 1.2, 0, 0.5, 0.7, true); fenster(g, 1.4, 2.1, -0.1, Math.PI / 2, 0.5, 0.7, false);
  // Steg, Trockengestell, Boot
  for (let i = 0; i < 6; i++) teil(g, quader(1.0, 0.1, 0.38), matHolzD(), -0.2 + (i - 2) * 0.0, 0.5 - 0.0, 1.9 + i * 0.42).position.y = 1.0 - i * 0.0;
  for (const sx of [-1, 1]) teil(g, quader(0.1, 1.5, 0.1), matHolz(), -2.2 + sx * 0.0 + (sx > 0 ? 0.8 : 0), 0.75, 0.2);
  teil(g, quader(0.9, 0.08, 0.08), matHolz(), -1.8, 1.5, 0.2); for (let i = 0; i < 4; i++) teil(g, quader(0.05, 0.8, 0.05), matFarbe('#7f8fa0'), -2.1 + i * 0.22, 1.05, 0.2, false);
  { const s = new THREE.Shape(); s.moveTo(-0.9, 0); s.lineTo(0.9, 0); s.quadraticCurveTo(1.4, 0.15, 1.5, 0.45); s.lineTo(-1.5, 0.45); s.quadraticCurveTo(-1.4, 0.15, -0.9, 0); const bg = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false }); bg.translate(0, 0, -0.35); const boot = teil(g, bg, matHolzD(), 1.9, 0.2, 1.7); boot.rotation.y = 0.3 + v * 0.25; }
  if (n >= 2) { teil(g, quader(1.4, 0.12, 0.8), matHolzD(), 0.8, 2.75, 1.7); for (const x of [0.2, 1.4]) teil(g, quader(0.08, 0.5, 0.08), matHolz(), x, 3.0, 2.05); teil(g, quader(1.4, 0.06, 0.06), matHolz(), 0.8, 3.25, 2.05); }
  if (n >= 3) { teil(g, quader(0.6, 2.6, 0.6), matStein(), -0.9, 3.4, -0.9); teil(g, quader(0.8, 0.18, 0.8), matStein(), -0.9, 4.8, -0.9); teil(g, new THREE.BoxGeometry(0.2, 0.26, 0.2), matFenster(), 1.4, 2.2, 1.5, false); teil(g, quader(0.05, 0.6, 0.05), matEisen(), 1.4, 1.5, 1.5); kristall(g, -2.0, 0.3, 1.6, 0, 0.8, 0.5); }
  return verschmelzen(g);
}
/**
 * Holzfällerhütte (5 × 6): Blockhaus aus Rundhölzern, Satteldach, Hackklotz mit Axt, Holzstapel, Sägebock; II: Anbau mit Pultdach; III: zweiter Raum mit Laterne und Kristall.
 */
export function glatterHolzfaeller(stufe: number, volk = '', v = 0): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), dach = DACH_VOLK[volk] ?? ['#4a5a3a', '#5a4a36', '#3a4660'][v % 3];
  teil(g, quader(5.2, 0.2, 6.2), matSteinMoos(), 0, 0.1, 0);
  const W = 3.4, D = 3.0, x0 = -0.5, z0 = -1.0, reihen = 6;
  bruchstein(g, x0, z0, W + 0.2, D + 0.2, 0.2, 0.3, 60);
  for (let i = 0; i < reihen; i++) { const y = 0.65 + i * 0.36, versatz = (i % 2) * 0.12; for (const sg of [-1, 1]) { rundholz(g, x0, y, z0 + sg * D / 2, W + 0.3 + versatz, 0.19, true); rundholz(g, x0 + sg * W / 2, y, z0, D + 0.3 - versatz, 0.19, false); } }
  satteldach(g, x0, 0.65 + reihen * 0.36 - 0.2, z0, W + 0.1, D + 0.2, 1.6, 0, dach, true);
  teil(g, rahmen(0.8, 1.4, 0.12, 0.3), matHolz(), x0 + (v - 1) * 0.5, 0.55, z0 + D / 2 - 0.1); teil(g, quader(0.8, 1.4, 0.1), matHolzD(), x0 + (v - 1) * 0.5, 0.55, z0 + D / 2 + 0.05);
  fenster(g, x0 + 1.0 - (v - 1) * 0.3, 1.1, z0 + D / 2 + 0.12, 0, 0.5, 0.6, true);
  // Schornstein
  teil(g, quader(0.6, 2.6, 0.6), matStein(), x0 + 1.1, 2.1, z0 - 0.6); teil(g, quader(0.8, 0.16, 0.8), matStein(), x0 + 1.1, 3.4, z0 - 0.6);
  // Holzstapel (rechts), Hackklotz mit Axt, Sägebock
  for (let r = 0; r < 4; r++) for (let i = 0; i < 5 - r; i++) rundholz(g, 1.8, 0.3 + r * 0.34, -2.2 + i * 0.36 + r * 0.18, 1.0, 0.17, true, matHolz());
  teil(g, new THREE.CylinderGeometry(0.34, 0.36, 0.5, 12), matHolz(), 1.4, 0.45, 1.6); { const ax = teil(g, quader(0.08, 0.55, 0.08), matHolzD(), 1.4, 0.8, 1.6); ax.rotation.z = 0.5; teil(g, quader(0.22, 0.2, 0.05), matEisen(), 1.55, 0.98, 1.6); }
  for (const sg of [-1, 1]) { const b = teil(g, quader(0.1, 0.9, 0.1), matHolzD(), -1.9 + sg * 0.35, 0.5, 2.1); b.rotation.x = sg * 0.35; } rundholz(g, -1.9, 0.78, 2.1, 1.1, 0.12, true);
  if (n >= 2) { teil(g, quader(1.6, 1.3, 2.2), matHolzD(), x0 + W / 2 + 0.9, 0.85, z0 + 0.2); const p = teil(g, new THREE.BoxGeometry(2.0, 0.14, 2.6), matDach(dach), x0 + W / 2 + 0.95, 1.65, z0 + 0.2); p.rotation.z = -0.18; for (let i = 0; i < 4; i++) rundholz(g, x0 + W / 2 + 1.0, 0.3 + (i % 2) * 0.34, z0 - 0.5 + i * 0.4, 1.2, 0.16, true, matHolz()); }
  if (n >= 3) { teil(g, quader(0.05, 0.7, 0.05), matEisen(), x0 - 1.8, 1.6, z0 + 1.4); teil(g, new THREE.BoxGeometry(0.22, 0.28, 0.22), matFenster(), x0 - 1.8, 2.15, z0 + 1.4, false); teil(g, quader(0.3, 0.06, 0.3), matEisen(), x0 - 1.8, 2.45, z0 + 1.4); kristall(g, -2.3, 0.3, -2.5, 0, 0.9, 0.6); for (let i = 0; i < 6; i++) rundholz(g, -1.4 + i * 0.3, 0.2, -2.7, 0.9, 0.15, false, matHolz()); }
  return verschmelzen(g);
}

// ---------- Rohstoffgebäude im Stil der Burg: Steinbruch, Kristallmine, Erzmine, Sägewerk ----------
const matErz = () => stoff('erz', () => FABRIK.licht({ color: '#7a4a3a', roughness: 0.8, metalness: 0.25 }, 1.2));
const matKristallGlut = () => stoff('kristallglut', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#7fe9ff').multiplyScalar(1.5), toneMapped: false }));
/** Lore auf Schienen: Eisenkasten mit Rädern, gefüllt mit Erz (erz) oder leuchtenden Kristallen */
function lore(g: THREE.Group, x: number, z: number, ry: number, erz: boolean): void {
  const l = new THREE.Group(); l.position.set(x, 0.3, z); l.rotation.y = ry; g.add(l);
  teil(l, quader(0.9, 0.5, 0.6), matEisen(), 0, 0.15, 0); for (const sx of [-0.3, 0.3]) for (const sz of [-0.34, 0.34]) { const r = teil(l, new THREE.CylinderGeometry(0.12, 0.12, 0.06, 10), matEisen(), sx, 0.05, sz); r.rotation.x = Math.PI / 2; }
  for (let i = 0; i < 4; i++) { const k = teil(l, erz ? new THREE.DodecahedronGeometry(0.17, 0) : new THREE.OctahedronGeometry(0.17, 0), erz ? matErz() : matKristallGlut(), -0.28 + i * 0.19, 0.5 + (i % 2) * 0.08, ((i * 7) % 3 - 1) * 0.1, !erz ? false : true); k.rotation.set(i, i * 2, 0); if (!erz) k.scale.y = 1.7; }
}
function schienen(g: THREE.Group, x: number, z0: number, z1: number): void {
  for (const sx of [-0.25, 0.25]) teil(g, quader(0.06, 0.06, Math.abs(z1 - z0)), matEisen(), x + sx, 0.25, (z0 + z1) / 2, false);
  for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z += 0.45) teil(g, quader(0.7, 0.06, 0.1), matHolzD(), x, 0.2, z, false);
}
/** Stolleneingang: Steinportal oder Holzrahmen mit dunkler Öffnung, Laterne */
function stollen(g: THREE.Group, x: number, z: number, breite: number, hoehe: number, holz: boolean): void {
  if (holz) { for (const sg of [-1, 1]) teil(g, quader(0.22, hoehe, 0.22), matHolz(), x + sg * breite / 2, hoehe / 2, z); teil(g, quader(breite + 0.6, 0.24, 0.3), matHolz(), x, hoehe, z); for (const sg of [-1, 1]) { const b = teil(g, quader(0.12, 0.7, 0.12), matHolz(), x + sg * (breite / 2 - 0.2), hoehe - 0.25, z); b.rotation.z = sg * 0.7; } }
  else teil(g, rahmen(breite, hoehe, 0.3, 0.6), matStein(), x, 0, z - 0.2);
  teil(g, new THREE.ShapeGeometry(bogen(breite, hoehe), 10), matSchatten(), x, 0, z - 0.02, false);
}
function laterneStab(g: THREE.Group, x: number, z: number, h = 1.6): void { teil(g, quader(0.06, h, 0.06), matEisen(), x, h / 2, z); teil(g, new THREE.BoxGeometry(0.2, 0.26, 0.2), matFenster(), x, h + 0.13, z, false); teil(g, quader(0.28, 0.06, 0.28), matEisen(), x, h + 0.3, z); }
/**
 * Steinbruch (4 × 4): in Stufen abgetragene Felswand, gehauene Quader, Holzkran mit Seil und Block, Werkzeughütte; II: Schienenkarren; III: Steinmetzhütte mit Bogentür und Kristalladern.
 */
export function glatterSteinbruch(stufe: number, volk = '', v = 0): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), dach = DACH_VOLK[volk] ?? '#5a4a3a';
  teil(g, quader(4.4, 0.3, 4.4), matSteinMoos(), 0, 0.15, 0);
  bruchstein(g, -0.3, -1.0, 3.6, 2.0, 0.3, 1.5, 70 + v); bruchstein(g, -0.9, -1.2, 2.4, 1.6, 1.8, 1.0, 72 + v); bruchstein(g, -1.3, -1.3, 1.4, 1.2, 2.8, 0.8, 74 + v);
  for (let i = 0; i < 7; i++) { const b = teil(g, quader(0.5 + (i % 3) * 0.2, 0.34, 0.4 + (i % 2) * 0.2), matSteinHell(), 0.6 + (i % 4) * 0.5 - 0.9, 0.3 + 0.17, 0.5 + Math.floor(i / 4) * 0.5, true); b.rotation.y = i * 0.5; }
  for (let i = 0; i < 4; i++) { const b = teil(g, quader(0.7, 0.4, 0.5), matSteinHell(), 1.2 + (i % 2) * 0.6, 0.5 + Math.floor(i / 2) * 0.4, 1.5 + (i % 2) * 0.1, true); b.rotation.y = 0.2 * i; }
  // Kran: A-Gerüst, Ausleger, Seil und hängender Quader
  const cx = 1.3, cz = -0.9;
  for (const sg of [-1, 1]) { const b = teil(g, quader(0.14, 2.6, 0.14), matHolz(), cx + sg * 0.35, 1.5, cz); b.rotation.z = -sg * 0.18; }
  teil(g, quader(0.9, 0.14, 0.14), matHolz(), cx, 2.7, cz); const arm = teil(g, quader(2.0, 0.12, 0.12), matHolz(), cx - 0.8, 2.75, cz); arm.rotation.z = 0.05;
  teil(g, new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6), matFarbe('#8a7a5a'), cx - 1.6, 2.0, cz, false); teil(g, quader(0.5, 0.35, 0.4), matSteinHell(), cx - 1.6, 1.1, cz);
  // Werkzeughütte mit Pultdach
  teil(g, quader(1.3, 1.1, 1.0), matHolzD(), -1.4, 0.85, 1.3); const dp = teil(g, new THREE.BoxGeometry(1.6, 0.12, 1.3), matDach(dach), -1.4, 1.5, 1.3); dp.rotation.z = 0.2;
  if (n >= 2) { schienen(g, 0.2, 0.4, 2.2); lore(g, 0.2, 1.1, 0, false); lore(g, 0.2, 1.1, 0, true); teil(g, quader(0.9, 0.3, 0.7), matSteinHell(), 0.2, 0.55, 1.1); }
  if (n >= 3) { bruchstein(g, 1.5, 1.3, 1.5, 1.4, 0.3, 1.5, 80); teil(g, rahmen(0.6, 1.0, 0.12, 0.3), matStein(), 1.5, 0.3, 2.0); teil(g, new THREE.ShapeGeometry(bogen(0.6, 1.0), 10), matSchatten(), 1.5, 0.3, 2.03, false); satteldach(g, 1.5, 1.8, 1.3, 1.5, 1.4, 0.8, Math.PI / 2, dach, false); laterneStab(g, 0.6, 2.0); kristall(g, -2.0, 0.3, 0.2, 0, 0.9, 0.6); }
  return verschmelzen(g);
}
/**
 * Kristallmine (4 × 4): Felshügel mit Holzstollen, Schienen mit Kristallkarren, wachsende Kristallgruppen, Laternen; II: Förderwinde mit Dach; III: Steinportal, leuchtende Adern, große Kristalle.
 */
export function glatteKristallmine(stufe: number, volk = '', v = 0): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), dach = DACH_VOLK[volk] ?? '#3a4660';
  teil(g, quader(4.4, 0.3, 4.4), matSteinMoos(), 0, 0.15, 0);
  bruchstein(g, 0, -0.9, 3.8, 2.4, 0.3, 1.6, 90 + v); bruchstein(g, 0.2, -1.2, 2.8, 1.8, 1.9, 0.9, 92 + v); bruchstein(g, 0.3, -1.4, 1.6, 1.2, 2.8, 0.7, 94 + v);
  stollen(g, 0, 0.3, 1.3, 1.5, n < 3); if (n >= 3) { for (let i = 0; i < 5; i++) kristall(g, -1.5 + i * 0.75, 1.2 + (i % 2) * 0.8, 0.3, 0.4, 0, 0.4); }
  schienen(g, 0, 0.3, 2.1); lore(g, 0, 1.4, 0, false);
  kristall(g, -1.5, 0.3, 1.3, 0.2, 0.3, n >= 3 ? 1.1 : 0.7); kristall(g, 1.6, 0.3, 1.0, 0.1, -0.4, n >= 2 ? 1.0 : 0.6); kristall(g, 1.2, 0.3, -1.6, 0, 0.3, 0.8); kristall(g, -1.3, 2.1, -1.0, 0.3, 0.2, 0.5); if (n >= 2) kristall(g, 0, 3.4, -1.4, 0, 0, 0.9);
  laterneStab(g, -0.95, 0.5); laterneStab(g, 0.95, 0.5);
  if (n >= 2) { // Förderwinde: Holzgerüst mit Dach, Seilrolle
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) teil(g, quader(0.14, 1.9, 0.14), matHolz(), 1.45 + sx * 0.4, 0.95, 1.5 + sz * 0.35);
    teil(g, quader(1.2, 0.12, 0.9), matHolzD(), 1.45, 1.9, 1.5); teil(g, kegel(0.9, 0.9, 4), matDach(dach), 1.45, 2.4, 1.5).rotation.y = Math.PI / 4; const w = teil(g, new THREE.CylinderGeometry(0.28, 0.28, 0.7, 12), matHolz(), 1.45, 1.4, 1.5); w.rotation.z = Math.PI / 2;
  }
  return verschmelzen(g);
}
/**
 * Erzmine (4 × 4): Fördergerüst (Holzturm mit Rad) über dem Schacht, Halde aus Erzbrocken, Karren auf Schienen, Förderhaus; II: zweites Rad und Stützen; III: Steinhaus mit Schornstein und Lampen.
 */
export function glatteErzmine(stufe: number, volk = '', v = 0): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), dach = DACH_VOLK[volk] ?? '#4a4a52';
  teil(g, quader(4.4, 0.3, 4.4), matSteinMoos(), 0, 0.15, 0);
  bruchstein(g, 0.6, -1.0, 2.8, 1.8, 0.3, 1.0, 100 + v); stollen(g, 0.6, -0.05, 1.0, 1.3, true);
  schienen(g, 0.6, -0.05, 1.9); lore(g, 0.6, 1.0, 0, true);
  // Fördergerüst: vier Streben, Querriegel, Seilrad
  const gx = -1.2, gz = -0.6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const b = teil(g, quader(0.14, 3.6, 0.14), matHolz(), gx + sx * 0.55, 1.9, gz + sz * 0.45); b.rotation.z = -sx * 0.1; b.rotation.x = sz * 0.07; }
  for (const y of [1.0, 2.0, 3.0]) teil(g, quader(1.1, 0.1, 0.1), matHolz(), gx, y, gz + 0.45).rotation.z = 0;
  teil(g, quader(1.0, 0.12, 1.0), matHolzD(), gx, 3.7, gz);
  const rad = teil(g, new THREE.TorusGeometry(0.5, 0.06, 6, 20), matEisen(), gx, 3.95, gz); void rad; for (let k = 0; k < 6; k++) { const sp = teil(g, quader(0.04, 1.0, 0.04), matEisen(), gx, 3.95, gz); sp.rotation.z = k * Math.PI / 6; }
  teil(g, new THREE.CylinderGeometry(0.03, 0.03, 2.6, 6), matFarbe('#6a5a44'), gx, 2.2, gz, false);
  if (n >= 2) { const r2 = teil(g, new THREE.TorusGeometry(0.4, 0.05, 6, 18), matEisen(), gx + 0.2, 3.2, gz - 0.5); void r2; teil(g, quader(0.12, 2.8, 0.12), matHolz(), gx, 1.5, gz - 0.85); }
  for (let i = 0; i < 9; i++) { const e = teil(g, new THREE.DodecahedronGeometry(0.25 + (i % 3) * 0.08, 0), matErz(), 1.2 + (i % 3) * 0.4 - 0.2, 0.4 + Math.floor(i / 3) * 0.26, -1.4 + (i % 2) * 0.4 + Math.floor(i / 3) * 0.1); e.rotation.set(i, i * 1.7, 0); }
  teil(g, quader(1.3, 1.0, 1.1), matHolzD(), 1.3, 0.8, 1.35); teil(g, new THREE.BoxGeometry(1.6, 0.12, 1.4), matDach(dach), 1.3, 1.45, 1.35).rotation.z = 0.15;
  if (n >= 3) { teil(g, quader(0.6, 2.2, 0.6), matStein(), 1.9, 1.9, 1.7); teil(g, quader(0.8, 0.16, 0.8), matStein(), 1.9, 3.1, 1.7); laterneStab(g, -0.2, 1.4); laterneStab(g, 1.3, 0.3); kristall(g, -2.0, 0.3, 1.0, 0, 0.8, 0.5); }
  return verschmelzen(g);
}
/**
 * Sägewerk (5 × 4): offene Holzhalle auf Pfosten mit Satteldach, Sägegatter mit Stamm, Rundholz- und Brettstapel, Wasserrad am Gerinne; II: zweiter Schuppen und Brettlager; III: Steinfuß, Kran, Schornstein.
 */
export function glatteSaegewerk(stufe: number, volk = '', v = 0): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), dach = DACH_VOLK[volk] ?? ['#6a5a3a', '#5a4a36', '#4a5a3a'][v % 3];
  teil(g, quader(5.4, 0.2, 4.4), matSteinMoos(), 0, 0.1, 0);
  if (n >= 3) bruchstein(g, -0.4, -0.4, 3.4, 2.2, 0.2, 0.6, 110);
  const hx = -0.4, hz = -0.4, y0 = n >= 3 ? 0.8 : 0.2;
  for (const [x, z] of [[-1.5, -1.2], [1.5, -1.2], [-1.5, 0.4], [1.5, 0.4]]) teil(g, quader(0.2, 2.3, 0.2), matHolz(), hx + x, y0 + 1.15, hz + z);
  for (const z of [-1.2, 0.4]) teil(g, quader(3.3, 0.16, 0.18), matHolz(), hx, y0 + 2.2, hz + z); teil(g, quader(0.16, 0.16, 1.8), matHolz(), hx - 1.5, y0 + 2.2, hz - 0.4); teil(g, quader(0.16, 0.16, 1.8), matHolz(), hx + 1.5, y0 + 2.2, hz - 0.4);
  satteldach(g, hx, y0 + 2.3, hz - 0.4, 3.6, 2.2, 1.2, 0, dach, false);
  teil(g, quader(2.6, 0.12, 0.8), matHolzD(), hx, y0 + 0.5, hz - 0.4); rundholz(g, hx, y0 + 0.72, hz - 0.4, 2.4, 0.2, true, matHolz()); // Werkbank mit Stamm
  teil(g, quader(0.9, 1.5, 0.08), matEisen(), hx + 0.3, y0 + 1.5, hz - 0.1); for (let i = 0; i < 6; i++) teil(g, quader(0.06, 1.3, 0.04), matFarbe('#9aa2ac', 0.5), hx + 0.0 + i * 0.12, y0 + 1.5, hz - 0.06, false); // Gattersäge
  // Rundholz- und Brettstapel
  for (let r = 0; r < 4; r++) for (let i = 0; i < 4 - r; i++) rundholz(g, 2.0, 0.35 + r * 0.34, -1.5 + i * 0.4 + r * 0.2, 1.2, 0.17, true, matHolz());
  for (let i = 0; i < 6; i++) teil(g, quader(1.6, 0.06, 0.5), matFarbe(i % 2 ? '#c9a878' : '#b89868'), -1.9, 0.3 + i * 0.075, 1.5);
  // Wasserrad: Radreifen, Speichen, Schaufeln; Gerinne
  const rad = new THREE.Group(); rad.position.set(-2.55, 1.0, -0.4); g.add(rad);
  for (const sz of [-0.3, 0.3]) { const t = teil(rad, new THREE.TorusGeometry(0.9, 0.06, 6, 24), matHolz(), 0, 0, sz); t.rotation.y = 0; }
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 8, sp = teil(rad, quader(0.07, 1.8, 0.07), matHolz(), 0, 0, 0); sp.rotation.z = a; const b2 = teil(rad, quader(0.14, 0.3, 0.7), matHolzD(), Math.cos(a * 2) * 0.92, Math.sin(a * 2) * 0.92, 0); b2.rotation.z = a * 2; }
  teil(rad, quader(0.14, 0.14, 0.9), matEisen(), 0, 0, 0); teil(g, quader(1.6, 0.14, 0.5), matHolzD(), -2.2, 2.0, -0.4); teil(g, quader(0.14, 0.5, 0.5), matHolz(), -1.45, 1.8, -0.4);
  if (n >= 2) { teil(g, quader(1.4, 1.2, 1.2), matHolzD(), 1.9, 0.8, 1.5); teil(g, new THREE.BoxGeometry(1.7, 0.12, 1.5), matDach(dach), 1.9, 1.5, 1.5).rotation.z = -0.15; }
  if (n >= 3) { teil(g, quader(0.6, 2.8, 0.6), matStein(), 0.8, 2.0, 1.4); teil(g, quader(0.8, 0.16, 0.8), matStein(), 0.8, 3.45, 1.4); laterneStab(g, -0.2, 1.8); kristall(g, 2.2, 0.3, -1.9, 0, 0.7, 0.5); }
  return verschmelzen(g);
}

// ---------- Werkstatt, Schmelze, Schleiferei ----------
const matOfenglut = () => stoff('ofenglut', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a2a').multiplyScalar(1.5), toneMapped: false }));
const matKupfer = () => stoff('kupfer', () => FABRIK.licht({ color: '#b3703c', roughness: 0.45, metalness: 0.7 }, 1.2));
/** Zahnrad: Ring, Speichen und Zähne, senkrecht an einer Wand (Blick +z) */
function zahnrad(g: THREE.Group, x: number, y: number, z: number, r: number, mat: THREE.Material = matEisen()): void {
  teil(g, new THREE.TorusGeometry(r, r * 0.12, 6, 20), mat, x, y, z);
  for (let k = 0; k < 4; k++) { const sp = teil(g, quader(r * 0.1, r * 2, r * 0.1), mat, x, y, z); sp.rotation.z = k * Math.PI / 4; }
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, zh = teil(g, quader(r * 0.26, r * 0.3, r * 0.14), mat, x + Math.cos(a) * (r + r * 0.12), y + Math.sin(a) * (r + r * 0.12), z); zh.rotation.z = a; }
  teil(g, new THREE.CylinderGeometry(r * 0.18, r * 0.18, r * 0.3, 8), mat, x, y, z).rotation.x = Math.PI / 2;
}
/**
 * Erfinderwerkstatt (7 × 6): Steinsockel mit großem Rundbogentor, Fachwerkobergeschoss, Kreuzdach, Schornstein, Zahnrad und Kupferrohre an der Fassade, Kran mit Seil, Werkbank im Freien, Kristalllaternen.
 */
export function glatteWerkstatt(volk = '', v = 0): THREE.Group {
  const g = new THREE.Group(), dach = DACH_VOLK[volk] ?? ['#3a4660', '#5a4a36', '#4a3a52'][v % 3];
  teil(g, quader(7.2, 0.3, 6.2), matSteinMoos(), 0, 0.15, 0);
  bruchstein(g, -0.4, -0.4, 5.2, 4.4, 0.3, 2.6, 120 + v);
  // Großes Werkstatttor: Bogen mit zwei Flügeln und Eisenbändern
  teil(g, rahmen(1.7, 2.1, 0.22, 0.5), matStein(), -0.4 + (v - 1) * 0.6, 0.3, 1.65); for (const sg of [-1, 1]) { teil(g, quader(0.84, 2.0, 0.1), matHolzD(), -0.4 + (v - 1) * 0.6 + sg * 0.43, 1.3, 1.85); for (const yy of [0.8, 1.6]) teil(g, quader(0.84, 0.08, 0.06), matEisen(), -0.4 + (v - 1) * 0.6 + sg * 0.43, yy + 0.3, 1.92); }
  fenster(g, -2.0, 1.6, 1.8, 0, 0.5, 0.9, true); fenster(g, 1.4, 1.6, 1.8, 0, 0.5, 0.9, true); fenster(g, 2.2, 1.7, -0.4, Math.PI / 2, 0.5, 0.9, true); fenster(g, -3.0, 1.7, -0.4, -Math.PI / 2, 0.5, 0.9, false);
  obergeschoss(g, -0.4, 2.9, -0.4, 5.4, 4.6, 2.3, [1.1]);
  satteldach(g, -0.4, 5.2, -0.4, 5.4, 4.6, 2.5, 0, dach); satteldach(g, -0.4, 5.2, -0.4, 4.6, 4.6, 2.1, Math.PI / 2, dach, false);
  teil(g, quader(0.9, 3.4, 0.9), matStein(), 1.4, 6.6, -1.6); teil(g, quader(1.1, 0.2, 1.1), matStein(), 1.4, 8.4, -1.6); teil(g, quader(0.7, 0.05, 0.7), matSchatten(), 1.4, 8.62, -1.6, false);
  zahnrad(g, -2.7, 4.0, 1.95, 0.7, matKupfer()); zahnrad(g, -1.7, 3.5, 1.95, 0.42, matEisen());
  for (const yy of [3.1, 3.4]) { const r = teil(g, new THREE.CylinderGeometry(0.07, 0.07, 3.0, 8), matKupfer(), 0.8, yy, 2.05); r.rotation.z = Math.PI / 2; } teil(g, new THREE.CylinderGeometry(0.09, 0.09, 1.4, 8), matKupfer(), 2.2, 3.2, 2.05);
  // Kran an der rechten Seite
  teil(g, quader(0.16, 3.2, 0.16), matHolz(), 3.4, 1.6, 1.0); teil(g, quader(1.8, 0.14, 0.14), matHolz(), 2.6, 3.2, 1.0); teil(g, new THREE.CylinderGeometry(0.03, 0.03, 1.3, 6), matFarbe('#8a7a5a'), 1.8, 2.55, 1.0, false); teil(g, quader(0.4, 0.3, 0.4), matKupfer(), 1.8, 1.8, 1.0);
  // Werkbank, Fässer, Laternen
  teil(g, quader(1.6, 0.1, 0.7), matHolzD(), -2.9, 0.85, 2.7); for (const sx of [-0.7, 0.7]) teil(g, quader(0.1, 0.55, 0.6), matHolz(), -2.9 + sx, 0.55, 2.7); teil(g, new THREE.CylinderGeometry(0.3, 0.3, 0.7, 10), matHolzD(), 2.3, 0.65, 2.7);
  laterneStab(g, -1.6, 2.3, 1.8); laterneStab(g, 0.8 + (v - 1) * 0.6, 2.3, 1.8); kristall(g, 3.0, 0.3, 2.6, 0, -0.9, 0.6);
  return verschmelzen(g);
}
/**
 * Schmelze (4 × 4): Steinofen mit glühender Öffnung, hoher Schornstein, Amboss, Blasebalg, Erz- und Barrenstapel; II: zweiter Schornstein und Dach über dem Hof; III: Hochofenturm mit Glutschlitzen und Rohrgerüst.
 */
export function glatteSchmelze(stufe: number, volk = '', v = 0): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), dach = DACH_VOLK[volk] ?? '#4a4a52';
  teil(g, quader(4.4, 0.3, 4.4), matSteinMoos(), 0, 0.15, 0);
  bruchstein(g, -0.4, -0.7, 3.0, 2.6, 0.3, 1.9, 130 + v);
  teil(g, rahmen(1.0, 1.1, 0.22, 0.4), matStein(), -0.4, 0.3, 0.55); teil(g, new THREE.ShapeGeometry(bogen(1.0, 1.1), 10), matOfenglut(), -0.4, 0.3, 0.6, false); teil(g, quader(1.4, 0.1, 0.5), matEisen(), -0.4, 0.3, 0.85);
  satteldach(g, -0.4, 2.2, -0.7, 3.0, 2.6, 1.2, 0, dach, false);
  const hoch = n >= 3 ? 5.8 : 4.2;
  teil(g, quader(0.9, hoch, 0.9), matStein(), 0.5, 1.9 + hoch / 2, -1.3); teil(g, quader(1.15, 0.2, 1.15), matStein(), 0.5, 1.9 + hoch, -1.3); teil(g, quader(0.65, 0.05, 0.65), matSchatten(), 0.5, 2.02 + hoch, -1.3, false);
  if (n >= 2) { teil(g, quader(0.7, hoch - 1.2, 0.7), matStein(), -1.7, 2.2 + (hoch - 1.2) / 2, -1.5); teil(g, quader(0.9, 0.18, 0.9), matStein(), -1.7, 2.2 + hoch - 1.2, -1.5); for (const sx of [-1, 1]) teil(g, quader(0.16, 1.8, 0.16), matHolz(), 1.2 + sx * 0.7, 0.9, 1.6); teil(g, new THREE.BoxGeometry(2.0, 0.12, 1.4), matDach(dach), 1.2, 1.9, 1.5).rotation.z = 0.12; }
  if (n >= 3) { for (const y of [2.8, 3.6, 4.4]) teil(g, quader(1.0, 0.2, 0.06), matOfenglut(), 0.5, y, -0.82, false); for (const yy of [2.5, 3.3, 4.1]) { const r = teil(g, new THREE.CylinderGeometry(0.06, 0.06, 1.8, 8), matKupfer(), -0.6, yy, -0.2); r.rotation.z = Math.PI / 2; } laterneStab(g, 1.9, 0.6); kristall(g, -2.0, 0.3, 1.5, 0, 0.8, 0.5); }
  // Amboss, Blasebalg, Erz und Barren
  teil(g, quader(0.5, 0.3, 0.3), matEisen(), 0.9, 0.7, 1.3); teil(g, quader(0.35, 0.4, 0.35), matHolz(), 0.9, 0.35, 1.3); teil(g, quader(0.8, 0.12, 0.4), matEisen(), 0.9, 0.9, 1.3);
  const bb = teil(g, new THREE.BoxGeometry(0.9, 0.3, 0.5), matFarbe('#6a4a30'), -1.9, 0.7, 0.4); bb.rotation.z = 0.2; teil(g, quader(0.7, 0.08, 0.08), matEisen(), -1.4, 0.8, 0.4);
  for (let i = 0; i < 6; i++) teil(g, new THREE.DodecahedronGeometry(0.2 + (i % 3) * 0.05, 0), matErz(), 1.5 + (i % 3) * 0.35 - 0.2, 0.3 + Math.floor(i / 3) * 0.22, -1.9 + (i % 2) * 0.3).rotation.set(i, i * 2, 0);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) teil(g, quader(0.5, 0.14, 0.24), matFarbe('#b8b8c0', 0.4), -1.8 + i * 0.52 + r * 0.26, 0.4 + r * 0.15, 1.7);
  return verschmelzen(g);
}
/**
 * Schleiferei (4 × 4): Werkhütte mit großem Schleifstein im Gestell, Wassertrog, Werkbank mit Kristallsplittern, Oberlicht; II: zweiter Stein und Schaukasten; III: Steinhaus mit Linsenkuppel und Kristallleuchte.
 */
export function glatteSchleiferei(stufe: number, volk = '', v = 0): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), dach = DACH_VOLK[volk] ?? ['#3a5a7a', '#5a4a36', '#4a5a4a'][v % 3];
  teil(g, quader(4.4, 0.3, 4.4), matSteinMoos(), 0, 0.15, 0);
  bruchstein(g, -0.4, -0.7, 3.2, 2.6, 0.3, n >= 3 ? 2.2 : 1.1, 140 + v);
  if (n < 3) obergeschoss(g, -0.4, 1.4, -0.7, 3.0, 2.4, 1.5, [0.8]);
  satteldach(g, -0.4, n >= 3 ? 2.5 : 2.9, -0.7, n >= 3 ? 3.2 : 3.0, 2.6, 1.4, v % 2 ? Math.PI / 2 : 0, dach);
  teil(g, rahmen(0.9, 1.4, 0.18, 0.4), matStein(), -0.4 + (v - 1) * 0.4, 0.3, 0.55); teil(g, quader(0.9, 1.4, 0.1), matHolzD(), -0.4 + (v - 1) * 0.4, 0.3 + 0.7, 0.72);
  fenster(g, 0.7, 1.0, 0.6, 0, 0.5, 0.7, true);
  // Schleifstein: Gestell, Rad, Kurbel, Wassertrog
  const sx = 1.3, sz = 1.2;
  for (const sg of [-1, 1]) teil(g, quader(0.12, 1.0, 0.12), matHolz(), sx + sg * 0.5, 0.8, sz); teil(g, quader(1.2, 0.1, 0.1), matHolz(), sx, 1.3, sz);
  { const st = teil(g, new THREE.CylinderGeometry(0.5, 0.5, 0.3, 22), matSteinHell(), sx, 1.0, sz); st.rotation.z = Math.PI / 2; const nb = teil(g, new THREE.CylinderGeometry(0.1, 0.1, 1.1, 8), matEisen(), sx, 1.0, sz); nb.rotation.z = Math.PI / 2; teil(g, quader(0.08, 0.08, 0.4), matHolz(), sx + 0.7, 1.15, sz); }
  teil(g, quader(0.9, 0.3, 0.45), matHolzD(), sx, 0.35, sz + 0.25); teil(g, quader(0.8, 0.04, 0.35), matFarbe('#3f7f9f', 0.3), sx, 0.5, sz + 0.25, false);
  // Werkbank mit Kristallsplittern
  teil(g, quader(1.5, 0.1, 0.6), matHolzD(), -1.6, 0.85, 1.2); for (const q of [-0.6, 0.6]) teil(g, quader(0.1, 0.55, 0.5), matHolz(), -1.6 + q, 0.55, 1.2); for (let i = 0; i < 4; i++) { const k = teil(g, new THREE.OctahedronGeometry(0.14, 0), matKristallGlut(), -2.0 + i * 0.28, 1.05, 1.2, false); k.scale.y = 1.6; k.rotation.set(0, i, 0.3 * i); }
  if (n >= 2) { const st2 = teil(g, new THREE.CylinderGeometry(0.36, 0.36, 0.22, 20), matSteinHell(), 1.9, 0.7, 0.2); st2.rotation.z = Math.PI / 2; teil(g, quader(0.9, 1.0, 0.5), matHolzD(), -2.0, 0.8, -0.8); for (let i = 0; i < 3; i++) teil(g, new THREE.OctahedronGeometry(0.16, 0), matKristallGlut(), -2.2 + i * 0.22, 1.5, -0.65, false).scale.y = 1.8; }
  if (n >= 3) { const kuppel = teil(g, new THREE.SphereGeometry(0.7, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), matKristallGlut(), -0.4, 3.9, -0.7, false); kuppel.scale.set(1, 0.8, 1); laterneStab(g, -1.9, 0.5); kristall(g, 1.9, 0.3, -1.5, 0, -0.6, 0.7); }
  return verschmelzen(g);
}

// ---------- Mauer, Tor, Außenposten ----------
const matSteinStahl = () => stoff('steinstahl', () => FABRIK.licht({ map: steinTex(), color: '#b4bac6', roughness: 0.85, metalness: 0.05 }, 1.2));
/**
 * Mauerstück (1 × 1): bemooster Sockel, Bruchsteinkörper mit Gesims und Zinnen; Stahlguss: eisenverstärkt in kühlem Stein. Schaden 0–2: Zinnen brechen weg, Krone sackt ab, Trümmer am Fuß.
 * Aneinandergereihte Stücke ergeben eine durchgehende Mauer (Körper schließt bündig, Fugen durch den Sockelversatz).
 */
export function glatteMauer(stahl: boolean, schaden: number, v = 0): THREE.Group {
  const g = new THREE.Group(), st = stahl ? matSteinStahl() : matStein(), h = 3.9 - schaden * 0.55;
  teil(g, quader(1.06, 0.5, 1.06), matSteinMoos(), 0, 0.25, 0);
  teil(g, quader(1.0, h, 1.0), st, 0, 0.5 + h / 2, 0);
  teil(g, quader(1.12, 0.16, 1.12), matSteinHell(), 0, 0.5 + h + 0.08, 0);
  const y = 0.5 + h + 0.16;
  for (const [x, z] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]]) { const k = (x * 7 + z * 3 + v) % 3, ausfall = schaden >= 1 && ((Math.round(x * 10) + Math.round(z * 10) + v + schaden) % 2 === 0) || schaden >= 2 && k > 0.5; if (ausfall) continue; teil(g, quader(0.3, 0.5 + (v % 2) * 0.06, 0.3), st, x, y + 0.25, z); }
  if (stahl) { teil(g, quader(1.04, 0.14, 1.04), matEisen(), 0, 2.4, 0); teil(g, quader(1.04, 0.1, 1.04), matEisen(), 0, 0.9, 0); for (const [x, z] of [[-0.3, 0.52], [0.3, 0.52], [-0.3, -0.52], [0.3, -0.52]]) teil(g, new THREE.SphereGeometry(0.05, 6, 5), matEisen(), x, 2.4, z, false); }
  if (schaden >= 1) for (let i = 0; i < 2 + schaden * 2; i++) { const b = teil(g, quader(0.3 + (i % 3) * 0.1, 0.22, 0.26), st, -0.7 + (i % 4) * 0.45, 0.6 + (i > 3 ? 0.2 : 0), 0.62 + (i % 2) * 0.12); b.rotation.set(0.3 * i, i, 0.2 * i); }
  if (schaden >= 2) { const riss = teil(g, quader(0.5, 0.7, 0.04), matSchatten(), 0.1, 2.2, 0.51, false); riss.rotation.z = 0.5; }
  return verschmelzen(g);
}
/**
 * Tor (1 × 1): Mauerstück mit hölzernem Doppeltor zwischen Steinpfosten, Eisenbänder, goldenes Schloss; Stahlguss: Stahlplatten mit Nieten. Tor sichtbar von beiden Seiten.
 */
export function glatterTor(stahl: boolean, v = 0): THREE.Group {
  const g = new THREE.Group(), st = stahl ? matSteinStahl() : matStein(), holz = stahl ? matEisen() : matHolzD();
  teil(g, quader(1.06, 0.5, 1.06), matSteinMoos(), 0, 0.25, 0);
  for (const sg of [-1, 1]) teil(g, quader(0.22, 3.5, 1.0), st, sg * 0.39, 0.5 + 1.75, 0);
  teil(g, quader(1.0, 1.2, 1.0), st, 0, 0.5 + 3.5 + 0.6, 0); teil(g, quader(1.12, 0.16, 1.12), matSteinHell(), 0, 5.3, 0);
  for (const [x, z] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]]) teil(g, quader(0.3, 0.5, 0.3), st, x, 5.55, z);
  teil(g, quader(0.56, 3.3, 1.02), holz, 0, 0.5 + 1.65, 0); teil(g, quader(0.02, 3.2, 1.06), matSchatten(), 0, 2.15, 0, false);
  for (const yy of [1.1, 2.1, 3.1]) teil(g, quader(0.58, 0.12, 1.08), matEisen(), 0, yy, 0);
  teil(g, new THREE.BoxGeometry(0.1, 0.14, 1.1), matGold(), 0, 2.3, 0, false);
  for (const sg of [-1, 1]) { teil(g, quader(0.08, 0.5, 0.08), matEisen(), sg * 0.42, 4.2, 0.55); teil(g, new THREE.BoxGeometry(0.16, 0.2, 0.16), matFenster(), sg * 0.42, 4.55, 0.55, false); }
  if (stahl) for (let i = 0; i < 6; i++) for (const z of [-0.54, 0.54]) teil(g, new THREE.SphereGeometry(0.04, 6, 5), matEisen(), (i % 2 ? 0.14 : -0.14), 1.0 + i * 0.5, z, false);
  void v;
  return verschmelzen(g);
}
/**
 * Außenposten (5 × 5): Palisade aus gespitzten Stämmen mit Tor nach vorn, Wachturm in der Ecke (im Stil des Wachturms), Fachwerkhütte, Lagerfeuer, Kisten, Fahne und Fackeln; Volk färbt Dächer.
 */
export function glatterAussenposten(volk = '', v = 0): THREE.Group {
  const g = new THREE.Group(), dach = DACH_VOLK[volk] ?? ['#8a3a2c', '#6c4a36', '#4a5a72'][v % 3];
  teil(g, quader(5.2, 0.15, 5.2), matSteinMoos(), 0, 0.075, 0);
  // Palisade: Rundholz-Stämme mit Spitzen, Lücke am Tor (vorn)
  const R = 2.35;
  for (let i = -5; i <= 5; i++) for (const [x, z, ok] of [[i * R / 5, -R, true], [i * R / 5, R, Math.abs(i) > 1], [-R, i * R / 5, true], [R, i * R / 5, true]] as [number, number, boolean][]) { if (!ok) continue; const h = 1.9 + 0.35 * Math.sin(i * 2.3 + x * 3.1 + v); teil(g, new THREE.CylinderGeometry(0.14, 0.17, h, 7), matHolzD(), x, h / 2, z); teil(g, new THREE.ConeGeometry(0.14, 0.4, 7), matHolzD(), x, h + 0.2, z); }
  for (const z of [-R, R]) for (const yy of [0.7, 1.4]) if (z < 0 || true) { const q = teil(g, quader(4.8, 0.1, 0.1), matHolz(), 0, yy, z + (z < 0 ? 0.17 : -0.17)); void q; }
  for (const sg of [-1, 1]) { teil(g, quader(0.3, 2.6, 0.3), matHolz(), sg * 0.95, 1.3, R); teil(g, quader(2.4, 0.2, 0.3), matHolz(), 0, 2.6, R); teil(g, quader(0.05, 0.5, 0.05), matEisen(), sg * 1.1, 1.7, R + 0.25); teil(g, new THREE.BoxGeometry(0.18, 0.24, 0.18), matFenster(), sg * 1.1, 2.1, R + 0.25, false); }
  // Wachturm in der Ecke (verkleinert), Fachwerkhütte, Lagerfeuer, Kisten, Fahne
  const turm = glatteWachturm(1, volk); turm.scale.setScalar(0.5); turm.position.set(-1.25, 0, -1.25); g.add(turm);
  const huette = glatteHaus(1, volk, v); huette.scale.setScalar(0.5); huette.position.set(1.15, 0, -1.2); huette.rotation.y = -0.3; g.add(huette);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, s = teil(g, quader(0.5, 0.14, 0.14), matHolz(), Math.cos(a) * 0.35, 0.18, 0.8 + Math.sin(a) * 0.35); s.rotation.y = -a; } teil(g, new THREE.ConeGeometry(0.28, 0.6, 8), matOfenglut(), 0, 0.5, 0.8, false);
  for (let i = 0; i < 3; i++) { const k = teil(g, quader(0.5, 0.45, 0.5), matHolzD(), -1.6 + i * 0.1, 0.4 + i * 0.4, 1.4 - i * 0.05); k.rotation.y = 0.4 * i; }
  teil(g, new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6), matHolz(), 1.7, 1.7, 1.3, false); teil(g, new THREE.PlaneGeometry(1.0, 0.7), matFahne(), 2.2, 2.9, 1.3, false); kristall(g, 2.0, 0.2, 1.8, 0, -0.6, 0.45);
  return verschmelzen(g);
}

// ---------- Türme: Schützenturm, Feuertopf-Schleuder, Fackelmast ----------
const ZWEIG_BANNER = ['#3f5f9a', '#9c2f2f'];
/** Banner am Turm: Farbe zeigt den gewählten Zweig (zw < 0: keiner) */
function turmBanner(g: THREE.Group, x: number, y: number, z: number, zw: number): void {
  if (zw < 0) return;
  teil(g, quader(0.08, 0.08, 1.1), matEisen(), x, y + 2.2, z, false);
  const b = teil(g, new THREE.PlaneGeometry(0.7, 2.0), matFarbe(ZWEIG_BANNER[zw] ?? '#555'), x, y + 1.2, z + 0.2, false); b.rotation.y = Math.PI / 2;
  teil(g, new THREE.BoxGeometry(0.1, 0.18, 0.1), matGold(), x, y + 0.1, z + 0.2, false);
}
/**
 * Schützenturm (Glut & Alchemie): breiter Bruchsteinturm mit steinernem Sockel, Holzgalerie mit Schießscharten und Zinnen, steiles Dach, Runenstein.
 * Stufe 1–3: höherer Schaft, zweite Galerie, Kristalle und Gold. zw = Zweig (Banner).
 */
export function glatterSchuetzenturm(stufe: number, zw = -1, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), dach = DACH_VOLK[volk] ?? '#4a3a58';
  teil(g, quader(6.4, 0.35, 6.2), matSteinMoos(), 0, 0.175, 0);
  const H = 7.2 + n * 0.9;
  bruchstein(g, 0, 0, 5.3, 5.3, 0.3, H, 21);
  for (const [x, z] of [[-2.2, 0.2], [2.2, -0.2]]) strebe(g, x * 1.25, z * 0 + (x < 0 ? -2.7 : 2.7), 3.0, x < 0 ? 0 : Math.PI);
  for (const [x, y, z, r] of [[-2.65, 3.6, 1.2, -Math.PI / 2], [2.65, 4.4, -1.0, Math.PI / 2], [1.0, 3.4, -2.65, Math.PI]] as number[][]) scharte(g, x, y, z, r);
  teil(g, rahmen(1.1, 1.8, 0.22, 0.45), matStein(), 0, 0.3, 2.5); teil(g, weltUV(new THREE.ExtrudeGeometry(bogen(1.1, 1.8), { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), 2), matHolzD(), 0, 0.3, 2.6);
  for (const yy of [0.8, 1.6]) teil(g, quader(1.1, 0.1, 0.06), matEisen(), 0, yy, 2.75, false);
  laterneStab(g, 1.3, 2.75, 1.9);
  // Holzgalerie (auskragend) mit Scharten und Zinnen, darüber Dach
  const y0 = 0.3 + H;
  gesims(g, 5.3, 5.3, y0 + 0.1, 0.3, 0.3);
  obergeschoss(g, 0, y0 + 0.25, 0, 5.9, 5.9, 2.3, [1.1]);
  const dy = y0 + 2.55;
  teil(g, quader(6.2, 0.2, 6.2), matHolzD(), 0, dy + 0.1, 0);
  if (n >= 2) { obergeschoss(g, 0, dy + 0.2, 0, 4.4, 4.4, 1.9, [0.9]); teil(g, quader(4.8, 0.18, 4.8), matHolzD(), 0, dy + 2.2, 0); }
  const top = n >= 2 ? dy + 2.3 : dy + 0.2;
  teil(g, pyramide(n >= 2 ? 6.2 : 7.2, 5.6), matDach(dach), 0, top + 2.8, 0);
  teil(g, new THREE.CylinderGeometry(0.07, 0.07, 3.0, 6), matGold(), 0, top + 6.9, 0, false);
  if (n >= 3) { const k = teil(g, new THREE.OctahedronGeometry(1, 0), matKristall(), 0, top + 8.6, 0, false); k.scale.set(0.45, 1.1, 0.45); kristall(g, 2.4, y0 - 2.0, 1.5, 0.3, -0.8, 0.6); kristall(g, -2.4, top - 0.4, 2.6, 0.4, 0.7, 0.5); }
  else teil(g, new THREE.PlaneGeometry(1.3, 0.8), matFahne(), 0.65, top + 7.6, 0, false);
  teil(g, quader(1.4, 3.1, 0.5), matStein(), -2.3, 1.55, 3.4).rotation.y = 0.1; teil(g, quader(1.6, 0.3, 0.7), matSteinMoos(), -2.3, 0.15, 3.4);
  for (const [x, y] of [[-0.3, 1.0], [-0.1, 1.9], [0.1, 2.4]] as number[][]) teil(g, new THREE.BoxGeometry(0.14, 0.32, 0.05), matRune(), -2.3 + x * 1.2, y + 0.3, 3.7, false);
  turmBanner(g, 3.1, y0 + 0.4, 0, zw);
  return verschmelzen(g);
}
/**
 * Feuertopf-Schleuder (Glut & Alchemie): runder Steinturm mit Kupferbändern, oben ein Kessel mit grün glühender Brühe, Wurfarm mit Korb, Fässer und Rohre.
 * Stufe 1–3: höherer Turm, zweiter Kessel, Kristall. zw = Zweig (Banner).
 */
export function glatterFeuertopf(stufe: number, zw = -1, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.3, 0.35, 6.1), matSteinMoos(), 0, 0.175, 0);
  const H = 6.6 + n * 0.9, r = 2.3;
  teil(g, new THREE.CylinderGeometry(r * 1.2, r * 1.28, 0.9, 24), matStein(), 0, 0.5, 0); teil(g, zyl(r, H), matStein(), 0, H / 2 + 0.2, 0);
  for (const f of [0.28, 0.62, 0.95]) teil(g, new THREE.CylinderGeometry(r * 1.07, r * 1.07, 0.28, 24), matKupfer(), 0, H * f + 0.2, 0);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; teil(g, quader(0.3, H * 0.8, 0.3), matKupfer(), Math.cos(a) * (r + 0.08), H * 0.45, Math.sin(a) * (r + 0.08)).rotation.y = -a; }
  for (const [x, y, z, ry] of [[-r + 0.05, 3.2, 0.5, -Math.PI / 2], [r - 0.05, 4.2, -0.6, Math.PI / 2]] as number[][]) scharte(g, x, y, z, ry);
  teil(g, rahmen(1.0, 1.7, 0.2, 0.45), matStein(), 0, 0.3, r + 0.1); teil(g, weltUV(new THREE.ExtrudeGeometry(bogen(1.0, 1.7), { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), 2), matHolzD(), 0, 0.3, r + 0.2);
  const y0 = H + 0.4;
  teil(g, new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.4, 24), matStein(), 0, y0, 0);
  for (let i = 0; i < 12; i++) if (i % 3 !== 1) { const a = i / 12 * Math.PI * 2; teil(g, quader(0.4, 0.6, 0.4), matStein(), Math.cos(a) * r * 1.15, y0 + 0.5, Math.sin(a) * r * 1.15).rotation.y = -a; }
  // Kessel mit grünem Sud
  teil(g, new THREE.CylinderGeometry(1.5, 1.2, 1.3, 20), matKupfer(), 0, y0 + 0.85, 0); teil(g, new THREE.TorusGeometry(1.5, 0.12, 6, 20).rotateX(Math.PI / 2), matKupfer(), 0, y0 + 1.5, 0, false);
  teil(g, new THREE.CylinderGeometry(1.35, 1.35, 0.06, 20), matFarbe('#7dff6a'), 0, y0 + 1.42, 0, false);
  if (n >= 2) teil(g, new THREE.SphereGeometry(0.75, 12, 8), matKupfer(), 1.6, y0 + 0.9, -1.0);
  // Wurfarm mit Korb auf Pfosten
  teil(g, quader(0.3, 2.4, 0.3), matHolzD(), -1.8, y0 + 1.4, 0.4); teil(g, quader(0.3, 2.4, 0.3), matHolzD(), -1.8, y0 + 1.4, -0.4);
  const arm = teil(g, quader(0.22, 0.22, 4.6), matHolz(), -1.8, y0 + 2.5, 0.8); arm.rotation.x = 0.35;
  teil(g, new THREE.CylinderGeometry(0.55, 0.38, 0.5, 10), matEisen(), -1.8, y0 + 3.1, 2.8); teil(g, new THREE.SphereGeometry(0.3, 8, 6), matOfenglut(), -1.8, y0 + 3.45, 2.8, false);
  teil(g, quader(0.2, 0.2, 1.4), matHolz(), -1.8, y0 + 2.2, -1.6).rotation.x = 0.35; teil(g, new THREE.SphereGeometry(0.5, 8, 6), matStein(), -1.8, y0 + 1.7, -2.0);
  // Fässer und Rohre am Fuß
  for (const [x, z, s] of [[-2.7, 2.7, 1], [-3.3, 1.9, 0.9], [2.9, 2.6, 1.1]] as number[][]) { teil(g, new THREE.CylinderGeometry(0.42 * s, 0.42 * s, 0.9 * s, 10), matHolzD(), x, 0.45 * s + 0.3, z); teil(g, new THREE.TorusGeometry(0.42 * s, 0.04, 4, 10).rotateX(Math.PI / 2), matEisen(), x, 0.45 * s + 0.3, z, false); }
  teil(g, quader(0.2, 4.2, 0.2), matKupfer(), r + 0.5, 2.1, -0.2); teil(g, quader(0.2, 0.2, 0.9), matKupfer(), r + 0.1, 4.2, -0.2);
  teil(g, new THREE.SphereGeometry(0.12, 8, 6), matFarbe('#7dff6a'), r + 0.5, 4.4, -0.2, false);
  if (n >= 3) { const k = teil(g, new THREE.OctahedronGeometry(1, 0), matKristall(), 1.0, y0 + 2.3, 1.0, false); k.scale.set(0.45, 1.0, 0.45); kristall(g, 2.1, 1.4, -1.4, 0.3, -0.7, 0.6); }
  turmBanner(g, 3.0, 1.2, 0.2, zw);
  void volk;
  return verschmelzen(g);
}
/**
 * Fackelmast (2 × 2): Steinfuß, schiefer Holzmast mit Querbalken, Feuerschale, flackernde Flamme (leuchtend), Eisenbänder.
 * Stufe 1–3: höher, zweite Schale und Banner, Kristalllaterne.
 */
export function glatterFackelmast(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(2.4, 0.3, 2.4), matSteinMoos(), 0, 0.15, 0);
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.3, r = 0.8 + (i % 2) * 0.15; teil(g, quader(0.55 + (i % 3) * 0.1, 0.35 + (i % 2) * 0.15, 0.5), matSteinMoos(), Math.cos(a) * r, 0.4, Math.sin(a) * r).rotation.y = a; }
  const H = 4.6 + n * 0.9;
  const mast = teil(g, new THREE.CylinderGeometry(0.16, 0.24, H, 8), matHolzD(), 0, H / 2 + 0.3, 0); mast.rotation.z = 0.03;
  for (const yy of [1.2, 2.4]) teil(g, new THREE.CylinderGeometry(0.27, 0.27, 0.12, 8), matEisen(), 0, yy, 0, false);
  const y = H + 0.3;
  teil(g, quader(1.8, 0.14, 0.14), matHolz(), 0, y - 0.9, 0);
  teil(g, new THREE.CylinderGeometry(0.62, 0.3, 0.5, 10), matEisen(), 0, y, 0); teil(g, new THREE.TorusGeometry(0.62, 0.05, 4, 10).rotateX(Math.PI / 2), matEisen(), 0, y + 0.25, 0, false);
  const f = teil(g, new THREE.ConeGeometry(0.42, 1.1, 8), matOfenglut(), 0, y + 0.75, 0, false); f.scale.set(1, 1, 0.9);
  teil(g, new THREE.ConeGeometry(0.2, 0.7, 6), matFarbe('#ffe9a8'), 0.05, y + 0.65, 0, false);
  if (n >= 2) { for (const s of [-1, 1]) { teil(g, quader(0.05, 0.6, 0.05), matEisen(), s * 0.85, y - 0.55, 0, false); teil(g, new THREE.BoxGeometry(0.22, 0.3, 0.22), matFenster(), s * 0.85, y - 0.1, 0, false); } }
  if (n >= 3) { teil(g, new THREE.PlaneGeometry(0.7, 1.4), matFahne(), 0.45, y - 1.8, 0.2, false); kristall(g, 1.0, 0.3, 0.8, 0.3, -0.5, 0.45); }
  void volk;
  return verschmelzen(g);
}

// ---------- Türme: Bolzen-Repetierer, Kanonenturm, Leuchtfeuer ----------
/**
 * Bolzen-Repetierer (Uhrwerk & Dampf): hoher Steinturm mit Eisenstreben, großen Messing-Zahnrädern an der Fassade, Dampfkamin und oben ein Bolzenwerfer mit Magazin auf Messingplattform.
 * Stufe 1–3: höher, zweites Rad, Kristallkern. zw = Zweig (Banner).
 */
export function glatterRepetierer(stufe: number, zw = -1, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.4, 0.35, 6.2), matSteinMoos(), 0, 0.175, 0);
  const H = 9.5 + n * 1.0;
  bruchstein(g, 0, 0, 5.0, 5.0, 0.3, H, 33);
  for (const [x, z] of [[-2.55, -2.55], [2.55, -2.55], [-2.55, 2.55], [2.55, 2.55]]) { teil(g, quader(0.5, H, 0.5), matEisen(), x, H / 2 + 0.3, z); for (const f of [0.3, 0.6, 0.9]) teil(g, quader(0.7, 0.18, 0.7), matEisen(), x, H * f + 0.3, z); }
  zahnrad(g, -0.6, H * 0.55, 2.7, 1.9, matGold()); zahnrad(g, 1.9, H * 0.3, 2.7, 1.0, matKupfer()); if (n >= 2) zahnrad(g, 1.5, H * 0.78, 2.7, 1.0, matGold());
  teil(g, rahmen(1.0, 1.7, 0.2, 0.45), matStein(), -1.4, 0.3, 2.45); teil(g, weltUV(new THREE.ExtrudeGeometry(bogen(1.0, 1.7), { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), 2), matEisen(), -1.4, 0.3, 2.55);
  for (const [x, y, z, r] of [[-2.55, H * 0.7, 0.8, -Math.PI / 2], [1.2, H * 0.8, -2.55, Math.PI]] as number[][]) scharte(g, x, y, z, r);
  // Dampfkamin an der Rückseite (der Dampf selbst kommt aus dampf.ts)
  teil(g, new THREE.CylinderGeometry(0.4, 0.5, H + 2.0, 10), matKupfer(), -1.6, (H + 2.0) / 2, -2.0); teil(g, new THREE.CylinderGeometry(0.55, 0.45, 0.4, 10), matEisen(), -1.6, H + 2.1, -2.0);
  // Plattform mit Bolzenwerfer
  const y0 = H + 0.3;
  teil(g, quader(6.0, 0.35, 6.0), matGold(), 0, y0 + 0.17, 0);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; if (i % 3 === 0) continue; teil(g, quader(0.4, 0.8, 0.4), matStein(), Math.cos(a) * 2.8, y0 + 0.75, Math.sin(a) * 2.8).rotation.y = -a; }
  teil(g, quader(2.0, 1.2, 2.0), matEisen(), 0, y0 + 1.0, 0); teil(g, quader(0.5, 0.5, 3.4), matEisen(), 0, y0 + 1.9, 1.2);
  for (const sx of [-0.55, 0, 0.55]) teil(g, quader(0.12, 0.12, 3.0), matGold(), sx, y0 + 2.25, 1.3, false);
  teil(g, quader(0.9, 0.9, 0.5), matHolzD(), 0, y0 + 2.5, -0.6); for (let i = 0; i < 4; i++) teil(g, quader(0.08, 0.5, 0.08), matEisen(), -0.3 + i * 0.2, y0 + 3.2, -0.6, false);
  if (n >= 3) { const k = teil(g, new THREE.OctahedronGeometry(1, 0), matKristall(), 0, y0 + 3.2, 0.2, false); k.scale.set(0.5, 1.1, 0.5); kristall(g, 2.6, 2.0, 1.6, 0.3, -0.8, 0.5); }
  turmBanner(g, 3.2, y0 - 2.0, 0, zw);
  void volk;
  return verschmelzen(g);
}
/**
 * Kanonenturm (Uhrwerk & Dampf): dicker grauer Rundturm mit Eisenringen, Plattform mit schwerem Rohr auf Lafette, Kugelstapel, Zahnrad und Pulverfässern.
 * Stufe 1–3: höher, zweites Rohr, Kristall. zw = Zweig (Banner).
 */
export function glatterKanone(stufe: number, zw = -1, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.4, 0.35, 6.2), matSteinMoos(), 0, 0.175, 0);
  const H = 7.6 + n * 0.9, r = 2.6;
  teil(g, new THREE.CylinderGeometry(r * 1.2, r * 1.3, 1.0, 26), matStein(), 0, 0.55, 0); teil(g, zyl(r, H), matStein(), 0, H / 2 + 0.3, 0);
  teil(g, new THREE.CylinderGeometry(r * 1.1, r * 1.0, 0.7, 26), matSteinMoos(), 0, 1.0, 0);
  for (const f of [0.3, 0.68, 1.0]) teil(g, new THREE.CylinderGeometry(r * 1.07, r * 1.07, 0.3, 26), matEisen(), 0, H * f + 0.3, 0);
  for (const [x, y, z, ry] of [[-r + 0.05, 3.4, 0.4, -Math.PI / 2], [r - 0.05, 4.4, 0.4, Math.PI / 2], [0.5, 5.0, -r + 0.05, Math.PI]] as number[][]) scharte(g, x, y, z, ry);
  teil(g, rahmen(1.1, 1.8, 0.2, 0.45), matStein(), 0, 0.3, r + 0.1); teil(g, weltUV(new THREE.ExtrudeGeometry(bogen(1.1, 1.8), { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), 2), matEisen(), 0, 0.3, r + 0.2);
  zahnrad(g, 0, H * 0.62, r + 0.12, 1.2, matGold());
  const y0 = H + 0.6;
  teil(g, new THREE.CylinderGeometry(r * 1.3, r * 1.2, 0.5, 26), matStein(), 0, y0 - 0.1, 0);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; if (Math.abs(Math.sin(a - 1.4)) < 0.22 && Math.cos(a - 1.4) > 0) continue; teil(g, quader(0.42, 0.7, 0.44), matStein(), Math.cos(a) * r * 1.18, y0 + 0.5, Math.sin(a) * r * 1.18).rotation.y = -a; }
  // Lafette und Rohr nach vorn
  teil(g, quader(1.6, 0.5, 1.8), matHolzD(), 0, y0 + 0.4, 0); for (const sx of [-0.7, 0.7]) teil(g, new THREE.CylinderGeometry(0.4, 0.4, 0.2, 10).rotateZ(Math.PI / 2), matEisen(), sx, y0 + 0.5, 0.1);
  const rohr = new THREE.Group(); rohr.position.set(0, y0 + 1.1, 0); rohr.rotation.x = 0.16; g.add(rohr);
  teil(rohr, new THREE.CylinderGeometry(0.42, 0.55, 4.2, 14).rotateX(Math.PI / 2), matEisen(), 0, 0, 1.3); teil(rohr, new THREE.TorusGeometry(0.5, 0.1, 6, 14), matGold(), 0, 0, 3.1, false); teil(rohr, new THREE.CylinderGeometry(0.28, 0.28, 0.05, 12).rotateX(Math.PI / 2), matSchatten(), 0, 0, 3.4, false);
  if (n >= 2) { const r2 = teil(g, new THREE.CylinderGeometry(0.3, 0.38, 3.0, 12).rotateX(Math.PI / 2), matEisen(), -1.5, y0 + 1.0, 1.0); r2.rotation.x = 0.16; }
  for (const [x, z] of [[1.4, -1.4], [1.9, -0.8], [1.2, -0.7], [1.55, -1.1]] as number[][]) teil(g, new THREE.SphereGeometry(0.28, 8, 6), matEisen(), x, y0 + 0.4 + (z > -1 ? 0 : 0.2), z);
  for (const [x, z] of [[-3.0, 2.4], [-3.4, 1.6]] as number[][]) { teil(g, new THREE.CylinderGeometry(0.45, 0.45, 0.9, 10), matHolzD(), x, 0.75, z); teil(g, new THREE.TorusGeometry(0.45, 0.04, 4, 10).rotateX(Math.PI / 2), matEisen(), x, 0.75, z, false); }
  if (n >= 3) { const k = teil(g, new THREE.OctahedronGeometry(1, 0), matKristall(), 0.2, y0 + 2.5, -1.2, false); k.scale.set(0.45, 1.0, 0.45); kristall(g, 2.4, 1.6, 1.8, 0.3, -0.8, 0.55); }
  turmBanner(g, -3.0, 1.4, 0.2, zw);
  void volk;
  return verschmelzen(g);
}
/**
 * Leuchtfeuer (2 × 2, Glut & Alchemie): schlanker Steinturm mit Kupferbändern, Fenster, oben große Feuerschale unter Kupferhaube mit Rauchabzug, Flamme leuchtend.
 * Stufe 1–3: höher, mehr Bänder, Kristalle.
 */
export function glatteLeuchtfeuer(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(2.5, 0.3, 2.5), matSteinMoos(), 0, 0.15, 0);
  const H = 6.6 + n * 0.9;
  bruchstein(g, 0, 0, 1.9, 1.9, 0.3, H, 44);
  for (let i = 0; i < 2 + n; i++) teil(g, quader(2.0, 0.16, 2.0), matKupfer(), 0, 1.5 + i * (H / (3 + n)), 0);
  teil(g, rahmen(0.6, 1.2, 0.12, 0.3), matStein(), 0, 0.3, 0.95); teil(g, quader(0.6, 1.1, 0.06), matHolzD(), 0, 0.85, 1.05);
  fenster(g, 0, H * 0.6, 0.95, 0, 0.35, 0.8, false);
  const y = H + 0.3;
  teil(g, quader(2.7, 0.3, 2.7), matStein(), 0, y, 0);
  for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) teil(g, quader(0.2, 2.0, 0.2), matKupfer(), x, y + 1.15, z);
  teil(g, new THREE.CylinderGeometry(0.9, 0.5, 0.5, 12), matEisen(), 0, y + 0.45, 0);
  const f = teil(g, new THREE.ConeGeometry(0.75, 1.9, 10), matOfenglut(), 0, y + 1.45, 0, false); f.scale.set(1, 1, 0.9);
  teil(g, new THREE.ConeGeometry(0.4, 1.1, 8), matFarbe('#ffe9a8'), 0.05, y + 1.2, 0, false);
  teil(g, new THREE.ConeGeometry(1.7, 1.0, 4).rotateY(Math.PI / 4), matKupfer(), 0, y + 2.65, 0); teil(g, new THREE.CylinderGeometry(0.15, 0.15, 0.6, 6), matKupfer(), 0, y + 3.3, 0, false);
  if (n >= 2) for (const s of [-1, 1]) { teil(g, quader(0.05, 0.7, 0.05), matEisen(), s * 1.25, H * 0.5, 1.0, false); teil(g, new THREE.BoxGeometry(0.24, 0.32, 0.24), matFenster(), s * 1.25, H * 0.5 + 0.5, 1.0, false); }
  if (n >= 3) { kristall(g, 1.1, 1.2, 0.9, 0.2, -0.6, 0.45); kristall(g, -1.0, y + 0.5, 1.0, 0.3, 0.6, 0.4); }
  void volk;
  return verschmelzen(g);
}

// ---------- Türme: Kristall-Laser, Blitzspule, Spiegel-Scheinwerfer, Kristall-Leuchtfeuer ----------
/** Kristallbündel: Hauptkristall und Nebenkristalle, leicht gekippt */
function kristallBuendel(g: THREE.Group, x: number, y: number, z: number, s: number, n = 5): void {
  for (let i = 0; i < n; i++) { const a = i * 2.4 + 0.5, k = teil(g, new THREE.OctahedronGeometry(1, 0), matKristall(), x + Math.cos(a) * 0.55 * s * (i > 0 ? 1 : 0), y + (i === 0 ? 1.0 : 0.5) * s, z + Math.sin(a) * 0.55 * s * (i > 0 ? 1 : 0), false); k.scale.set(0.38 * s, (i === 0 ? 1.4 : 0.8 + (i % 2) * 0.3) * s, 0.38 * s); k.rotation.set(i > 0 ? Math.cos(a) * 0.4 : 0, a, i > 0 ? Math.sin(a) * 0.4 : 0); }
}
/**
 * Kristall-Laser (Blitz & Kristall): heller, schlanker Marmor-Turm mit leuchtenden Kristalladern, goldener Linsenring und großem Kristallbündel auf der Spitze.
 * Stufe 1–3: höher, zweiter Linsenring, größere Kristalle. zw = Zweig (Banner).
 */
export function glatterLaser(stufe: number, zw = -1, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.4, 0.35, 6.2), matSteinMoos(), 0, 0.175, 0);
  const H = 9.5 + n * 1.1;
  teil(g, quader(5.2, 1.4, 5.2), matSteinHell(), 0, 1.05, 0); teil(g, quader(4.0, H - 1.4, 4.0), matSteinHell(), 0, 0.3 + 1.4 + (H - 1.4) / 2, 0);
  for (const [x, z] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]]) teil(g, quader(0.5, H - 1.0, 0.5), matStein(), x, 1.2 + (H - 1.0) / 2, z);
  for (const sx of [-1.1, 0, 1.1]) teil(g, quader(0.14, H - 3.0, 0.06), matKristallGlut(), sx, 2.7 + (H - 3.0) / 2, 2.03, false);
  teil(g, rahmen(1.0, 1.7, 0.2, 0.45), matStein(), 0, 0.3, 2.65); teil(g, weltUV(new THREE.ExtrudeGeometry(bogen(1.0, 1.7), { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), 2), matHolzD(), 0, 0.3, 2.75);
  scharte(g, -2.05, H * 0.5, 0.6, -Math.PI / 2); scharte(g, 2.05, H * 0.6, -0.6, Math.PI / 2);
  const y = H + 0.3;
  teil(g, quader(5.0, 0.4, 5.0), matSteinHell(), 0, y + 0.2, 0);
  for (let i = 0; i < n; i++) teil(g, new THREE.TorusGeometry(1.7 - i * 0.3, 0.14, 8, 24).rotateX(Math.PI / 2), matGold(), 0, y + 0.8 + i * 0.7, 0);
  teil(g, new THREE.CylinderGeometry(0.9, 1.4, 0.8, 8), matGold(), 0, y + 0.8, 0);
  kristallBuendel(g, 0, y + 0.9, 0, 0.8 + n * 0.25, 5);
  kristall(g, 2.5, 1.2, 2.0, 0.3, -0.8, 0.6); kristall(g, -2.45, H * 0.7, -1.2, 0.2, 0.9, 0.5);
  turmBanner(g, 3.2, 3.0, 0, zw);
  void volk;
  return verschmelzen(g);
}
/**
 * Blitzspule (Blitz & Kristall): dunkler Steinturm, oben große Kupferspule (gewickelter Draht), Mittelstab mit Kristallkopf, Fangstangen an den Ecken.
 * Stufe 1–3: höher, mehr Windungen, Kristallspitze größer. zw = Zweig (Banner).
 */
export function glatteBlitzspule(stufe: number, zw = -1, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.4, 0.35, 6.2), matSteinMoos(), 0, 0.175, 0);
  const H = 8.0 + n * 0.9, r = 2.4;
  teil(g, new THREE.CylinderGeometry(r * 1.2, r * 1.28, 0.9, 24), matStein(), 0, 0.5, 0); teil(g, zyl(r, H), matStein(), 0, H / 2 + 0.3, 0);
  for (const f of [0.3, 0.65]) teil(g, new THREE.CylinderGeometry(r * 1.07, r * 1.07, 0.26, 24), matEisen(), 0, H * f + 0.3, 0);
  for (const a of [0.9, 2.5, 4.0, 5.4]) teil(g, new THREE.BoxGeometry(0.1, 1.6, 0.05), matKristallGlut(), Math.cos(a) * (r + 0.04), H * 0.5, Math.sin(a) * (r + 0.04), false).rotation.y = -a;
  teil(g, rahmen(1.0, 1.7, 0.2, 0.45), matStein(), 0, 0.3, r + 0.1); teil(g, weltUV(new THREE.ExtrudeGeometry(bogen(1.0, 1.7), { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), 2), matEisen(), 0, 0.3, r + 0.2);
  const y0 = H + 0.6;
  teil(g, new THREE.CylinderGeometry(r * 1.2, r * 1.15, 0.5, 24), matStein(), 0, y0 - 0.1, 0);
  teil(g, new THREE.CylinderGeometry(0.3, 0.3, 4.0 + n * 0.5, 8), matEisen(), 0, y0 + 2.0, 0);
  const w = 6 + n * 2;
  for (let i = 0; i < w; i++) { const rr = 1.5 - 0.25 * Math.abs(i - w / 2) / (w / 2); teil(g, new THREE.TorusGeometry(rr, 0.13, 6, 20).rotateX(Math.PI / 2), matKupfer(), 0, y0 + 0.5 + i * 0.36, 0, false); }
  const k = teil(g, new THREE.OctahedronGeometry(1, 0), matKristall(), 0, y0 + 4.6 + n * 0.5, 0, false); k.scale.set(0.55, 1.2 + n * 0.15, 0.55);
  for (const [x, z] of [[-2.0, -2.0], [2.0, -2.0], [-2.0, 2.0], [2.0, 2.0]]) { teil(g, quader(0.12, 2.0, 0.12), matEisen(), x * 0.9, y0 + 1.0, z * 0.9); teil(g, new THREE.SphereGeometry(0.17, 8, 6), matKristallGlut(), x * 0.9, y0 + 2.1, z * 0.9, false); }
  kristall(g, 2.3, 1.2, 1.6, 0.3, -0.8, 0.55);
  turmBanner(g, 3.1, 1.2, 0.2, zw);
  void volk;
  return verschmelzen(g);
}
/**
 * Spiegel-Scheinwerfer (2 × 2): Steinsockel, drehbarer Eisenrahmen mit großem Messingspiegel und leuchtender Linse nach vorn, Zahnrad am Sockel, Laternen.
 * Stufe 1–3: höher, größerer Spiegel, Kristalle.
 */
export function glatterScheinwerfer(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(2.6, 0.3, 2.6), matSteinMoos(), 0, 0.15, 0);
  const H = 3.2 + n * 0.5;
  bruchstein(g, 0, 0, 1.9, 1.9, 0.3, H, 55);
  teil(g, new THREE.CylinderGeometry(1.0, 1.1, 0.35, 14), matEisen(), 0, H + 0.45, 0);
  const kopf = new THREE.Group(); kopf.position.set(0, H + 1.8, 0); g.add(kopf);
  const R = 0.9 + n * 0.15;
  for (const s of [-1, 1]) teil(kopf, quader(0.14, R * 2 + 0.4, 0.14), matEisen(), s * (R + 0.1), 0, -0.1);
  teil(g, quader(0.35, 1.2, 0.35), matEisen(), 0, H + 1.1, 0);
  teil(kopf, new THREE.TorusGeometry(R, 0.1, 8, 24), matGold(), 0, 0, 0.5, false);
  teil(kopf, new THREE.SphereGeometry(R, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2), matKupfer(), 0, 0, 0.4 - R * 0.9, false);
  teil(kopf, new THREE.CircleGeometry(R * 0.82, 20), matFenster(), 0, 0, 0.45, false);
  teil(kopf, new THREE.CylinderGeometry(0.2, 0.2, 0.7, 8).rotateX(Math.PI / 2), matEisen(), 0, 0, -0.1);
  if (n >= 2) zahnrad(g, 0, H - 0.8, 0.98, 0.5, matGold());
  laterneStab(g, -1.2, 1.1, 1.6); if (n >= 3) { kristall(g, 1.2, 0.4, 0.9, 0.2, -0.6, 0.45); kristall(g, -1.0, H + 0.3, -0.8, 0.3, 0.5, 0.4); }
  void volk;
  return verschmelzen(g);
}
/**
 * Kristall-Leuchtfeuer (2 × 2): schlanker Marmorpfeiler mit Goldbändern, oben ein großes strahlendes Kristallbündel in einer Goldfassung, Kristalladern am Schaft.
 * Stufe 1–3: höher, größere Kristalle, Schwebering aus Gold (fest verankert).
 */
export function glatteKristallfeuer(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(2.6, 0.3, 2.6), matSteinMoos(), 0, 0.15, 0);
  const H = 6.8 + n * 1.0;
  teil(g, quader(2.0, 1.1, 2.0), matSteinHell(), 0, 0.85, 0); teil(g, quader(1.3, H - 1.1, 1.3), matSteinHell(), 0, 0.3 + 1.1 + (H - 1.1) / 2, 0);
  for (let i = 0; i < 3; i++) teil(g, quader(1.45, 0.14, 1.45), matGold(), 0, 2.0 + i * (H / 3.4), 0);
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) { const b = teil(g, quader(0.1, H - 3.0, 0.05), matKristallGlut(), Math.sin(a) * 0.67, 2.5 + (H - 3.0) / 2, Math.cos(a) * 0.67, false); b.rotation.y = a; }
  const y = H + 0.3;
  teil(g, new THREE.CylinderGeometry(1.1, 0.8, 0.5, 10), matGold(), 0, y + 0.25, 0);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; teil(g, quader(0.12, 0.9, 0.12), matGold(), Math.cos(a) * 0.95, y + 0.9, Math.sin(a) * 0.95); }
  kristallBuendel(g, 0, y + 0.4, 0, 1.0 + n * 0.3, 6);
  if (n >= 3) teil(g, new THREE.TorusGeometry(1.5, 0.08, 6, 28).rotateX(Math.PI / 2), matGold(), 0, y + 1.9, 0, false);
  kristall(g, 1.1, 0.4, 0.9, 0.2, -0.6, 0.5); kristall(g, -1.0, 0.4, -0.9, 0.2, 0.6, 0.45);
  void volk;
  return verschmelzen(g);
}

// ---------- Fusionstürme: Brandpfeilturm, Leuchtpfeilturm, Zwillingsturm, Glutmörser ----------
/** Feuerschale auf einem Pfosten: Eisenschale, glühende Kohle und Flammenkegel (Flamme selbst kommt zusätzlich aus dampf.ts) */
function feuerschale(g: THREE.Group, x: number, y: number, z: number, s = 1): void {
  teil(g, quader(0.12 * s, 0.9 * s, 0.12 * s), matEisen(), x, y + 0.45 * s, z);
  teil(g, new THREE.CylinderGeometry(0.42 * s, 0.22 * s, 0.3 * s, 10), matEisen(), x, y + 0.95 * s, z);
  teil(g, new THREE.ConeGeometry(0.34 * s, 0.8 * s, 8), matOfenglut(), x, y + 1.45 * s, z, false);
}
/** Brandpfeilturm (Wachturm + Feuertopf): Wachturm mit Feuerschalen auf der Plattform, Pechfässern und Rußspuren; Dach in Glutrot. Stufe 1–3 wie der Wachturm. */
export function glatterBrandturm(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(); g.add(glatteWachturm(stufe, volk || 'glutborn'));
  for (const [x, z] of [[-3.1, 3.1], [3.1, 3.1], [-3.1, -3.1], [3.1, -3.1]]) feuerschale(g, x, 0.3, z, 1.5);
  for (const [x, z] of [[2.9, -1.4], [3.2, -0.5], [2.9, 0.4]]) { teil(g, new THREE.CylinderGeometry(0.42, 0.42, 0.9, 10), matHolzD(), x, 0.75, z); teil(g, new THREE.TorusGeometry(0.42, 0.04, 4, 10).rotateX(Math.PI / 2), matEisen(), x, 0.75, z, false); }
  return verschmelzen(g);
}
/** Leuchtpfeilturm (Wachturm + Licht): Wachturm mit großer Kristall-Laterne unter der Spitze, Lampen an der Plattform und einem Spiegelring. */
export function glatterLeuchtpfeil(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(); g.add(glatteWachturm(stufe, volk));
  for (const [x, z] of [[-3.1, 3.1], [3.1, 3.1], [-3.1, -3.1], [3.1, -3.1]]) laterneStab(g, x, z, 3.2);
  teil(g, new THREE.TorusGeometry(0.9, 0.08, 6, 24).rotateX(Math.PI / 2), matGold(), 0, 16.4, 0, false);
  teil(g, new THREE.SphereGeometry(0.6, 14, 10), matKristallGlut(), 0, 16.7, 0, false);
  return verschmelzen(g);
}
/** Zwillingsturm: zwei Wachtürme nebeneinander, verbunden durch Holzbrücke und Mauerstück, gemeinsame Fahne. */
export function glatterDoppelturm(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group();
  for (const [x, ry] of [[-1.55, 0.2], [1.55, -0.25]] as number[][]) { const t = glatteWachturm(stufe, volk); t.scale.setScalar(0.62); t.position.set(x, 0, 0); t.rotation.y = ry; g.add(t); }
  teil(g, quader(1.2, 4.5, 2.6), matStein(), 0, 2.25, 0); teil(g, quader(1.4, 0.2, 2.8), matSteinHell(), 0, 4.6, 0);
  teil(g, quader(1.6, 0.18, 1.1), matHolzD(), 0, 6.3, 0); for (const sz of [-0.5, 0.5]) teil(g, quader(1.6, 0.5, 0.06), matHolz(), 0, 6.65, sz);
  teil(g, new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), matGold(), 0, 8.0, 0, false); teil(g, new THREE.PlaneGeometry(1.3, 0.8), matFahne(), 0.65, 8.8, 0, false);
  return verschmelzen(g);
}
/** Glutmörser (zwei Feuertöpfe): zwei Kesseltürme, verbunden durch eine Kupferbrücke, dazwischen der schwere Mörserschlund auf Lafette. */
export function glatterGlutmoerser(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-1.6, 1.6]) { const t = glatterFeuertopf(stufe, -1, volk); t.scale.setScalar(0.66); t.position.set(x, 0, 0); g.add(t); }
  teil(g, quader(2.2, 0.3, 1.4), matKupfer(), 0, 4.9, 0);
  teil(g, new THREE.CylinderGeometry(0.9, 1.3, 1.6, 14), matEisen(), 0, 5.9, 0.2).rotation.x = -0.35; teil(g, new THREE.TorusGeometry(0.95, 0.1, 6, 14), matGold(), 0, 6.55, 0.4, false).rotation.x = Math.PI / 2 - 0.35;
  teil(g, new THREE.CircleGeometry(0.75, 14), matOfenglut(), 0, 6.62, 0.38, false).rotation.x = -Math.PI / 2 - 0.35;
  return verschmelzen(g);
}

// ---------- Türme des 5. Zeitalters (Äther & Sterne): Ätherbogen, Sternkanone, Lichtsäule ----------
const matAether = () => stoff('aether', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#b7e8ff').multiplyScalar(1.6), toneMapped: false }));
const matLichtbahn = () => stoff('lichtbahn', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#dff6ff').multiplyScalar(1.3), transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }));
/**
 * Ätherbogen: heller Marmorturm mit Goldbändern, oben ein riesiger Bogen aus Gold und Kristall, dessen Sehne aus Licht besteht; Pfeil aus Licht liegt auf.
 * Stufe 1–3: höher, größerer Bogen, Kristallringe. zw: nicht benutzt (keine Zweige im 5. Zeitalter).
 */
export function glatterAetherbogen(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.4, 0.35, 6.2), matSteinMoos(), 0, 0.175, 0);
  const H = 9.5 + n * 1.0;
  teil(g, quader(5.2, 1.5, 5.2), matSteinHell(), 0, 1.05, 0); teil(g, quader(3.6, H - 1.5, 3.6), matSteinHell(), 0, 0.3 + 1.5 + (H - 1.5) / 2, 0);
  for (const f of [0.3, 0.55, 0.8]) teil(g, quader(3.85, 0.2, 3.85), matGold(), 0, H * f + 0.3, 0);
  for (const [x, z] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]]) { teil(g, quader(0.4, H - 1.2, 0.4), matStein(), x, 1.2 + (H - 1.2) / 2, z); teil(g, new THREE.SphereGeometry(0.28, 8, 6), matGold(), x, H + 0.1, z, false); }
  for (const sx of [-0.9, 0.9]) teil(g, quader(0.12, H - 3.0, 0.05), matAether(), sx, 2.7 + (H - 3.0) / 2, 1.83, false);
  teil(g, rahmen(1.0, 1.7, 0.2, 0.45), matStein(), 0, 0.3, 2.65); teil(g, weltUV(new THREE.ExtrudeGeometry(bogen(1.0, 1.7), { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), 2), matHolzD(), 0, 0.3, 2.75);
  const y = H + 0.4, R = 2.2 + n * 0.5;
  teil(g, quader(4.6, 0.4, 4.6), matGold(), 0, y, 0);
  const bg = teil(g, new THREE.TorusGeometry(R, 0.22, 8, 36, Math.PI), matGold(), 0, y + 0.6, 0.3, false); bg.rotation.set(0, 0, 0); bg.rotation.z = 0;
  const bg2 = teil(g, new THREE.TorusGeometry(R, 0.1, 6, 36, Math.PI), matKristall(), 0, y + 0.6, 0.3, false); bg2.scale.set(1, 1, 1);
  for (let i = 0; i < 5; i++) { const a = Math.PI * (0.12 + 0.19 * i), k = teil(g, new THREE.OctahedronGeometry(1, 0), matKristall(), Math.cos(a) * R, y + 0.6 + Math.sin(a) * R, 0.3, false); k.scale.set(0.2, 0.5, 0.2); k.rotation.z = a - Math.PI / 2; }
  teil(g, quader(0.04, 2 * R, 0.04), matAether(), 0, y + 0.6, 0.3 + 0.0, false).rotation.z = 0;
  teil(g, quader(0.08, 0.08, 3.4), matAether(), 0, y + 0.6 + R * 0.2, 1.4, false);
  teil(g, new THREE.ConeGeometry(0.2, 0.6, 6).rotateX(Math.PI / 2), matAether(), 0, y + 0.6 + R * 0.2, 3.2, false);
  if (n >= 3) { teil(g, new THREE.TorusGeometry(1.0, 0.07, 6, 24).rotateX(Math.PI / 2), matGold(), 0, y + 2.4 + R, 0.3, false); kristall(g, 2.6, 1.3, 2.2, 0.3, -0.8, 0.6); }
  void volk;
  return verschmelzen(g);
}
/**
 * Sternkanone: dunkler Turm mit Sternkuppel, schwere Kanone mit Sternenmündung auf drehbarer Lafette, Sternkristalle um die Mündung und Goldringe.
 * Stufe 1–3: höher, zweiter Ring, größere Kristalle.
 */
export function glatteSternkanone(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.4, 0.35, 6.2), matSteinMoos(), 0, 0.175, 0);
  const H = 8.2 + n * 0.9, r = 2.5;
  teil(g, new THREE.CylinderGeometry(r * 1.2, r * 1.3, 1.0, 26), matStein(), 0, 0.55, 0); teil(g, zyl(r, H), matStein(), 0, H / 2 + 0.3, 0);
  for (const f of [0.3, 0.65, 1.0]) teil(g, new THREE.CylinderGeometry(r * 1.07, r * 1.07, 0.28, 26), matGold(), 0, H * f + 0.3, 0);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; teil(g, new THREE.BoxGeometry(0.1, H * 0.6, 0.04), matAether(), Math.cos(a) * (r + 0.03), H * 0.5, Math.sin(a) * (r + 0.03), false).rotation.y = -a; }
  teil(g, rahmen(1.1, 1.8, 0.2, 0.45), matStein(), 0, 0.3, r + 0.1); teil(g, weltUV(new THREE.ExtrudeGeometry(bogen(1.1, 1.8), { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), 2), matEisen(), 0, 0.3, r + 0.2);
  const y0 = H + 0.6;
  teil(g, new THREE.CylinderGeometry(r * 1.3, r * 1.2, 0.5, 26), matStein(), 0, y0 - 0.1, 0);
  teil(g, new THREE.CylinderGeometry(1.5, 1.8, 1.0, 16), matEisen(), 0, y0 + 0.55, 0); teil(g, quader(2.6, 0.5, 1.8), matEisen(), 0, y0 + 1.3, 0);
  const rohr = new THREE.Group(); rohr.position.set(0, y0 + 1.7, 0); rohr.rotation.x = -0.28; g.add(rohr);
  teil(rohr, new THREE.CylinderGeometry(0.62, 0.85, 4.6, 16).rotateX(Math.PI / 2), matEisen(), 0, 0, 1.6);
  for (const z of [0.4, 1.6, 2.8]) teil(rohr, new THREE.TorusGeometry(0.75 - z * 0.03, 0.08, 6, 16), matGold(), 0, 0, z, false);
  teil(rohr, new THREE.CylinderGeometry(0.42, 0.42, 0.06, 14).rotateX(Math.PI / 2), matAether(), 0, 0, 3.95, false);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, k = teil(rohr, new THREE.OctahedronGeometry(1, 0), matKristall(), Math.cos(a) * 0.85, Math.sin(a) * 0.85, 3.7, false); k.scale.set(0.12, 0.12, 0.5 + n * 0.12); }
  const st = teil(g, new THREE.OctahedronGeometry(1, 0), matKristall(), 0, y0 + 3.7, -1.2, false); st.scale.set(0.5, 1.1 + n * 0.2, 0.5);
  if (n >= 2) teil(g, new THREE.TorusGeometry(1.2, 0.08, 6, 24).rotateX(Math.PI / 2), matGold(), 0, y0 + 3.2, -1.2, false);
  if (n >= 3) { kristall(g, 2.5, 1.4, 1.9, 0.3, -0.8, 0.6); kristall(g, -2.4, H * 0.6, 1.0, 0.2, 0.8, 0.55); }
  void volk;
  return verschmelzen(g);
}
/**
 * Lichtsäule (2 × 2): schlanke Marmorsäule mit Goldringen und Kristallkern, aus der Spitze steigt eine Lichtbahn (durchscheinend) in den Himmel.
 * Stufe 1–3: höher, mehr Ringe, breitere Lichtbahn.
 */
export function glatteLichtsaeule(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(2.6, 0.3, 2.6), matSteinMoos(), 0, 0.15, 0);
  const H = 7.4 + n * 1.0;
  teil(g, quader(2.0, 1.1, 2.0), matSteinHell(), 0, 0.85, 0); teil(g, quader(1.2, H - 1.1, 1.2), matSteinHell(), 0, 0.3 + 1.1 + (H - 1.1) / 2, 0);
  for (let i = 0; i < 2 + n; i++) teil(g, quader(1.4, 0.14, 1.4), matGold(), 0, 2.0 + i * (H - 2.2) / (1 + n), 0);
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) teil(g, quader(0.08, H - 2.6, 0.04), matAether(), Math.sin(a) * 0.62, 2.3 + (H - 2.6) / 2, Math.cos(a) * 0.62, false).rotation.y = a;
  const y = H + 0.3;
  teil(g, new THREE.CylinderGeometry(1.0, 0.7, 0.5, 10), matGold(), 0, y + 0.25, 0);
  const k = teil(g, new THREE.OctahedronGeometry(1, 0), matKristall(), 0, y + 1.5, 0, false); k.scale.set(0.5 + n * 0.1, 1.2 + n * 0.2, 0.5 + n * 0.1);
  teil(g, new THREE.CylinderGeometry(0.28 + n * 0.1, 0.4 + n * 0.12, 26, 12, 1, true), matLichtbahn(), 0, y + 14.5, 0, false);
  for (let i = 0; i < n + 1; i++) teil(g, new THREE.TorusGeometry(1.0 + i * 0.25, 0.05, 6, 24).rotateX(Math.PI / 2), matGold(), 0, y + 2.4 + i * 0.7, 0, false);
  kristall(g, 1.1, 0.4, 0.9, 0.2, -0.6, 0.5); kristall(g, -1.0, 0.4, -0.9, 0.2, 0.6, 0.45);
  void volk;
  return verschmelzen(g);
}

// ---------- Völkertürme des 5. Zeitalters: Sonnenstrahl (Hainmar), Plasmawerfer (Glutborn), Sturmturm (Sturmweber) ----------
const matSonne = () => stoff('sonne', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd470').multiplyScalar(1.7), toneMapped: false }));
const matPlasma = () => stoff('plasma', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5fa8').multiplyScalar(1.6), toneMapped: false }));
const matBlitz = () => stoff('blitzblau', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#bcd8ff').multiplyScalar(1.7), toneMapped: false }));
/**
 * Sonnenstrahl (Hainmar): lebender Holzturm – dicker Stamm auf Wurzelwerk, Laubkranz, oben eine goldene Sonnenscheibe mit Strahlenkranz, aus der der Strahl nach vorn geht.
 * Stufe 1–3: höher, größerer Strahlenkranz, Blüten.
 */
export function glatterSonnenstrahl(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.4, 0.3, 6.2), matSteinMoos(), 0, 0.15, 0);
  const H = 9.0 + n * 1.0, r = 1.9;
  teil(g, new THREE.CylinderGeometry(r * 0.95, r * 1.2, H, 14, 4), matHolz(), 0, H / 2 + 0.3, 0);
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.3, w = teil(g, new THREE.CylinderGeometry(0.28, 0.5, 3.2, 7), matHolzD(), Math.cos(a) * 2.1, 1.0, Math.sin(a) * 2.1); w.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); }
  for (const yy of [0.25, 0.55, 0.8]) for (let i = 0; i < 5; i++) { const a = i * 1.3 + yy * 7, bl = teil(g, new THREE.SphereGeometry(0.7 - yy * 0.2, 8, 6), matFarbe('#4f8a3c'), Math.cos(a) * (r + 0.1), H * yy + 0.3, Math.sin(a) * (r + 0.1)); bl.scale.set(1, 0.7, 1); }
  teil(g, rahmen(1.0, 1.7, 0.2, 0.45), matHolzD(), 0, 0.3, r + 0.15); teil(g, quader(0.9, 1.5, 0.1), matHolz(), 0, 1.1, r + 0.35);
  const y = H + 0.6;
  teil(g, new THREE.CylinderGeometry(2.4, 1.2, 1.0, 14), matHolzD(), 0, y, 0);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, b = teil(g, new THREE.SphereGeometry(0.55, 8, 6), matFarbe('#5fa04a'), Math.cos(a) * 2.2, y + 0.5, Math.sin(a) * 2.2); b.scale.set(1, 0.6, 1); }
  const R = 1.3 + n * 0.3, sc = teil(g, new THREE.CylinderGeometry(R, R, 0.3, 24).rotateX(Math.PI / 2), matSonne(), 0, y + 2.3, 0.2, false);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, k = teil(g, new THREE.ConeGeometry(0.25, 1.0 + (i % 2) * 0.5, 5), matSonne(), Math.cos(a) * (R + 0.7), y + 2.3 + Math.sin(a) * (R + 0.7), 0.2, false); k.rotation.z = a - Math.PI / 2; }
  teil(g, new THREE.CylinderGeometry(0.28, 0.28, 3.2, 8).rotateX(Math.PI / 2), matSonne(), 0, y + 2.3, 2.1, false);
  teil(g, new THREE.TorusGeometry(R + 0.15, 0.12, 6, 24), matHolzD(), 0, y + 2.3, 0.05, false);
  teil(g, quader(0.5, 2.2, 0.5), matHolzD(), 0, y + 1.2, -0.1);
  if (n >= 3) for (let i = 0; i < 5; i++) { const a = i * 1.2, bl = teil(g, new THREE.SphereGeometry(0.22, 6, 5), matFarbe(i % 2 ? '#ffd470' : '#ff9ad0'), Math.cos(a) * 2.0, y + 0.9, Math.sin(a) * 2.0, false); void bl; }
  void volk;
  return verschmelzen(g);
}
/**
 * Plasmawerfer (Glutborn): dunkler Basaltturm mit Kupferbändern und Glutadern, oben ein Käfig aus Kupferzinken um eine leuchtende Plasmakugel, Kupferrohre am Schaft, Plasmakanone nach vorn.
 * Stufe 1–3: höher, größere Kugel, zweiter Zinkenring.
 */
export function glatterPlasmawerfer(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.4, 0.35, 6.2), matSteinMoos(), 0, 0.175, 0);
  const H = 8.4 + n * 0.9, r = 2.6;
  teil(g, new THREE.CylinderGeometry(r * 1.2, r * 1.3, 1.0, 8), matStein(), 0, 0.55, 0); teil(g, new THREE.CylinderGeometry(r, r * 1.08, H, 8), matSteinMoos(), 0, H / 2 + 0.3, 0);
  for (const f of [0.28, 0.6, 0.95]) teil(g, new THREE.CylinderGeometry(r * 1.06, r * 1.06, 0.3, 8), matKupfer(), 0, H * f + 0.3, 0);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.4; teil(g, new THREE.BoxGeometry(0.12, H * 0.55, 0.05), matOfenglut(), Math.cos(a) * (r * 0.95), H * 0.45, Math.sin(a) * (r * 0.95), false).rotation.y = -a; }
  for (const sx of [-1, 1]) { teil(g, quader(0.24, H * 0.8, 0.24), matKupfer(), sx * (r + 0.5), H * 0.45, -0.4); teil(g, quader(0.9, 0.22, 0.22), matKupfer(), sx * (r + 0.1), H * 0.8, -0.4); }
  teil(g, rahmen(1.1, 1.8, 0.2, 0.45), matStein(), 0, 0.3, r * 0.92 + 0.1); teil(g, weltUV(new THREE.ExtrudeGeometry(bogen(1.1, 1.8), { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), 2), matEisen(), 0, 0.3, r * 0.92 + 0.2);
  const y0 = H + 0.6;
  teil(g, new THREE.CylinderGeometry(r * 1.2, r * 1.1, 0.5, 8), matStein(), 0, y0 - 0.1, 0);
  const rb = 0.9 + n * 0.25;
  teil(g, new THREE.SphereGeometry(rb, 16, 12), matPlasma(), 0, y0 + 2.6, 0, false);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, z = teil(g, new THREE.ConeGeometry(0.2, 3.2, 6), matKupfer(), Math.cos(a) * (rb + 0.7), y0 + 1.7, Math.sin(a) * (rb + 0.7)); z.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); }
  teil(g, new THREE.TorusGeometry(rb + 0.9, 0.12, 6, 24).rotateX(Math.PI / 2), matKupfer(), 0, y0 + 0.9, 0, false);
  if (n >= 2) teil(g, new THREE.TorusGeometry(rb + 0.4, 0.1, 6, 24).rotateX(Math.PI / 2), matKupfer(), 0, y0 + 3.6, 0, false);
  const rohr = teil(g, new THREE.CylinderGeometry(0.5, 0.7, 3.4, 12).rotateX(Math.PI / 2), matKupfer(), 0, y0 + 1.1, 2.6); rohr.rotation.x = -0.12;
  teil(g, new THREE.CylinderGeometry(0.36, 0.36, 0.06, 12).rotateX(Math.PI / 2), matPlasma(), 0, y0 + 1.15, 4.35, false);
  if (n >= 3) { kristall(g, 2.6, 1.3, 2.0, 0.3, -0.8, 0.6); kristall(g, -2.5, H * 0.6, 1.2, 0.2, 0.8, 0.5); }
  void volk;
  return verschmelzen(g);
}
/**
 * Sturmturm (Sturmweber): heller Marmorturm mit Messingbändern, an der Spitze ein Ring aus Messing-Windrädern und Blitzableitern um eine bläulich leuchtende Sturmkrone.
 * Stufe 1–3: höher, mehr Windräder, größere Krone.
 */
export function glatterSturmturm(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.4, 0.35, 6.2), matSteinMoos(), 0, 0.175, 0);
  const H = 9.6 + n * 1.0;
  teil(g, quader(5.0, 1.4, 5.0), matSteinHell(), 0, 1.0, 0); teil(g, quader(3.5, H - 1.4, 3.5), matSteinHell(), 0, 0.3 + 1.4 + (H - 1.4) / 2, 0);
  for (const f of [0.28, 0.55, 0.82]) teil(g, quader(3.75, 0.2, 3.75), matGold(), 0, H * f + 0.3, 0);
  for (const [x, z] of [[-1.85, -1.85], [1.85, -1.85], [-1.85, 1.85], [1.85, 1.85]]) { teil(g, quader(0.35, H - 1.2, 0.35), matStein(), x, 1.2 + (H - 1.2) / 2, z); teil(g, quader(0.08, 2.4, 0.08), matEisen(), x, H + 1.4, z); teil(g, new THREE.SphereGeometry(0.13, 8, 6), matBlitz(), x, H + 2.7, z, false); }
  for (const sx of [-0.8, 0.8]) teil(g, quader(0.1, H - 3.0, 0.05), matBlitz(), sx, 2.7 + (H - 3.0) / 2, 1.78, false);
  teil(g, rahmen(1.0, 1.7, 0.2, 0.45), matStein(), 0, 0.3, 2.5); teil(g, weltUV(new THREE.ExtrudeGeometry(bogen(1.0, 1.7), { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), 2), matHolzD(), 0, 0.3, 2.6);
  const y = H + 0.5;
  teil(g, quader(4.4, 0.4, 4.4), matGold(), 0, y, 0);
  const nR = 3 + n;
  for (let i = 0; i < nR; i++) { const a = i / nR * Math.PI * 2, x = Math.cos(a) * 1.9, z = Math.sin(a) * 1.9, mast = teil(g, quader(0.12, 1.8, 0.12), matGold(), x, y + 1.1, z); void mast; for (let k = 0; k < 4; k++) { const fl = teil(g, new THREE.BoxGeometry(0.9, 0.12, 0.28), matGold(), x, y + 2.0, z, false); fl.rotation.y = k * Math.PI / 4 + a; } }
  const sr = 0.7 + n * 0.2; teil(g, new THREE.SphereGeometry(sr, 14, 10), matBlitz(), 0, y + 1.7, 0, false);
  teil(g, new THREE.TorusGeometry(sr + 0.6, 0.1, 6, 24).rotateX(Math.PI / 2), matGold(), 0, y + 1.7, 0, false);
  if (n >= 3) { kristall(g, 2.4, 1.3, 2.0, 0.3, -0.8, 0.6); teil(g, new THREE.TorusGeometry(sr + 1.2, 0.08, 6, 24).rotateX(Math.PI / 2), matBlitz(), 0, y + 3.0, 0, false); }
  void volk;
  return verschmelzen(g);
}

// ---------- Großbauten der Glutborn: Lavaschleuder, Schlackengrund, Feuerschlund ----------
const matBasalt = () => stoff('basalt', () => FABRIK.licht({ map: steinTex(), color: '#6a625c', roughness: 0.9, metalness: 0 }, 1.2));
/**
 * Lavaschleuder: Basaltsockel mit Kupferbändern, darauf ein Trebuchet aus dunklem Holz und Eisen – Wurfarm mit glühendem Lavakorb, Gegengewicht aus Basaltblöcken, Zugseile und Glutbehälter.
 * Stufe 1–3: längerer Arm, zweiter Gegengewichtskasten, Kristall.
 */
export function glatteLavaschleuder(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.6, 0.35, 6.4), matSteinMoos(), 0, 0.175, 0);
  teil(g, quader(5.6, 1.2, 4.2), matBasalt(), 0, 0.95, 0); teil(g, quader(5.8, 0.18, 4.4), matKupfer(), 0, 1.66, 0);
  for (const sx of [-1, 1]) { const b = teil(g, quader(0.4, 6.0, 0.4), matHolzD(), sx * 1.9, 4.5, 0); b.rotation.z = -sx * 0.22; const b2 = teil(g, quader(0.4, 6.0, 0.4), matHolzD(), sx * 1.9, 4.5, 0); b2.rotation.x = 0; }
  teil(g, quader(4.4, 0.3, 0.3), matEisen(), 0, 7.2, 0); for (const sx of [-1, 1]) teil(g, quader(0.3, 0.3, 4.2), matHolzD(), sx * 1.6, 1.9, 0);
  const L = 7.0 + n * 0.8, arm = new THREE.Group(); arm.position.set(0, 7.2, 0); arm.rotation.x = -0.55; g.add(arm);
  teil(arm, quader(0.34, 0.34, L), matHolz(), 0, 0, L * 0.3 - 1.0);
  teil(arm, new THREE.CylinderGeometry(0.7, 0.45, 0.8, 10), matEisen(), 0, 0.3, L * 0.8 - 1.0); teil(arm, new THREE.SphereGeometry(0.5, 10, 8), matOfenglut(), 0, 0.85, L * 0.8 - 1.0, false);
  teil(arm, quader(1.8, 1.6, 1.4), matBasalt(), 0, -1.2, -L * 0.2 - 0.6); teil(arm, quader(1.9, 0.2, 1.5), matEisen(), 0, -0.4, -L * 0.2 - 0.6);
  if (n >= 2) teil(arm, quader(1.6, 1.2, 1.2), matBasalt(), 0, -2.6, -L * 0.2 - 0.6);
  for (let i = 0; i < 3; i++) teil(g, new THREE.CylinderGeometry(0.36, 0.36, 0.7, 8), matKupfer(), -2.2 + i * 0.5, 2.2, 1.6 + (i % 2) * 0.2);
  for (const [x, z] of [[2.3, 1.7], [2.3, -1.7]]) { teil(g, new THREE.CylinderGeometry(0.5, 0.45, 0.8, 10), matEisen(), x, 2.1, z); teil(g, new THREE.CylinderGeometry(0.42, 0.42, 0.05, 10), matOfenglut(), x, 2.52, z, false); }
  teil(g, rahmen(1.0, 1.7, 0.2, 0.45), matBasalt(), 0, 0.3, 2.15); teil(g, quader(0.9, 1.5, 0.1), matEisen(), 0, 1.0, 2.3);
  if (n >= 3) { kristall(g, -2.4, 1.8, 1.6, 0.3, 0.8, 0.6); kristall(g, 2.6, 1.8, -1.2, 0.2, -0.8, 0.55); }
  void volk;
  return verschmelzen(g);
}
/**
 * Schlackengrund: kreisrunder Basaltring um einen großen Kupferkessel mit glühender Schlacke, glühende Rinnen im Boden, Schornsteine, Kupferrohre zum Kessel.
 * Stufe 1–3: größerer Kessel, mehr Schornsteine, Zahnräder.
 */
export function glatterSchlackengrund(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.6, 0.3, 6.4), matSteinMoos(), 0, 0.15, 0);
  teil(g, new THREE.CylinderGeometry(2.9, 3.0, 0.5, 20), matBasalt(), 0, 0.5, 0); teil(g, new THREE.CylinderGeometry(2.5, 2.5, 0.06, 20), matOfenglut(), 0, 0.78, 0, false);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; teil(g, quader(0.9, 0.18, 0.14), matOfenglut(), Math.cos(a) * 2.0, 0.84, Math.sin(a) * 2.0, false).rotation.y = -a; }
  const R = 1.4 + n * 0.15;
  teil(g, new THREE.CylinderGeometry(R * 0.7, R, 1.8, 18), matKupfer(), 0, 1.8, 0); teil(g, new THREE.TorusGeometry(R * 0.7, 0.13, 6, 20).rotateX(Math.PI / 2), matKupfer(), 0, 2.72, 0, false);
  teil(g, new THREE.CylinderGeometry(R * 0.62, R * 0.62, 0.05, 18), matOfenglut(), 0, 2.62, 0, false);
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; teil(g, quader(0.2, 1.2, 0.2), matEisen(), Math.cos(a) * (R + 0.2), 1.2, Math.sin(a) * (R + 0.2)); }
  for (let i = 0; i < 2 + n; i++) { const a = i / (2 + n) * Math.PI * 2 + 0.9, h = 4.2 + (i % 2) * 1.2; teil(g, new THREE.CylinderGeometry(0.4, 0.55, h, 8), matBasalt(), Math.cos(a) * 2.7, h / 2, Math.sin(a) * 2.7); teil(g, new THREE.CylinderGeometry(0.5, 0.4, 0.3, 8), matEisen(), Math.cos(a) * 2.7, h, Math.sin(a) * 2.7); teil(g, new THREE.CylinderGeometry(0.28, 0.28, 0.06, 8), matOfenglut(), Math.cos(a) * 2.7, h + 0.16, Math.sin(a) * 2.7, false); teil(g, new THREE.CylinderGeometry(0.1, 0.1, 2.0, 6), matKupfer(), Math.cos(a) * 1.9, 2.2, Math.sin(a) * 1.9).rotation.z = 0.7; }
  if (n >= 2) zahnrad(g, 0, 1.6, 3.0, 0.9, matKupfer());
  teil(g, rahmen(1.0, 1.4, 0.2, 0.4), matBasalt(), -1.6, 0.3, 2.9); teil(g, quader(0.9, 1.2, 0.1), matEisen(), -1.6, 0.9, 3.0);
  if (n >= 3) kristall(g, 2.6, 0.8, 2.4, 0.2, -0.6, 0.55);
  void volk;
  return verschmelzen(g);
}
/**
 * Feuerschlund: hoher, schlanker Basaltschlot (Vulkankegel), oben offene, glühende Mündung mit Kupferkrone, Glutadern am Hang, Flammen aus dampf.ts.
 * Stufe 1–3: höher, breitere Mündung, Kristalle am Rand.
 */
export function glatterFeuerschlund(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.6, 0.3, 6.4), matSteinMoos(), 0, 0.15, 0);
  const H = 8.0 + n * 1.0;
  teil(g, new THREE.CylinderGeometry(1.6 + n * 0.2, 3.0, H, 12, 3), matBasalt(), 0, H / 2 + 0.3, 0);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.2, f = 0.25 + (i % 3) * 0.22; teil(g, new THREE.BoxGeometry(0.12, H * 0.38, 0.06), matOfenglut(), Math.cos(a) * (3.0 - 1.4 * f) * 0.96, H * f + 0.5, Math.sin(a) * (3.0 - 1.4 * f) * 0.96, false).rotation.set(0, -a, 0.2); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, b = teil(g, new THREE.DodecahedronGeometry(0.7 + (i % 2) * 0.3, 0), matBasalt(), Math.cos(a) * 3.1, 0.7, Math.sin(a) * 3.1); b.rotation.set(i, i * 2, 0); }
  const y = H + 0.3, rm = 1.6 + n * 0.2;
  teil(g, new THREE.TorusGeometry(rm, 0.4, 8, 18).rotateX(Math.PI / 2), matKupfer(), 0, y, 0);
  teil(g, new THREE.CylinderGeometry(rm - 0.1, rm - 0.1, 0.06, 18), matOfenglut(), 0, y - 0.05, 0, false);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, k = teil(g, new THREE.ConeGeometry(0.22, 1.2, 5), matKupfer(), Math.cos(a) * (rm + 0.15), y + 0.6, Math.sin(a) * (rm + 0.15)); k.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25); }
  teil(g, rahmen(1.0, 1.7, 0.2, 0.45), matBasalt(), 0, 0.3, 2.8); teil(g, quader(0.9, 1.5, 0.1), matEisen(), 0, 1.0, 2.95);
  if (n >= 3) { kristall(g, 2.0, y - 0.2, 1.4, 0.3, -0.8, 0.55); kristall(g, -2.0, y - 0.2, -1.2, 0.2, 0.8, 0.5); }
  void volk;
  return verschmelzen(g);
}

// =====================================================================================================================
// Großbauten Hainmar und Sturmweber, Wunder, Fallen, Siegelstein, Ruinen, Baustelle
// =====================================================================================================================
const matGruen = () => stoff('gruenglut', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#7dff9a').multiplyScalar(1.5), toneMapped: false }));
const matPurpur = () => stoff('purpurglut', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#b07cff').multiplyScalar(1.6), toneMapped: false }));
const matOel = () => stoff('oel', () => FABRIK.licht({ color: '#120e0a', roughness: 0.12, metalness: 0.7 }, 1.4));
const matSchild = () => stoff('schildkuppel', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#bff7ff').multiplyScalar(1.1), transparent: true, opacity: 0.13, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
/** Stab/Ast von a nach b mit Radien (r0 bei a, r1 bei b) */
function stab(g: THREE.Group, a: number[], b: number[], r0: number, r1: number, mat: THREE.Material, seg = 8, schatten = true): THREE.Mesh {
  const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = Math.max(1e-3, v.length());
  const m = teil(g, new THREE.CylinderGeometry(r1, r0, len, seg, 1), mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, schatten);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); return m;
}
const klecks = (g: THREE.Group, x: number, y: number, z: number, rx: number, ry: number, rz: number, mat: THREE.Material): THREE.Mesh => { const m = teil(g, new THREE.SphereGeometry(1, 12, 8), mat, x, y, z); m.scale.set(rx, ry, rz); return m; };

/** Samenschleuder (Hainmar): lebender Baum auf Wurzelhügel, ein gewaltiger Ast biegt sich nach vorn und trägt die Samenkapsel; Stufe 1–3: längerer Ast, mehr Laub, Harztropfen. */
export function glatteSamenschleuder(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  klecks(g, 0, 0.1, 0, 3.6, 0.7, 3.6, matFarbe('#3f6a2c'));
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; stab(g, [Math.cos(a) * 0.5, 1.6, Math.sin(a) * 0.5], [Math.cos(a) * 2.6, 0.1, Math.sin(a) * 2.6], 0.4, 0.15, matHolzD(), 6); }
  stab(g, [0, 0.4, 0], [0, 4.2, 0], 1.0, 0.65, matHolz(), 10);
  const L = n * 0.5, P: number[][] = [[0, 4.2, 0], [0, 6.4, -0.9], [0, 8.4 + L, 0.4], [0, 9.6 + L, 2.4], [0, 9.8 + L, 4.2 + L]];
  for (let i = 0; i < P.length - 1; i++) stab(g, P[i], P[i + 1], 0.62 - i * 0.1, 0.52 - i * 0.1, matHolz(), 8);
  const e = P[P.length - 1]; klecks(g, e[0], e[1] + 0.2, e[2], 0.75, 0.75, 0.75, matFarbe('#7a5a2a')); klecks(g, e[0], e[1] + 0.5, e[2] + 0.2, 0.4, 0.4, 0.4, matSonne());
  for (let i = 0; i < 6 + n * 2; i++) { const a = i * 1.9, h = 5.2 + (i % 4) * 1.1; klecks(g, Math.cos(a) * 1.6, h, Math.sin(a) * 1.6 - 0.4, 1.0 + (i % 3) * 0.3, 0.55, 1.0 + (i % 2) * 0.3, i % 2 ? matFarbe('#5fa04a') : matFarbe('#4f8a3c')); }
  for (let i = 0; i < 4; i++) klecks(g, -2.4 + i * 0.6, 0.55, 2.3 + (i % 2) * 0.3, 0.38, 0.38, 0.38, matFarbe('#a07a3a'));
  if (n >= 3) for (let i = 0; i < 4; i++) klecks(g, 0.5, 5.6 + i * 0.9, 0.3 * i, 0.13, 0.2, 0.13, matSonne());
  void volk; return verschmelzen(g);
}
/** Wurzelkreis (Hainmar): Moosscheibe mit Kreis aus Runensteinen, über denen sich uralte Wurzeln zur Mitte wölben, in der Mitte ein grün leuchtender Stein; Stufe 1–3: mehr Steine und Wurzeln. */
export function glatterWurzelkreis(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, new THREE.CylinderGeometry(4.5, 4.8, 0.3, 28), matFarbe('#3f6a2c'), 0, 0.15, 0);
  const k = 4 + n * 2;
  for (let i = 0; i < k; i++) {
    const a = i / k * Math.PI * 2, x = Math.cos(a) * 3.9, z = Math.sin(a) * 3.9, st = teil(g, quader(0.9, 2.6 + (i % 3) * 0.4, 0.6), matSteinMoos(), x, 1.5, z); st.rotation.y = -a + 0.2 * (i % 3 - 1);
    teil(g, new THREE.BoxGeometry(0.1, 0.5, 0.05), matGruen(), x * 0.93, 1.9 + (i % 2) * 0.3, z * 0.93, false).rotation.y = -a;
    if (i % 2 === 0) { const t = [x, 2.9, z], m = [Math.cos(a) * 2.2, 4.4 + (i % 4) * 0.3, Math.sin(a) * 2.2], e = [0, 3.4 + (i % 3) * 0.3, 0]; stab(g, t, m, 0.3, 0.26, matHolzD(), 6); stab(g, m, e, 0.26, 0.2, matHolzD(), 6); }
  }
  teil(g, new THREE.CylinderGeometry(0.9, 1.1, 1.0, 8), matStein(), 0, 0.8, 0); const c = teil(g, new THREE.OctahedronGeometry(1, 0), matGruen(), 0, 2.2, 0, false); c.scale.set(0.5, 1.0 + n * 0.15, 0.5);
  for (let i = 0; i < 5 + n * 2; i++) { const a = i * 2.4; klecks(g, Math.cos(a) * (2.6 + (i % 2)), 0.4, Math.sin(a) * (2.6 + (i % 2)), 0.5, 0.25, 0.5, matFarbe('#5fa04a')); }
  void volk; return verschmelzen(g);
}
/** Sonnenblüte (Hainmar): hoher Stängel mit Blättern, oben eine riesige Blüte mit Goldblättern und glühender Scheibe, der Sonne zugewandt; Stufe 1–3: höher, mehr Blütenblätter. */
export function glatteSonnenbluete(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), H = 8.5 + n * 1.3;
  klecks(g, 0, 0.1, 0, 3.0, 0.6, 3.0, matFarbe('#3f6a2c'));
  stab(g, [0, 0.2, 0], [0.2, H * 0.5, -0.1], 0.5, 0.38, matFarbe('#4f8a3c'), 8); stab(g, [0.2, H * 0.5, -0.1], [0.3, H, 0.3], 0.38, 0.3, matFarbe('#4f8a3c'), 8);
  for (const [y, s] of [[2.2, 1], [4.4, -1], [6.4, 1], [8.0, -1]] as number[][]) if (y < H - 1) { const b = klecks(g, s * 1.6, y, 0, 1.8, 0.14, 0.9, matFarbe('#5fa04a')); b.rotation.z = -s * 0.35; }
  const kopf = new THREE.Group(); kopf.position.set(0.3, H + 0.3, 0.5); kopf.rotation.x = -0.45; g.add(kopf);
  teil(kopf, new THREE.CylinderGeometry(1.6, 1.4, 0.5, 22).rotateX(Math.PI / 2), matFarbe('#7a4a1a'), 0, 0, 0, false);
  teil(kopf, new THREE.CylinderGeometry(1.0, 1.0, 0.12, 22).rotateX(Math.PI / 2), matSonne(), 0, 0, 0.3, false);
  const k = 14 + n * 4; for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2, p = teil(kopf, new THREE.ConeGeometry(0.32, 1.7, 5), matFarbe(i % 2 ? '#ffc93a' : '#ffb020'), Math.cos(a) * 2.1, Math.sin(a) * 2.1, 0.05, false); p.rotation.z = a - Math.PI / 2; p.scale.z = 0.4; }
  void volk; return verschmelzen(g);
}
/** Böenkanone (Sturmweber): Marmorsockel mit Messingdrehkranz, großes Trichterrohr mit Messingringen und blau leuchtender Mündung, Windkessel und Rohre; Stufe 1–3: längeres Rohr, mehr Ringe. */
export function glatteBoeenkanone(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, quader(6.2, 0.4, 6.0), matSteinMoos(), 0, 0.2, 0); teil(g, quader(5.4, 1.2, 5.2), matSteinHell(), 0, 1.0, 0); teil(g, new THREE.CylinderGeometry(2.0, 2.3, 1.0, 20), matSteinHell(), 0, 2.1, 0); teil(g, new THREE.TorusGeometry(2.0, 0.14, 6, 24).rotateX(Math.PI / 2), matGold(), 0, 2.65, 0, false);
  const L = 5.0 + n * 0.7, rohr = new THREE.Group(); rohr.position.set(0, 3.9, -0.6); rohr.rotation.x = -0.28; g.add(rohr);
  teil(rohr, new THREE.CylinderGeometry(1.7 + n * 0.15, 0.75, L, 18, 1, true).rotateX(Math.PI / 2), matGold(), 0, 0, L / 2 - 0.5);
  teil(rohr, new THREE.CylinderGeometry(1.5 + n * 0.15, 1.5 + n * 0.15, 0.08, 18).rotateX(Math.PI / 2), matBlitz(), 0, 0, L - 0.55, false);
  for (let i = 0; i < 2 + n; i++) teil(rohr, new THREE.TorusGeometry(0.85 + i * (0.75 + n * 0.05) / (1 + n), 0.1, 6, 20), matGold(), 0, 0, 0.8 + i * (L - 1.8) / (1 + n), false);
  teil(rohr, new THREE.SphereGeometry(1.0, 14, 10), matGold(), 0, 0, -0.9);
  for (const sx of [-1, 1]) { stab(g, [sx * 1.0, 2.3, -1.6], [sx * 2.4, 3.2, -2.6], 0.18, 0.18, matGold(), 8); klecks(g, sx * 2.6, 3.3, -2.8, 0.8, 0.8, 0.8, matGold()); teil(g, new THREE.SphereGeometry(0.45, 10, 8), matBlitz(), sx * 2.6, 3.3, -3.4, false); }
  for (const [x, z] of [[-2.5, 2.4], [2.5, 2.4], [-2.5, -2.4], [2.5, -2.4]]) { teil(g, quader(0.5, 1.9, 0.5), matSteinHell(), x, 1.2, z); teil(g, new THREE.SphereGeometry(0.28, 8, 6), matGold(), x, 2.3, z, false); }
  void volk; return verschmelzen(g);
}
/** Sturmauge (Sturmweber): Marmorring aus sechs Säulen mit Goldkappen um einen Sockel mit Blitzkristall, darüber eine Gewitterwolke mit leuchtender Unterseite; Stufe 1–3: größere Wolke, mehr Säulen. */
export function glatteSturmauge(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe));
  teil(g, new THREE.CylinderGeometry(3.6, 3.9, 0.6, 24), matSteinHell(), 0, 0.3, 0); teil(g, new THREE.CylinderGeometry(3.0, 3.3, 0.3, 24), matSteinMoos(), 0, 0.75, 0);
  const k = 5 + n; for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2, x = Math.cos(a) * 3.0, z = Math.sin(a) * 3.0; teil(g, zyl(0.38, 5.2), matSteinHell(), x, 3.5, z); teil(g, new THREE.CylinderGeometry(0.52, 0.52, 0.25, 10), matGold(), x, 6.2, z); teil(g, new THREE.SphereGeometry(0.2, 8, 6), matBlitz(), x, 6.5, z, false); }
  teil(g, new THREE.TorusGeometry(3.0, 0.14, 6, 40).rotateX(Math.PI / 2), matGold(), 0, 5.8, 0, false);
  teil(g, new THREE.CylinderGeometry(0.6, 0.9, 1.4, 8), matSteinHell(), 0, 1.5, 0); const c = teil(g, new THREE.OctahedronGeometry(1, 0), matBlitz(), 0, 3.6, 0, false); c.scale.set(0.6, 1.4, 0.6);
  const cy = 10.5 + n * 0.5; for (let i = 0; i < 7 + n * 2; i++) { const a = i * 2.3, r = 0.8 + (i % 3) * 1.1; klecks(g, Math.cos(a) * r, cy + (i % 3) * 0.4, Math.sin(a) * r, 1.8 + n * 0.3, 1.0 + (i % 2) * 0.3, 1.8 + n * 0.3, matFarbe(i % 2 ? '#7c8592' : '#6a7380')); }
  teil(g, new THREE.CylinderGeometry(1.7 + n * 0.3, 0.5, 0.5, 14), matBlitz(), 0, cy - 0.85, 0, false);
  for (const s of [-1, 1]) stab(g, [s * 0.5, 4.4, 0], [s * 0.3, cy - 1.0, 0.2 * s], 0.06, 0.06, matBlitz(), 6, false);
  void volk; return verschmelzen(g);
}
/** Donnerglocke (Sturmweber): offener Marmorturm mit vier Pfeilern und Kegeldach, darin eine mächtige Messingglocke mit Klöppel, Blitzableiter auf der Spitze; Stufe 1–3: höher, Zwischenringe, Kristalle. */
export function glatteDonnerglocke(stufe: number, volk = ''): THREE.Group {
  const g = new THREE.Group(), n = Math.max(1, Math.min(3, stufe)), H = 8.5 + n * 1.2;
  teil(g, quader(6.2, 0.4, 6.0), matSteinMoos(), 0, 0.2, 0); teil(g, quader(5.0, 1.2, 5.0), matSteinHell(), 0, 1.0, 0);
  for (const [x, z] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]]) { teil(g, quader(0.55, H - 1.6, 0.55), matSteinHell(), x, 1.6 + (H - 1.6) / 2, z); teil(g, quader(0.8, 0.25, 0.8), matGold(), x, 1.7, z); }
  for (let i = 0; i < n; i++) teil(g, quader(4.4, 0.3, 4.4), matSteinHell(), 0, 3.0 + i * 2.6, 0);
  teil(g, quader(4.9, 0.4, 4.9), matGold(), 0, H, 0); teil(g, pyramide(5.6, 3.6), matDach('#8a8f99'), 0, H + 2.2, 0);
  teil(g, new THREE.CylinderGeometry(0.07, 0.07, 2.2, 6), matGold(), 0, H + 4.6, 0, false); teil(g, new THREE.SphereGeometry(0.25, 8, 6), matBlitz(), 0, H + 5.8, 0, false);
  const profil = [[0.15, 0], [1.5, 0.05], [1.35, 0.6], [1.0, 1.6], [0.75, 2.3], [0.5, 2.7], [0.15, 2.9]].map(([r, y]) => new THREE.Vector2(r, y)), b = teil(g, new THREE.LatheGeometry(profil, 20), matGold(), 0, H - 3.6, 0); void b;
  stab(g, [0, H - 0.6, 0], [0, H - 0.7, 0], 0.1, 0.1, matEisen(), 6); teil(g, new THREE.CylinderGeometry(0.06, 0.06, 1.3, 6), matEisen(), 0, H - 1.2, 0); teil(g, new THREE.SphereGeometry(0.34, 10, 8), matEisen(), 0, H - 3.8, 0);
  if (n >= 3) { kristall(g, 2.8, 1.3, 2.6, 0.3, -0.8, 0.6); kristall(g, -2.8, 1.3, 2.4, 0.3, 0.8, 0.55); }
  void volk; return verschmelzen(g);
}

// ---------- Wunder (6 × 6) ----------
const wunderSockel = (g: THREE.Group): void => { teil(g, quader(6.8, 0.4, 6.8), matSteinMoos(), 0, 0.2, 0); teil(g, quader(6.0, 0.4, 6.0), matStein(), 0, 0.6, 0); };
const matRot = () => matFarbe('#9c2f2f');
export function glatterWunderLeuchtturm(): THREE.Group {
  const g = new THREE.Group(); wunderSockel(g);
  for (let i = 0; i < 6; i++) teil(g, new THREE.CylinderGeometry(2.4 - i * 0.12, 2.5 - i * 0.12, 3.0, 22), i % 2 ? matPutz() : matRot(), 0, 1.3 + 1.5 + i * 3.0, 0);
  teil(g, rahmen(1.1, 1.8, 0.2, 0.45), matStein(), 0, 0.8, 2.45); teil(g, quader(1.0, 1.7, 0.1), matHolzD(), 0, 1.7, 2.55);
  for (let i = 0; i < 3; i++) fenster(g, Math.sin(i * 2.1) * 2.0, 6 + i * 4.5, Math.cos(i * 2.1) * 2.0, i * 2.1, 0.4, 1.0, false);
  const y = 1.3 + 18.5; teil(g, new THREE.CylinderGeometry(3.2, 2.2, 0.5, 22), matGold(), 0, y, 0);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; teil(g, quader(0.12, 1.8, 0.12), matGold(), Math.cos(a) * 2.9, y + 1.1, Math.sin(a) * 2.9); }
  teil(g, new THREE.TorusGeometry(2.9, 0.1, 6, 28).rotateX(Math.PI / 2), matGold(), 0, y + 1.95, 0, false);
  teil(g, new THREE.CylinderGeometry(2.4, 2.4, 1.7, 20, 1, true), matFenster(), 0, y + 1.2, 0, false); teil(g, new THREE.SphereGeometry(1.1, 14, 10), matSonne(), 0, y + 1.2, 0, false);
  teil(g, new THREE.ConeGeometry(3.1, 2.4, 20), matGold(), 0, y + 3.4, 0); teil(g, new THREE.SphereGeometry(0.3, 8, 6), matGold(), 0, y + 4.8, 0, false);
  return verschmelzen(g);
}
export function glatterWunderKornkammer(): THREE.Group {
  const g = new THREE.Group(); wunderSockel(g);
  for (const [x, z] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) silo(g, x, z, 6.5, 1.15, '#c9a04a');
  bruchstein(g, 0, 0, 3.0, 3.0, 0.8, 3.2, 17); teil(g, pyramide(4.6, 2.6), matDach('#8d3b2a'), 0, 5.4, 0);
  teil(g, rahmen(1.0, 1.6, 0.2, 0.4), matStein(), 0, 0.8, 1.5); teil(g, quader(0.9, 1.5, 0.1), matHolzD(), 0, 1.5, 1.6);
  for (let i = 0; i < 4; i++) teil(g, quader(0.8, 0.6, 0.8), matHolz(), -0.6 + i * 0.4, 1.1, 3.4 + (i % 2) * 0.3).rotation.y = i;
  return verschmelzen(g);
}
export function glatterWunderSternwarte(): THREE.Group {
  const g = new THREE.Group(); wunderSockel(g);
  teil(g, zyl(2.6, 9.0), matStein(), 0, 5.3, 0); for (const f of [0.3, 0.65]) teil(g, new THREE.CylinderGeometry(2.75, 2.75, 0.25, 22), matGold(), 0, 0.8 + 9 * f, 0);
  for (let i = 0; i < 4; i++) fenster(g, Math.sin(i * 1.6 + 0.4) * 2.5, 4 + (i % 2) * 2.4, Math.cos(i * 1.6 + 0.4) * 2.5, i * 1.6 + 0.4, 0.45, 1.1, false);
  teil(g, rahmen(1.1, 1.8, 0.2, 0.45), matStein(), 0, 0.8, 2.6);
  const dom = teil(g, new THREE.SphereGeometry(2.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), matGold(), 0, 9.9, 0); void dom;
  teil(g, quader(0.9, 3.0, 0.3), matSchatten(), 0, 11.6, 2.1, false).rotation.x = -0.3;
  const rohr = teil(g, new THREE.CylinderGeometry(0.35, 0.5, 4.4, 12), matKupfer(), 0, 12.0, 3.0); rohr.rotation.x = 0.95;
  teil(g, new THREE.CylinderGeometry(0.3, 0.3, 0.05, 10), matBlitz(), 0, 13.9, 4.5, false).rotation.x = 0.95;
  return verschmelzen(g);
}
export function glatterWunderKolossus(): THREE.Group {
  const g = new THREE.Group(); wunderSockel(g);
  teil(g, quader(5.0, 1.0, 4.0), matSteinHell(), 0, 1.3, 0);
  for (const s of [-1, 1]) { stab(g, [s * 1.0, 1.8, 0], [s * 1.2, 7.0, 0], 0.7, 0.55, matGold(), 10); teil(g, quader(1.5, 0.7, 2.2), matKupfer(), s * 1.1, 2.2, 0.4); teil(g, new THREE.SphereGeometry(0.6, 10, 8), matKupfer(), s * 1.2, 4.6, 0.3); }
  teil(g, quader(3.6, 1.4, 2.2), matGold(), 0, 7.6, 0); teil(g, quader(4.4, 4.6, 2.8), matGold(), 0, 10.6, 0);
  zahnrad(g, 0, 10.7, 1.5, 1.4, matKupfer()); for (const yy of [8.8, 12.4]) teil(g, quader(4.6, 0.2, 3.0), matKupfer(), 0, yy, 0);
  for (const s of [-1, 1]) { klecks(g, s * 2.7, 12.6, 0, 0.9, 0.9, 0.9, matGold()); stab(g, [s * 2.9, 12.4, 0], [s * 3.6, 9.2, 0.6], 0.55, 0.45, matGold(), 8); stab(g, [s * 3.6, 9.2, 0.6], [s * 3.9, 6.4, 1.2], 0.45, 0.38, matKupfer(), 8); klecks(g, s * 3.9, 6.0, 1.3, 0.5, 0.5, 0.5, matGold()); }
  teil(g, quader(1.0, 0.6, 1.0), matGold(), 0, 13.2, 0); klecks(g, 0, 14.4, 0, 1.2, 1.35, 1.1, matGold());
  for (const s of [-1, 1]) teil(g, new THREE.BoxGeometry(0.4, 0.2, 0.1), matSonne(), s * 0.45, 14.6, 1.05, false);
  teil(g, quader(1.4, 0.18, 0.3), matKupfer(), 0, 14.9, 1.0, false);
  return verschmelzen(g);
}
export function glatterWunderOrgel(): THREE.Group {
  const g = new THREE.Group(); wunderSockel(g);
  teil(g, quader(5.6, 2.2, 2.6), matSteinHell(), 0, 1.9, 1.2); teil(g, quader(3.6, 0.15, 1.0), matKristallGlut(), 0, 3.05, 1.6, false);
  for (let i = 0; i < 9; i++) { const x = -3.2 + i * 0.8, h = 5 + Math.sin(i / 8 * Math.PI) * 10; teil(g, new THREE.CylinderGeometry(0.28, 0.32, h, 10, 1, true), matGold(), x, 0.8 + h / 2, -0.8); teil(g, new THREE.SphereGeometry(0.22, 8, 6), matAether(), x, 0.8 + h + 0.1, -0.8, false); }
  for (const x of [-3.5, 3.5]) { teil(g, quader(0.5, 7, 1.6), matSteinHell(), x, 4.3, -0.4); teil(g, new THREE.SphereGeometry(0.34, 8, 6), matGold(), x, 8.0, -0.4, false); }
  teil(g, quader(7.0, 0.4, 2.0), matGold(), 0, 8.2, -0.5);
  return verschmelzen(g);
}
export function glatterWunderRunenschmiede(): THREE.Group {
  const g = new THREE.Group(); wunderSockel(g);
  bruchstein(g, 0, 0, 5.2, 4.2, 0.8, 4.6, 29); teil(g, pyramide(6.6, 3.8), matDach('#3f5675'), 0, 5.4 + 1.9, 0).scale.set(1, 1, 0.85);
  teil(g, rahmen(1.8, 2.0, 0.25, 0.45), matStein(), 0, 0.8, 2.1); teil(g, new THREE.ShapeGeometry(bogen(1.8, 2.0), 10), matOfenglut(), 0, 0.8, 2.3, false); teil(g, quader(1.6, 0.4, 0.8), matEisen(), 0, 0.95, 2.9);
  for (const [x, y] of [[-2.0, 2.2], [-1.6, 3.2], [2.0, 2.6], [1.6, 3.6], [2.3, 4.0]] as number[][]) teil(g, new THREE.BoxGeometry(0.16, 0.4, 0.05), matRune(), x, y, 2.15, false);
  teil(g, quader(1.1, 8.5, 1.1), matStein(), 2.0, 5.0, -1.4); teil(g, quader(1.4, 0.25, 1.4), matStein(), 2.0, 9.3, -1.4); teil(g, quader(0.8, 0.05, 0.8), matSchatten(), 2.0, 9.45, -1.4, false);
  teil(g, quader(0.9, 0.5, 0.5), matEisen(), -2.6, 1.0, 2.9);
  return verschmelzen(g);
}
export function glatterWunderSternenschild(): THREE.Group {
  const g = new THREE.Group(); wunderSockel(g);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, x = Math.cos(a) * 3.2, z = Math.sin(a) * 3.2; teil(g, zyl(0.38, 8.0), matSteinHell(), x, 4.8, z); teil(g, new THREE.CylinderGeometry(0.52, 0.52, 0.25, 10), matGold(), x, 8.9, z); teil(g, new THREE.OctahedronGeometry(0.35, 0), matAether(), x, 9.5, z, false); }
  teil(g, new THREE.CylinderGeometry(0.9, 1.2, 1.2, 10), matSteinHell(), 0, 1.4, 0); teil(g, new THREE.SphereGeometry(1.7, 18, 14), matAether(), 0, 4.6, 0, false);
  for (const r of [2.0, 2.4]) teil(g, new THREE.TorusGeometry(r, 0.08, 6, 28), matGold(), 0, 4.6, 0, false).rotation.set(r * 0.5, r, 0);
  teil(g, new THREE.SphereGeometry(4.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), matSchild(), 0, 1.0, 0, false);
  return verschmelzen(g);
}
export function glatterWunderAetherquelle(): THREE.Group {
  const g = new THREE.Group(); wunderSockel(g);
  teil(g, new THREE.CylinderGeometry(3.0, 3.4, 1.4, 20), matStein(), 0, 1.5, 0); teil(g, new THREE.CylinderGeometry(2.5, 2.5, 0.1, 20), matAether(), 0, 2.2, 0, false);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; teil(g, quader(0.5, 0.5, 0.9), matSteinMoos(), Math.cos(a) * 3.1, 2.1, Math.sin(a) * 3.1).rotation.y = -a; }
  for (let i = 0; i < 12; i++) { const y = 2.4 + i * 1.5; klecks(g, Math.sin(i * 0.6) * 0.7, y, Math.cos(i * 0.6) * 0.7, 0.75 - i * 0.025, 0.95, 0.75 - i * 0.025, matAether()).castShadow = false; }
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; kristall(g, Math.cos(a) * 3.4, 2.1, Math.sin(a) * 3.4, Math.sin(a) * 0.3, -Math.cos(a) * 0.3, 0.7); }
  return verschmelzen(g);
}
export const WUNDER_BAU: Record<string, () => THREE.Group> = { w_leuchtturm: glatterWunderLeuchtturm, w_kornkammer: glatterWunderKornkammer, w_sternwarte: glatterWunderSternwarte, w_kolossus: glatterWunderKolossus, w_orgel: glatterWunderOrgel, w_runenschmiede: glatterWunderRunenschmiede, w_sternenschild: glatterWunderSternenschild, w_aetherquelle: glatterWunderAetherquelle };

// ---------- Fallen (1 × 1) ----------
/** Dornenfeld: dichtes Gestrüpp aus dunklen, gekrümmten Dornen mit wenigen Blättern */
export function glatteDornen(v = 0): THREE.Group {
  const g = new THREE.Group();
  teil(g, new THREE.CylinderGeometry(0.58, 0.62, 0.1, 14), matFarbe('#4a3a22'), 0, 0.05, 0, false);
  for (let i = 0; i < 18; i++) { const a = hz(i, v) * 6.28, r = 0.05 + hz(i, v + 3) * 0.42, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.55 + hz(i, v + 7) * 0.45, d = teil(g, new THREE.ConeGeometry(0.045, h, 5), matHolzD(), x, h / 2 + 0.05, z); d.rotation.set((hz(i, 1) - 0.5) * 0.7, 0, (hz(i, 2) - 0.5) * 0.7); }
  for (let i = 0; i < 5; i++) klecks(g, Math.cos(i * 2.4) * 0.3, 0.3 + (i % 2) * 0.15, Math.sin(i * 2.4) * 0.3, 0.12, 0.05, 0.1, matFarbe('#4f6a2c'));
  return verschmelzen(g);
}
/** Ölgraben: Steinrand um eine spiegelnd schwarze Ölfläche */
export function glatterOelgraben(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; teil(g, quader(0.3, 0.14, 0.22), matSteinMoos(), Math.cos(a) * 0.47, 0.07, Math.sin(a) * 0.47).rotation.y = -a; }
  teil(g, new THREE.CylinderGeometry(0.4, 0.4, 0.05, 18), matOel(), 0, 0.09, 0, false);
  klecks(g, 0.12, 0.12, -0.08, 0.1, 0.03, 0.08, matOel());
  return verschmelzen(g);
}
/** Sprengfalle: Steinplatte mit Eisenring, glimmender Zündpunkt und Runenkerben */
export function glatteSprengfalle(): THREE.Group {
  const g = new THREE.Group();
  teil(g, new THREE.CylinderGeometry(0.46, 0.5, 0.14, 12), matStein(), 0, 0.07, 0); teil(g, new THREE.TorusGeometry(0.34, 0.035, 6, 18).rotateX(Math.PI / 2), matEisen(), 0, 0.16, 0, false);
  teil(g, new THREE.SphereGeometry(0.09, 8, 6), matOfenglut(), 0, 0.2, 0, false);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; teil(g, new THREE.BoxGeometry(0.1, 0.02, 0.03), matRune(), Math.cos(a) * 0.2, 0.15, Math.sin(a) * 0.2, false).rotation.y = -a; }
  return verschmelzen(g);
}

// ---------- Siegelstein und Ruinen ----------
/** Siegelstein (4 × 4): Marmorobelisk mit purpurn leuchtenden Runen auf Stufensockel, Goldpfosten an den Ecken, großer Kristall; aktiv = leuchtend, sonst dunkel (versiegelter Riss) */
export function glatterSiegelstein(aktiv = true): THREE.Group {
  const g = new THREE.Group();
  teil(g, quader(4.4, 0.4, 4.4), matSteinMoos(), 0, 0.2, 0); teil(g, quader(3.6, 0.4, 3.6), matStein(), 0, 0.6, 0);
  const ob = teil(g, new THREE.CylinderGeometry(0.7, 1.15, 8.4, 4, 4).rotateY(Math.PI / 4), matSteinHell(), 0, 4.8, 0); void ob;
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) for (let i = 0; i < 4; i++) { const f = 0.25 + i * 0.2, rr = 1.0 - f * 0.28; teil(g, new THREE.BoxGeometry(0.1, 0.42, 0.04), aktiv ? matPurpur() : matSchatten(), Math.sin(a) * rr * 0.72, 1.4 + i * 1.6, Math.cos(a) * rr * 0.72, false).rotation.y = a; }
  for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) { teil(g, quader(0.3, 2.2, 0.3), matGold(), x, 1.8, z); teil(g, new THREE.SphereGeometry(0.2, 8, 6), aktiv ? matPurpur() : matGold(), x, 3.1, z, false); }
  const k = teil(g, new THREE.OctahedronGeometry(1, 0), aktiv ? matPurpur() : matFarbe('#5a5560'), 0, 10.3, 0, false); k.scale.set(0.8, 1.6, 0.8);
  return verschmelzen(g);
}
/** Ruine/Trümmerhaufen auf w × d Blöcken: Schutt, abgebrochene Mauerreste, verkohlte Balken und ein Glutnest */
export function glatteRuine(w: number, d: number, seed = 1): THREE.Group {
  const g = new THREE.Group(), n = Math.max(6, Math.round(w * d * 0.8));
  for (let i = 0; i < n; i++) { const x = (hz(i, seed) - 0.5) * w * 0.95, z = (hz(i, seed + 5) - 0.5) * d * 0.95, s = 0.35 + hz(i, seed + 9) * 0.55, b = teil(g, new THREE.DodecahedronGeometry(s, 0), i % 3 ? matStein() : matSteinMoos(), x, s * 0.45, z); b.rotation.set(i, i * 2, 0); b.scale.set(1, 0.7, 1); }
  for (let i = 0; i < 3; i++) { const x = (hz(i, seed + 2) - 0.5) * w * 0.6, z = (hz(i, seed + 3) - 0.5) * d * 0.6, h = 1.2 + hz(i, seed + 4) * 1.6; const m = teil(g, quader(1.4, h, 0.7), matStein(), x, h / 2, z); m.rotation.set(0, hz(i, seed + 6) * 3, (hz(i, seed + 8) - 0.5) * 0.3); teil(g, quader(1.0, 0.3, 0.6), matStein(), x + 0.2, h + 0.1, z).rotation.y = m.rotation.y + 0.3; }
  for (let i = 0; i < 4; i++) { const a = [(hz(i, seed + 11) - 0.5) * w * 0.7, 0.5, (hz(i, seed + 12) - 0.5) * d * 0.7], b = [a[0] + (hz(i, seed + 13) - 0.5) * 3, 0.7 + hz(i, seed + 14) * 0.9, a[2] + (hz(i, seed + 15) - 0.5) * 3]; stab(g, a, b, 0.16, 0.12, matHolzD(), 6); }
  teil(g, new THREE.SphereGeometry(0.28, 8, 6), matOfenglut(), 0, 0.3, 0, false);
  return verschmelzen(g);
}

// ---------- Baustelle: Modell wird bis zur Bauhöhe abgeschnitten, dazu Holzgerüst und Bohlenboden ----------
type Ecke = { p: number[]; n: number[] | null; u: number[] | null };
function schneide(geo: THREE.BufferGeometry, ymax: number): THREE.BufferGeometry | null {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.getAttribute('position'), N = g.getAttribute('normal'), U = g.getAttribute('uv');
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const ecke = (i: number): Ecke => ({ p: [P.getX(i), P.getY(i), P.getZ(i)], n: N ? [N.getX(i), N.getY(i), N.getZ(i)] : null, u: U ? [U.getX(i), U.getY(i)] : null });
  const mix = (a: Ecke, b: Ecke): Ecke => { const t = (ymax - a.p[1]) / (b.p[1] - a.p[1]), l = (x: number[], y: number[]) => x.map((v, k) => v + (y[k] - v) * t); return { p: l(a.p, b.p), n: a.n && b.n ? l(a.n, b.n) : a.n, u: a.u && b.u ? l(a.u, b.u) : a.u }; };
  const gib = (e: Ecke) => { pos.push(...e.p); nor.push(...(e.n ?? [0, 1, 0])); uv.push(...(e.u ?? [0, 0])); };
  for (let t = 0; t < P.count; t += 3) {
    const v = [ecke(t), ecke(t + 1), ecke(t + 2)], poly: Ecke[] = [];
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3], ia = a.p[1] <= ymax, ib = b.p[1] <= ymax; if (ia) poly.push(a); if (ia !== ib) poly.push(mix(a, b)); }
    for (let k = 1; k + 1 < poly.length; k++) { gib(poly[0]); gib(poly[k]); gib(poly[k + 1]); }
  }
  if (!pos.length) return null;
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return o;
}
/** schicht 1–5 von 6: Das fertige Modell wächst Schicht für Schicht, ringsum steht ein Holzgerüst (Pfosten, Querlatten, Streben, Bohlenboden oben) */
export function baustelle(modell: THREE.Group, w: number, d: number, schicht: number): THREE.Group {
  const g = new THREE.Group(); modell.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(modell), H = Math.max(1, box.max.y), grenze = Math.max(0.4, H * schicht / 6);
  modell.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const geo = schneide(m.geometry, grenze); if (!geo) return; const k = new THREE.Mesh(geo, m.material); k.castShadow = m.castShadow; k.receiveShadow = true; g.add(k); });
  const hx = w / 2 + 0.5, hz2 = d / 2 + 0.5, top = grenze + 2.6, rails = Math.max(2, Math.ceil(top / 2.2));
  const pfosten: [number, number][] = []; for (const x of [-hx, hx]) for (let k = 0; k <= Math.max(1, Math.round(hz2 * 2 / 2.4)); k++) pfosten.push([x, -hz2 + k * hz2 * 2 / Math.max(1, Math.round(hz2 * 2 / 2.4))]);
  for (const z of [-hz2, hz2]) for (let k = 1; k < Math.max(1, Math.round(hx * 2 / 2.4)); k++) pfosten.push([-hx + k * hx * 2 / Math.max(1, Math.round(hx * 2 / 2.4)), z]);
  for (const [x, z] of pfosten) stab(g, [x, 0, z], [x, top, z], 0.1, 0.09, matHolz(), 6);
  for (let r = 1; r <= rails; r++) { const y = Math.min(top, r * 2.2); teil(g, quader(hx * 2, 0.09, 0.09), matHolzD(), 0, y, -hz2, false); teil(g, quader(hx * 2, 0.09, 0.09), matHolzD(), 0, y, hz2, false); teil(g, quader(0.09, 0.09, hz2 * 2), matHolzD(), -hx, y, 0, false); teil(g, quader(0.09, 0.09, hz2 * 2), matHolzD(), hx, y, 0, false); }
  stab(g, [-hx, 0, hz2], [hx, top * 0.8, hz2], 0.06, 0.06, matHolz(), 5, false); stab(g, [hx, 0, hz2], [-hx, top * 0.8, hz2], 0.06, 0.06, matHolz(), 5, false);
  teil(g, quader(w + 0.6, 0.12, d + 0.6), matHolzD(), 0, grenze + 0.06, 0);
  for (let i = 0; i < 3; i++) teil(g, quader(0.5, 0.4, 0.5), matHolz(), -hx + 0.8 + i * 0.5, 0.2, hz2 + 0.7).rotation.y = i * 0.7;
  return verschmelzen(g);
}
