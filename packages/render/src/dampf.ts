/**
 * Rauch, Dampf und Feuer als weiche, bewegte Wolkenkörper (Blickfang-Flächen mit Rauschtextur).
 * Läuft ohne eigene Shader (Standard-Basismaterial mit Instanzfarbe), also in WebGL und WebGPU gleich.
 *  - Rauch/Dampf: Normalblending in fünf Deckkraft-Stufen (je Stufe ein Instanznetz), Wolken wachsen, steigen und driften mit dem Wind.
 *  - Feuer: Additivblending, Farbe verläuft von weißgelb über Orange und Rot nach Schwarz (= unsichtbar).
 * Quellen (Schornsteine, Brände) laufen dauernd, Feuerstrahl (Drachen) ist ein einmaliger Stoß.
 */
import * as THREE from 'three';

export type DampfArt = 'dampf' | 'rauch' | 'feuer';
interface Teil { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dauer: number; s0: number; s1: number; rot: number; dreh: number; art: DampfArt; tint: number; peak: number; seed: number }
export interface Quelle { x: number; y: number; z: number; art: DampfArt; rate: number; s?: number; breite?: number; tint?: number; acc?: number }
interface Stoss { von: THREE.Vector3; nach: THREE.Vector3; t: number; dauer: number; acc: number; ziel: number }

const STUFEN = [0.14, 0.28, 0.42, 0.56, 0.7];
const MAX_RAUCH = 700, MAX_FEUER = 700, MAX_GESAMT = 1400;
const FEUER_FARBEN: [number, number, number, number][] = [[0, 2.4, 2.1, 1.3], [0.2, 2.0, 1.0, 0.25], [0.5, 1.1, 0.36, 0.05], [0.8, 0.42, 0.07, 0.0], [1, 0, 0, 0]];
const TINTEN = [[0.86, 0.85, 0.83], [0.7, 0.9, 0.7], [0.3, 0.29, 0.28]]; // 0 Dampf weiß, 1 grünlich (Alchemie), 2 Ruß

