import * as THREE from 'three';

/**
 * Prozedurale Texturen im „Foto-Look“, einmal auf der Seite gemalt (Leinwand) und nahtlos wiederholbar.
 * Alle sind Grauwerte mit viel feiner Struktur; die Farbe kommt aus den Vertexfarben, so bleiben Flecken, Jahreszeiten
 * und Völkerfarben erhalten und es braucht keine eigenen Shader (läuft bei WebGL und WebGPU gleich).
 */
const rz = (x: number, y: number, z: number, s: number): number => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.3) * 43758.5453; return v - Math.floor(v); };

function leinwand(n: number, h = n): [HTMLCanvasElement, CanvasRenderingContext2D] { const cv = document.createElement('canvas'); cv.width = n; cv.height = h; return [cv, cv.getContext('2d')!]; }
function textur(cv: HTMLCanvasElement, wiederholen: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  if (wiederholen) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** Etwas an der Stelle malen und, wenn es über den Rand ragt, auf der Gegenseite wiederholen (nahtlos) */
function nahtlos(n: number, x: number, y: number, r: number, malen: (dx: number, dy: number) => void): void {
  for (const ox of [-n, 0, n]) { if (x + ox < -r || x + ox > n + r) continue; for (const oy of [-n, 0, n]) { if (y + oy < -r || y + oy > n + r) continue; malen(ox, oy); } }
}

let BODEN: THREE.CanvasTexture | null = null;
/** Boden: Flecken in mehreren Größen, Halmstriche, Kiesel, feine Körnung (nahtlos, 512²) */
export function bodenTex(): THREE.CanvasTexture {
  if (BODEN) return BODEN;
  const n = 512, [cv, c] = leinwand(n);
  c.fillStyle = '#b4b4b0'; c.fillRect(0, 0, n, n);
  for (let i = 0; i < 1400; i++) { // weiche Flecken (groß und klein)
    const x = rz(i, 1, 0, 81) * n, y = rz(i, 2, 0, 81) * n, r = 5 + Math.pow(rz(i, 3, 0, 81), 2) * 46, hell = rz(i, 4, 0, 81) > 0.5, a = 0.08 + rz(i, 5, 0, 81) * 0.16;
    nahtlos(n, x, y, r, (dx, dy) => { const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); const k = hell ? '255,255,250' : '40,40,32'; g.addColorStop(0, `rgba(${k},${a})`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); });
  }
  c.lineCap = 'round';
  for (let i = 0; i < 9000; i++) { // Halme und Wurzelfasern von oben gesehen: kurze, leicht gebogene Striche
    const x = rz(i, 1, 1, 81) * n, y = rz(i, 2, 1, 81) * n, a = rz(i, 3, 1, 81) * 6.283, l = 4 + rz(i, 4, 1, 81) * 12, hell = rz(i, 5, 1, 81) > 0.45, v = hell ? 200 + rz(i, 6, 1, 81) * 55 : 40 + rz(i, 6, 1, 81) * 70;
    nahtlos(n, x, y, l, (dx, dy) => { c.strokeStyle = `rgba(${v},${v},${v * 0.92},${0.18 + rz(i, 7, 1, 81) * 0.3})`; c.lineWidth = 0.7 + rz(i, 8, 1, 81) * 0.9; c.beginPath(); c.moveTo(x + dx, y + dy); c.quadraticCurveTo(x + dx + Math.cos(a + 0.5) * l * 0.5, y + dy + Math.sin(a + 0.5) * l * 0.5, x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); c.stroke(); });
  }
  for (let i = 0; i < 260; i++) { // Kiesel und Steinchen mit Licht und Schatten
    const x = rz(i, 1, 2, 81) * n, y = rz(i, 2, 2, 81) * n, r = 1.4 + rz(i, 3, 2, 81) * 4.2, a = rz(i, 4, 2, 81) * 3.14;
    nahtlos(n, x, y, r + 2, (dx, dy) => { c.fillStyle = 'rgba(20,20,16,0.35)'; c.beginPath(); c.ellipse(x + dx + 1, y + dy + 1.2, r * 1.1, r * 0.8, a, 0, 6.3); c.fill(); c.fillStyle = `rgba(${150 + rz(i, 5, 2, 81) * 90},${150 + rz(i, 5, 2, 81) * 85},${140 + rz(i, 5, 2, 81) * 80},0.85)`; c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.75, a, 0, 6.3); c.fill(); c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(x + dx - r * 0.25, y + dy - r * 0.25, r * 0.45, r * 0.3, a, 0, 6.3); c.fill(); });
  }
  const img = c.getImageData(0, 0, n, n), d = img.data; // feine Körnung
  for (let i = 0; i < d.length; i += 4) { const k = (rz(i, 9, 3, 81) - 0.5) * 26; d[i] += k; d[i + 1] += k; d[i + 2] += k; }
  c.putImageData(img, 0, 0);
  return (BODEN = textur(cv, true));
}

