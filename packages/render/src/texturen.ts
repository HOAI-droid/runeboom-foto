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
 * Bodendetail in vier Grauwert-Kanälen (RGBA, 512², nahtlos): R = Gras (Halme, Büschel), G = Erde (Krümel, Steinchen, Risse, Wurzelfasern),
 * B = Stein/Kies (Kieselmosaik mit dunklen Fugen), A = große weiche Wolken gegen Wiederholung. Der Bodenshader mischt die Kanäle nach der Bodenfarbe
 * (grün → Gras, grau → Stein, sonst Erde) mit drei Maßstäben und multipliziert das Ergebnis auf die Vertexfarbe.
 */
export function bodenDetailTex(): THREE.DataTexture {
  if (DETAIL) return DETAIL;
  const n = 512, kanaele: Uint8ClampedArray[] = [];
  const mal = (grund: number, f: (c: CanvasRenderingContext2D) => void): void => { const [cv, c] = leinwand(n); c.fillStyle = `rgb(${grund},${grund},${grund})`; c.fillRect(0, 0, n, n); f(c); const d = c.getImageData(0, 0, n, n).data, g = new Uint8ClampedArray(n * n); for (let i = 0; i < n * n; i++) g[i] = d[4 * i]; kanaele.push(g); void cv; };
  {
    // Gras: viele kurze, gebogene Halme in Hell und Dunkel, dazu weiche Büschelflecken
    mal(120, (c) => {
      for (let i = 0; i < 260; i++) { const x = rz(i, 1, 0, 91) * n, y = rz(i, 2, 0, 91) * n, r = 8 + rz(i, 3, 0, 91) * 30, h = rz(i, 4, 0, 91) > 0.5; nahtlos(n, x, y, r, (dx, dy) => { const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r), k = h ? '255,255,255' : '0,0,0'; g.addColorStop(0, `rgba(${k},0.14)`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); }); }
      c.lineCap = 'round';
      for (let i = 0; i < 7000; i++) { const x = rz(i, 1, 1, 91) * n, y = rz(i, 2, 1, 91) * n, a = rz(i, 3, 1, 91) * 6.283, l = 5 + rz(i, 4, 1, 91) * 16, v = rz(i, 5, 1, 91) > 0.45 ? 235 : 25; nahtlos(n, x, y, l, (dx, dy) => { c.strokeStyle = `rgba(${v},${v},${v},${0.25 + rz(i, 6, 1, 91) * 0.35})`; c.lineWidth = 0.8 + rz(i, 7, 1, 91) * 1.3; c.beginPath(); c.moveTo(x + dx, y + dy); c.quadraticCurveTo(x + dx + Math.cos(a + 0.6) * l * 0.5, y + dy + Math.sin(a + 0.6) * l * 0.5, x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); c.stroke(); }); }
    });
    // Erde: Krümel, Steinchen, Risse, Wurzelfasern, feine Körnung
    mal(125, (c) => {
      for (let i = 0; i < 900; i++) { const x = rz(i, 1, 2, 91) * n, y = rz(i, 2, 2, 91) * n, r = 1 + Math.pow(rz(i, 3, 2, 91), 2) * 7, h = rz(i, 4, 2, 91) > 0.5; nahtlos(n, x, y, r + 2, (dx, dy) => { c.fillStyle = h ? `rgba(255,255,255,${0.2 + rz(i, 5, 2, 91) * 0.3})` : `rgba(0,0,0,${0.2 + rz(i, 5, 2, 91) * 0.35})`; c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.75, rz(i, 6, 2, 91) * 3, 0, 6.3); c.fill(); }); }
      c.lineCap = 'round'; for (let i = 0; i < 40; i++) { let x = rz(i, 1, 3, 91) * n, y = rz(i, 2, 3, 91) * n, a = rz(i, 3, 3, 91) * 6.283; c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 10; k++) { a += (rz(i, k, 4, 91) - 0.5) * 1.3; x += Math.cos(a) * 8; y += Math.sin(a) * 8; c.lineTo(x, y); } c.stroke(); }
      const d = c.getImageData(0, 0, n, n), p = d.data; for (let i = 0; i < p.length; i += 4) { const k = (rz(i, 9, 5, 91) - 0.5) * 40; p[i] += k; p[i + 1] += k; p[i + 2] += k; } c.putImageData(d, 0, 0);
    });
    // Stein/Kies: gerundete Kiesel mit Licht und Schatten, dunkle Zwischenräume
    mal(60, (c) => {
      for (let i = 0; i < 520; i++) { const x = rz(i, 1, 6, 91) * n, y = rz(i, 2, 6, 91) * n, r = 5 + Math.pow(rz(i, 3, 6, 91), 1.5) * 16, g = 120 + rz(i, 4, 6, 91) * 100, a = rz(i, 5, 6, 91) * 3.14; nahtlos(n, x, y, r + 3, (dx, dy) => { c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(x + dx + 1.5, y + dy + 2, r * 1.05, r * 0.8, a, 0, 6.3); c.fill(); c.fillStyle = `rgb(${g},${g},${g})`; c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.78, a, 0, 6.3); c.fill(); c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.ellipse(x + dx - r * 0.25, y + dy - r * 0.25, r * 0.5, r * 0.3, a, 0, 6.3); c.fill(); }); }
    });
    // große Wolken
    mal(128, (c) => { for (let i = 0; i < 70; i++) { const x = rz(i, 1, 7, 91) * n, y = rz(i, 2, 7, 91) * n, r = 40 + rz(i, 3, 7, 91) * 110, h = rz(i, 4, 7, 91) > 0.5; nahtlos(n, x, y, r, (dx, dy) => { const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r), k = h ? '255,255,255' : '0,0,0'; g.addColorStop(0, `rgba(${k},0.12)`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); }); } });
  }
  const daten = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { daten[4 * i] = kanaele[0][i]; daten[4 * i + 1] = kanaele[1][i]; daten[4 * i + 2] = kanaele[2][i]; daten[4 * i + 3] = kanaele[3][i]; }
  const t = new THREE.DataTexture(daten, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return (DETAIL = t);
}