function wolkenTex(art: 'weich' | 'flamme'): THREE.CanvasTexture {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d')!;
  let seed = art === 'weich' ? 7 : 3; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < (art === 'weich' ? 26 : 14); i++) {
    const px = N / 2 + (r() - 0.5) * N * (art === 'weich' ? 0.4 : 0.2), py = N / 2 + (r() - (art === 'weich' ? 0.5 : 0.25)) * N * (art === 'weich' ? 0.4 : 0.5), rad = N * (art === 'weich' ? 0.14 + r() * 0.16 : 0.1 + r() * 0.12);
    const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(255,255,255,${art === 'weich' ? 0.3 : 0.95})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, N, N);
  }
  x.globalCompositeOperation = 'destination-in';
  const m = x.createRadialGradient(N / 2, N / 2, N * 0.08, N / 2, N / 2, N / 2); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = m; x.fillRect(0, 0, N, N);
  if (art === 'flamme') { const k = x.createRadialGradient(N / 2, N * 0.55, 0, N / 2, N * 0.55, N * 0.22); k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(1, 'rgba(255,255,255,0)'); x.globalCompositeOperation = 'source-over'; x.fillStyle = k; x.fillRect(0, 0, N, N); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Dampf {
  private rauchPools: THREE.InstancedMesh[] = []; private feuerPool: THREE.InstancedMesh;
  private teile: Teil[] = []; private quellen: Quelle[] = []; private stoesse: Stoss[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private qz = new THREE.Quaternion(); private pos = new THREE.Vector3(); private sk = new THREE.Vector3(); private col = new THREE.Color();
  private zeit = 0; private nacht = 0; private rndSeed = 1;
  constructor(scene: THREE.Scene, private hoehe: (x: number, z: number) => number) {
    const geo = new THREE.PlaneGeometry(1, 1), weich = wolkenTex('weich'), flamme = wolkenTex('flamme');
    for (const o of STUFEN) {
      const mat = new THREE.MeshBasicMaterial({ map: weich, transparent: true, opacity: o, depthWrite: false, fog: false });
      const mesh = new THREE.InstancedMesh(geo, mat, MAX_RAUCH); mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RAUCH * 3), 3); scene.add(mesh); this.rauchPools.push(mesh);
    }
    this.feuerPool = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: flamme, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }), MAX_FEUER);
    this.feuerPool.count = 0; this.feuerPool.frustumCulled = false; this.feuerPool.renderOrder = 7; this.feuerPool.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FEUER * 3), 3); scene.add(this.feuerPool);
  }
  private r(): number { this.rndSeed = (this.rndSeed * 16807) % 2147483647; return this.rndSeed / 2147483647; }
  /** Dauerquellen ersetzen (Schornsteine, Brände); der Zähler `acc` bleibt je Quelle nicht erhalten, was bei seltenem Ersetzen nicht auffällt */
  setzeQuellen(l: Quelle[]): void { this.quellen = l; }
  /** Feuerstrahl von `von` nach `nach` (Drache, Spucker): dichter Strahl mit Glut, Ruß und Einschlagfeuer */
  stoss(von: THREE.Vector3, nach: THREE.Vector3, dauer = 0.8): void { this.stoesse.push({ von: von.clone(), nach: nach.clone(), t: 0, dauer, acc: 0, ziel: 0 }); }
  /** einzelne Wolke erzeugen */
  teil(art: DampfArt, x: number, y: number, z: number, o: { vx?: number; vy?: number; vz?: number; dauer?: number; s0?: number; s1?: number; tint?: number; peak?: number } = {}): void {
    if (this.teile.length >= MAX_GESAMT) return;
    this.teile.push({ x, y, z, vx: o.vx ?? 0, vy: o.vy ?? 1.2, vz: o.vz ?? 0, t: 0, dauer: o.dauer ?? 3.2, s0: o.s0 ?? 0.5, s1: o.s1 ?? 2.6, rot: art === 'feuer' ? (this.r() - 0.5) * 0.5 : this.r() * 6.283, dreh: (this.r() - 0.5) * (art === 'feuer' ? 0.3 : 0.8), art, tint: o.tint ?? (art === 'rauch' ? 2 : 0), peak: o.peak ?? 1, seed: this.r() * 10 });
  }
  schritt(dt: number, kamera: THREE.Camera, nacht: boolean | number, wind: [number, number] = [0.9, 0.35]): void {
    dt = Math.min(dt, 0.1); this.zeit += dt; const nz = typeof nacht === 'number' ? nacht : nacht ? 1 : 0; this.nacht += (nz - this.nacht) * Math.min(1, dt * 1.5);
    const cp = kamera.position;
    // Dauerquellen (nur in Kameranähe)
    for (const Q of this.quellen) {
      const d2 = (Q.x - cp.x) ** 2 + (Q.z - cp.z) ** 2; if (d2 > 150 * 150) continue;
      Q.acc = (Q.acc ?? 0) + Q.rate * dt * (d2 > 80 * 80 ? 0.5 : 1);
      while (Q.acc >= 1) {
        Q.acc -= 1; const b = Q.breite ?? 0, s = Q.s ?? 1, x = Q.x + (this.r() - 0.5) * b, z = Q.z + (this.r() - 0.5) * b;
        if (Q.art === 'feuer') this.teil('feuer', x, Q.y, z, { vx: (this.r() - 0.5) * 0.6, vy: 2.2 + this.r() * 1.6, vz: (this.r() - 0.5) * 0.6, dauer: 0.6 + this.r() * 0.5, s0: 0.5 * s, s1: 1.8 * s });
        else this.teil(Q.art, x, Q.y, z, { vx: (this.r() - 0.5) * 0.4, vy: 1.0 + this.r() * 0.7, vz: (this.r() - 0.5) * 0.4, dauer: Q.art === 'rauch' ? 4.5 + this.r() * 2 : 3.0 + this.r() * 1.6, s0: 0.45 * s, s1: (Q.art === 'rauch' ? 3.4 : 2.6) * s, tint: Q.tint, peak: 0.85 + this.r() * 0.3 });
      }
    }
    // Feuerstöße
    for (const S of this.stoesse) {
      S.t += dt; const dir = new THREE.Vector3().subVectors(S.nach, S.von), len = dir.length() || 1; dir.divideScalar(len);
      const rate = 260 * (1 - Math.abs(S.t / S.dauer - 0.4) * 0.6);
      S.acc += Math.max(20, rate) * dt;
      while (S.acc >= 1 && S.t < S.dauer) {
        S.acc -= 1; const v = len / 0.55 * (0.7 + this.r() * 0.5), sp = 0.07 + this.r() * 0.09;
        this.teil('feuer', S.von.x, S.von.y, S.von.z, { vx: dir.x * v + (this.r() - 0.5) * v * sp * 4, vy: dir.y * v + (this.r() - 0.5) * v * sp * 4, vz: dir.z * v + (this.r() - 0.5) * v * sp * 4, dauer: 0.55 + this.r() * 0.4, s0: 0.5, s1: 3.0 + this.r() * 1.6 });
        if (this.r() < 0.22) this.teil('rauch', S.von.x + dir.x * len * this.r() * 0.9, S.von.y + dir.y * len * this.r() * 0.9 + 0.5, S.von.z + dir.z * len * this.r() * 0.9, { vy: 1.4, vx: (this.r() - 0.5), vz: (this.r() - 0.5), dauer: 2.4, s0: 0.7, s1: 3.0, peak: 0.8 });
      }
      // Einschlagfeuer: nach dem Strahl lodert es am Ziel noch eine Weile
      if (S.t > S.dauer * 0.5 && S.t < S.dauer + 1.4) { S.ziel += dt * 40; while (S.ziel >= 1) { S.ziel -= 1; this.teil('feuer', S.nach.x + (this.r() - 0.5) * 2.2, S.nach.y + (this.r() - 0.5) * 1.0, S.nach.z + (this.r() - 0.5) * 2.2, { vy: 2.5 + this.r() * 2, vx: (this.r() - 0.5), vz: (this.r() - 0.5), dauer: 0.7 + this.r() * 0.6, s0: 0.5, s1: 2.0 }); if (this.r() < 0.18) this.teil('rauch', S.nach.x + (this.r() - 0.5) * 2, S.nach.y + 1, S.nach.z + (this.r() - 0.5) * 2, { vy: 1.8, dauer: 3.6, s0: 0.8, s1: 3.6, peak: 0.9 }); } }
    }
    this.stoesse = this.stoesse.filter((S) => S.t < S.dauer + 1.6);
    // Bewegung und Darstellung
    const n = [0, 0, 0, 0, 0], nf = { n: 0 }, windX = wind[0] * (0.85 + 0.3 * Math.sin(this.zeit * 0.31)), windZ = wind[1] * (0.85 + 0.3 * Math.cos(this.zeit * 0.23));
    const tag = 1 - this.nacht;
    for (const p of this.teile) {
      p.t += dt; const f = p.t / p.dauer; if (f >= 1) continue;
      if (p.art === 'feuer') { p.vy += 1.4 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 1 - 0.8 * dt; p.vz *= 1 - 0.8 * dt; }
      else { const dr = 0.35 + f * 0.9; p.vx += (windX * dr - p.vx) * Math.min(1, dt * 0.7); p.vz += (windZ * dr - p.vz) * Math.min(1, dt * 0.7); p.vy *= 1 - 0.12 * dt; p.x += (p.vx + Math.sin(this.zeit * 1.1 + p.seed) * 0.25) * dt; p.y += p.vy * dt; p.z += (p.vz + Math.cos(this.zeit * 0.9 + p.seed) * 0.25) * dt; }
      p.rot += p.dreh * dt;
      const s = p.s0 + (p.s1 - p.s0) * Math.sqrt(f);
      this.pos.set(p.x, p.y, p.z); this.qz.setFromAxisAngle(Z_ACHSE, p.rot); this.q.copy(kamera.quaternion).multiply(this.qz); if (p.art === 'feuer') this.sk.set(s * 0.75, s * 1.35, s); else this.sk.set(s, s, s); this.m.compose(this.pos, this.q, this.sk);
      if (p.art === 'feuer') {
        if (nf.n >= MAX_FEUER) continue;
        let a = FEUER_FARBEN[0], b = FEUER_FARBEN[1]; for (let i = 1; i < FEUER_FARBEN.length; i++) if (f <= FEUER_FARBEN[i][0]) { a = FEUER_FARBEN[i - 1]; b = FEUER_FARBEN[i]; break; }
        const k = (f - a[0]) / Math.max(1e-4, b[0] - a[0]), fade = Math.min(1, f * 12);
        this.col.setRGB((a[1] + (b[1] - a[1]) * k) * fade, (a[2] + (b[2] - a[2]) * k) * fade, (a[3] + (b[3] - a[3]) * k) * fade);
        this.feuerPool.setMatrixAt(nf.n, this.m); this.feuerPool.setColorAt(nf.n, this.col); nf.n++;
      } else {
        const auf = Math.min(1, f / 0.12), ab = (1 - f) * (1 - f), a = Math.min(1, auf * ab * 1.35 * p.peak), stufe = Math.max(0, Math.min(4, Math.round(a * 4.4)));
        if (a < 0.03 || n[stufe] >= MAX_RAUCH) continue;
        const T = TINTEN[p.tint] ?? TINTEN[0], hell = 0.28 + 0.72 * tag; // nachts dunkel, Dampf nimmt den Schein von Glut auf
        this.col.setRGB(T[0] * hell, T[1] * hell, T[2] * (hell * 0.9 + 0.1 * this.nacht));
        this.rauchPools[stufe].setMatrixAt(n[stufe], this.m); this.rauchPools[stufe].setColorAt(n[stufe], this.col); n[stufe]++;
      }
    }
    this.teile = this.teile.filter((p) => p.t < p.dauer);
    this.rauchPools.forEach((m, i) => { m.count = n[i]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
    this.feuerPool.count = nf.n; this.feuerPool.instanceMatrix.needsUpdate = true; if (this.feuerPool.instanceColor) this.feuerPool.instanceColor.needsUpdate = true;
  }
  /** Zeit vorspulen (Tests, Bildaufnahmen im langsamen Software-Renderer) */
  vorspulen(sek: number, kamera: THREE.Camera, nacht: boolean | number = false): void { for (let t = 0; t < sek; t += 0.1) this.schritt(0.1, kamera, nacht); }
  /** Zahl lebender Wolken (Tests/Messung) */
  get anzahl(): number { return this.teile.length; }
}
const Z_ACHSE = new THREE.Vector3(0, 0, 1);