let FELS: THREE.CanvasTexture | null = null;
/** Fels: Körnung, Risse, Schichtlinien und Flechtenflecken (nahtlos, 256²) */
export function felsTex(): THREE.CanvasTexture {
  if (FELS) return FELS;
  const n = 256, [cv, c] = leinwand(n);
  c.fillStyle = '#b8b6b0'; c.fillRect(0, 0, n, n);
  for (let i = 0; i < 500; i++) { const x = rz(i, 1, 0, 82) * n, y = rz(i, 2, 0, 82) * n, r = 4 + rz(i, 3, 0, 82) * 24, hell = rz(i, 4, 0, 82) > 0.5, a = 0.05 + rz(i, 5, 0, 82) * 0.1;
    nahtlos(n, x, y, r, (dx, dy) => { const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); const k = hell ? '255,255,250' : '30,28,26'; g.addColorStop(0, `rgba(${k},${a})`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); }); }
  c.lineCap = 'round';
  for (let i = 0; i < 26; i++) { // Risse: verzweigte dunkle Linien
    let x = rz(i, 1, 1, 82) * n, y = rz(i, 2, 1, 82) * n, a = rz(i, 3, 1, 82) * 6.283; const pts: [number, number][] = [[x, y]];
    for (let k = 0; k < 14; k++) { a += (rz(i, k, 4, 82) - 0.5) * 1.1; x += Math.cos(a) * 7; y += Math.sin(a) * 7; pts.push([x, y]); }
    nahtlos(n, pts[0][0], pts[0][1], 110, (dx, dy) => { c.strokeStyle = 'rgba(25,22,20,0.5)'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(pts[0][0] + dx, pts[0][1] + dy); for (const [px, py] of pts) c.lineTo(px + dx, py + dy); c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(pts[0][0] + dx + 1, pts[0][1] + dy + 1); for (const [px, py] of pts) c.lineTo(px + dx + 1, py + dy + 1); c.stroke(); });
  }
  for (let i = 0; i < 40; i++) { const y = rz(i, 1, 5, 82) * n; c.fillStyle = `rgba(${rz(i, 2, 5, 82) > 0.5 ? '255,255,255' : '0,0,0'},${0.04 + rz(i, 3, 5, 82) * 0.07})`; c.fillRect(0, y, n, 1 + rz(i, 4, 5, 82) * 3); } // Schichtung
  for (let i = 0; i < 90; i++) { const x = rz(i, 1, 6, 82) * n, y = rz(i, 2, 6, 82) * n, r = 2 + rz(i, 3, 6, 82) * 7; nahtlos(n, x, y, r, (dx, dy) => { c.fillStyle = `rgba(200,205,150,${0.12 + rz(i, 4, 6, 82) * 0.2})`; c.beginPath(); c.arc(x + dx, y + dy, r, 0, 6.3); c.fill(); }); } // Flechten
  const img = c.getImageData(0, 0, n, n), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const k = (rz(i, 9, 3, 82) - 0.5) * 34; d[i] += k; d[i + 1] += k; d[i + 2] += k; }
  c.putImageData(img, 0, 0);
  return (FELS = textur(cv, true));
}