let STRANG: THREE.DataTexture | null = null;
/**
 * Halmquerschnitte für das Schalen-Gras (256², nahtlos, ein Kanal): je Zelle (4 × 4 Texel) ein Halm mit zufälliger Lage, Dicke und Höhe;
 * Wert = Höhe × (1 − Abstand/Radius), so werden die Halme in den oberen Schalen dünner und nur die hohen reichen bis oben.
 */
export function strangTex(): THREE.DataTexture {
  if (STRANG) return STRANG;
  const n = 256, z = 4, nz = n / z, d = new Uint8Array(n * n * 4), halm: number[][] = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nz; i++) { const k = j * nz + i; halm[k] = rz(i, j, 1, 33) < 0.9 ? [(i + 0.15 + 0.7 * rz(i, j, 2, 33)) * z, (j + 0.15 + 0.7 * rz(i, j, 3, 33)) * z, 1.3 + 1.3 * rz(i, j, 4, 33), 0.3 + 0.7 * Math.sqrt(rz(i, j, 5, 33))] : [0, 0, 0, 0]; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const ci = Math.floor(x / z), cj = Math.floor(y / z); let v = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = (ci + di + nz) % nz, jj = (cj + dj + nz) % nz, h = halm[jj * nz + ii]; if (!h[3]) continue;
      const hx = h[0] + (ci + di - ii) * z, hy = h[1] + (cj + dj - jj) * z, r = Math.hypot(x + 0.5 - hx, y + 0.5 - hy) / h[2];
      if (r < 1) v = Math.max(v, h[3] * (1 - r * 0.85));
    }
    const o = 4 * (y * n + x), w = Math.round(v * 255); d[o] = d[o + 1] = d[o + 2] = w; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (STRANG = t);
}