let GRAS: THREE.CanvasTexture | null = null;
/** Grasbüschel: viele gebogene, spitz zulaufende Halme mit Verlauf, Alpha-Schnitt; rechts ein deckender Streifen (für Blütenköpfe, Stiele) */
export function grasTex(): THREE.CanvasTexture {
  if (GRAS) return GRAS;
  const w = 128, h = 256, [cv, c] = leinwand(w, h);
  for (let i = 0; i < 46; i++) {
    const x0 = 56 + (rz(i, 1, 0, 83) - 0.5) * 70, len = 90 + rz(i, 2, 0, 83) * 150, bieg = (rz(i, 3, 0, 83) - 0.5) * 80, breit = 2.6 + rz(i, 4, 0, 83) * 3.4, v = 120 + rz(i, 5, 0, 83) * 135;
    const x1 = x0 + bieg, y1 = h - 4 - len, xm = x0 + bieg * 0.35, ym = h - 4 - len * 0.55;
    const g = c.createLinearGradient(0, h, 0, y1); g.addColorStop(0, `rgb(${v * 0.4 | 0},${v * 0.45 | 0},${v * 0.36 | 0})`); g.addColorStop(0.5, `rgb(${v * 0.85 | 0},${v * 0.9 | 0},${v * 0.7 | 0})`); g.addColorStop(1, `rgb(${Math.min(255, v * 1.12) | 0},${Math.min(255, v * 1.1) | 0},${v * 0.9 | 0})`);
    c.fillStyle = g; c.beginPath(); c.moveTo(x0 - breit, h); c.quadraticCurveTo(xm - breit * 0.7, ym, x1, y1); c.quadraticCurveTo(xm + breit * 0.7, ym, x0 + breit, h); c.fill();
  }
  c.fillStyle = '#ffffff'; c.fillRect(w - 10, 0, 10, h);
  return (GRAS = textur(cv, false));
}

let DETAIL: THREE.DataTexture | null = null;
/**
 * Bodendetail in vier Grauwert-Kanälen (RGBA, 1024², nahtlos): R = Wiese (dichte Halme, Büschel, Klee, dunkle Lücken), G = Weg/Erde (festgetretener
 * Boden, Kiesel, Risse, Fasern), B = Stein/Kies, A = Flecken in mehreren Größen (Farbwechsel, gegen Wiederholung). Der Bodenshader legt die Kanäle
 * über ein Sechseck-Raster mit zufälliger Drehung und Verschiebung je Zelle (kein sichtbares Kacheln) und färbt nach der Bodenfarbe.
 */
export function bodenDetailTex(): THREE.DataTexture {
  if (DETAIL) return DETAIL;
  const n = 1024, kanaele: Uint8ClampedArray[] = [];
  const mal = (grund: number, f: (c: CanvasRenderingContext2D) => void): void => { const [, c] = leinwand(n); c.fillStyle = `rgb(${grund},${grund},${grund})`; c.fillRect(0, 0, n, n); f(c); const d = c.getImageData(0, 0, n, n).data, g = new Uint8ClampedArray(n * n); for (let i = 0; i < n * n; i++) g[i] = d[4 * i]; kanaele.push(g); };
  const fleck = (c: CanvasRenderingContext2D, x: number, y: number, r: number, hell: boolean, a: number): void => nahtlos(n, x, y, r, (dx, dy) => { const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r), k = hell ? '255,255,255' : '0,0,0'; g.addColorStop(0, `rgba(${k},${a})`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); });
  const korn = (c: CanvasRenderingContext2D, st: number, s0: number): void => { const d = c.getImageData(0, 0, n, n), p = d.data; for (let i = 0; i < p.length; i += 4) { const k = (rz(i, 9, s0, 91) - 0.5) * st; p[i] += k; p[i + 1] += k; p[i + 2] += k; } c.putImageData(d, 0, 0); };
  // Wiese: Büschel (hell) und Lücken (dunkel), dann sehr viele Halme in Büscheln, Kleeblätter
  mal(105, (c) => {
    for (let i = 0; i < 420; i++) fleck(c, rz(i, 1, 0, 91) * n, rz(i, 2, 0, 91) * n, 18 + rz(i, 3, 0, 91) * 70, rz(i, 4, 0, 91) > 0.45, 0.22);
    for (let i = 0; i < 1600; i++) { const x = rz(i, 1, 8, 91) * n, y = rz(i, 2, 8, 91) * n, r = 2 + rz(i, 3, 8, 91) * 6; nahtlos(n, x, y, r, (dx, dy) => { c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.7, rz(i, 4, 8, 91) * 3, 0, 6.3); c.fill(); }); }
    c.lineCap = 'round';
    for (let b = 0; b < 1400; b++) { // Büschel: Halme fächern aus einem Punkt
      const bx = rz(b, 1, 1, 91) * n, by = rz(b, 2, 1, 91) * n, zahl = 10 + Math.floor(rz(b, 3, 1, 91) * 16), kipp = (rz(b, 4, 1, 91) - 0.5) * 1.2;
      for (let k = 0; k < zahl; k++) {
        const a = -1.57 + kipp + (rz(b, k, 2, 91) - 0.5) * 2.6, l = 9 + rz(b, k, 3, 91) * 26, x = bx + (rz(b, k, 4, 91) - 0.5) * 6, y = by + (rz(b, k, 5, 91) - 0.5) * 6, v = Math.round(60 + rz(b, k, 6, 91) * 195), bieg = (rz(b, k, 7, 91) - 0.5) * 0.9;
        nahtlos(n, x, y, l, (dx, dy) => { c.strokeStyle = `rgba(${v},${v},${v},${0.45 + rz(b, k, 8, 91) * 0.45})`; c.lineWidth = 1 + rz(b, k, 9, 91) * 1.8; c.beginPath(); c.moveTo(x + dx, y + dy); c.quadraticCurveTo(x + dx + Math.cos(a + bieg) * l * 0.55, y + dy + Math.sin(a + bieg) * l * 0.55, x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); c.stroke(); });
      }
    }
    for (let i = 0; i < 9000; i++) { const x = rz(i, 1, 9, 91) * n, y = rz(i, 2, 9, 91) * n, a = rz(i, 3, 9, 91) * 6.283, l = 5 + rz(i, 4, 9, 91) * 12, v = rz(i, 5, 9, 91) > 0.5 ? 220 : 35; nahtlos(n, x, y, l, (dx, dy) => { c.strokeStyle = `rgba(${v},${v},${v},0.35)`; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x + dx, y + dy); c.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); c.stroke(); }); }
    for (let i = 0; i < 160; i++) { const x = rz(i, 1, 10, 91) * n, y = rz(i, 2, 10, 91) * n; for (let k = 0; k < 5 + Math.floor(rz(i, 3, 10, 91) * 8); k++) { const px = x + (rz(i, k, 11, 91) - 0.5) * 40, py = y + (rz(i, k, 12, 91) - 0.5) * 40, r = 3 + rz(i, k, 13, 91) * 2.5; nahtlos(n, px, py, r * 2, (dx, dy) => { c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.arc(px + dx + 1, py + dy + 1.5, r * 1.6, 0, 6.3); c.fill(); for (let q = 0; q < 3; q++) { const qa = q * 2.094 + k; c.fillStyle = `rgba(235,235,235,0.7)`; c.beginPath(); c.arc(px + dx + Math.cos(qa) * r * 0.75, py + dy + Math.sin(qa) * r * 0.75, r * 0.72, 0, 6.3); c.fill(); } }); } }
    korn(c, 26, 3);
  });
  // Weg/Erde: festgetretene, leicht glänzende Flächen, Fußspuren-Dellen, Kiesel, Risse, Wurzelfasern, Körnung
  mal(128, (c) => {
    for (let i = 0; i < 260; i++) fleck(c, rz(i, 1, 2, 91) * n, rz(i, 2, 2, 91) * n, 30 + rz(i, 3, 2, 91) * 110, rz(i, 4, 2, 91) > 0.5, 0.16);
    for (let i = 0; i < 260; i++) { const x = rz(i, 1, 14, 91) * n, y = rz(i, 2, 14, 91) * n, r = 10 + rz(i, 3, 14, 91) * 14; nahtlos(n, x, y, r + 3, (dx, dy) => { c.fillStyle = 'rgba(0,0,0,0.12)'; c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.55, rz(i, 4, 14, 91) * 3, 0, 6.3); c.fill(); c.strokeStyle = 'rgba(255,255,255,0.10)'; c.lineWidth = 2; c.stroke(); }); }
    for (let i = 0; i < 2600; i++) { const x = rz(i, 1, 15, 91) * n, y = rz(i, 2, 15, 91) * n, r = 1.5 + Math.pow(rz(i, 3, 15, 91), 2.2) * 11, g = 70 + rz(i, 4, 15, 91) * 170, a = rz(i, 5, 15, 91) * 3.14; nahtlos(n, x, y, r + 3, (dx, dy) => { c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(x + dx + r * 0.25, y + dy + r * 0.3, r * 1.05, r * 0.82, a, 0, 6.3); c.fill(); c.fillStyle = `rgb(${g},${g},${g})`; c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.78, a, 0, 6.3); c.fill(); c.fillStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.ellipse(x + dx - r * 0.3, y + dy - r * 0.3, r * 0.45, r * 0.28, a, 0, 6.3); c.fill(); }); }
    c.lineCap = 'round'; for (let i = 0; i < 70; i++) { let x = rz(i, 1, 3, 91) * n, y = rz(i, 2, 3, 91) * n, a = rz(i, 3, 3, 91) * 6.283; c.strokeStyle = 'rgba(0,0,0,0.38)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 14; k++) { a += (rz(i, k, 4, 91) - 0.5) * 1.3; x += Math.cos(a) * 9; y += Math.sin(a) * 9; c.lineTo(x, y); } c.stroke(); }
    for (let i = 0; i < 500; i++) { const x = rz(i, 1, 16, 91) * n, y = rz(i, 2, 16, 91) * n, a = rz(i, 3, 16, 91) * 6.283, l = 6 + rz(i, 4, 16, 91) * 18; nahtlos(n, x, y, l, (dx, dy) => { c.strokeStyle = `rgba(${rz(i, 5, 16, 91) > 0.5 ? '40,40,40' : '200,200,200'},0.4)`; c.lineWidth = 1; c.beginPath(); c.moveTo(x + dx, y + dy); c.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); c.stroke(); }); }
    korn(c, 46, 5);
  });
  // Stein/Kies: gerundete Kiesel mit Licht und Schatten, dunkle Zwischenräume
  mal(60, (c) => {
    for (let i = 0; i < 2000; i++) { const x = rz(i, 1, 6, 91) * n, y = rz(i, 2, 6, 91) * n, r = 9 + Math.pow(rz(i, 3, 6, 91), 1.5) * 30, g = 110 + rz(i, 4, 6, 91) * 110, a = rz(i, 5, 6, 91) * 3.14; nahtlos(n, x, y, r + 4, (dx, dy) => { c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(x + dx + 2.5, y + dy + 3.5, r * 1.05, r * 0.8, a, 0, 6.3); c.fill(); c.fillStyle = `rgb(${g},${g},${g})`; c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.78, a, 0, 6.3); c.fill(); c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.ellipse(x + dx - r * 0.25, y + dy - r * 0.25, r * 0.5, r * 0.3, a, 0, 6.3); c.fill(); }); }
    korn(c, 30, 6);
  });
  // Flecken in drei Größen
  mal(128, (c) => { for (const [zahl, r0, r1, al, s0] of [[60, 120, 320, 0.2, 7], [220, 40, 110, 0.16, 17], [700, 10, 34, 0.14, 18]]) for (let i = 0; i < zahl; i++) fleck(c, rz(i, 1, s0, 91) * n, rz(i, 2, s0, 91) * n, r0 + rz(i, 3, s0, 91) * (r1 - r0), rz(i, 4, s0, 91) > 0.5, al); });
  const daten = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { daten[4 * i] = kanaele[0][i]; daten[4 * i + 1] = kanaele[1][i]; daten[4 * i + 2] = kanaele[2][i]; daten[4 * i + 3] = kanaele[3][i]; }
  const t = new THREE.DataTexture(daten, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return (DETAIL = t);
}
