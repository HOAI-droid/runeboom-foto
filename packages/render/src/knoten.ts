import * as THREE from 'three/webgpu';
import {
  Fn, If, Discard, float, vec2, vec3, vec4, uniform, texture, attribute, varying, positionWorld, positionLocal, diffuseColor,
  floor, fract, sin, cos, dot, int, reflect, cameraPosition, screenCoordinate, instanceIndex, mix, smoothstep, step, abs, clamp, max, pow, length, exp, normalize, select, uv, pass, convertToTexture, screenSize, normalWorld, dFdx, dFdy, log2, positionGeometry, normalGeometry, cross, asin, atan, mod, cameraViewMatrix, positionView, inverseSqrt
} from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { WR } from '@runeboom/core';
import type { WindWerte } from './grafik.ts';
import { FABRIK, LICHT_U, UEB_KANAELE, LAUB_DECK, UHR, UEB_DAUER, SCHRUMPF_K, SCHRUMPF_MAX, MORPH_K, BODEN_FOTO, BODEN_MITTEL, FOTO_W, FOTO_MASSSTAB, WEG_W, JAHR_U, WASSER_U, ZEIT, lichtTex, materialienNeu, type NebelU, type Post, type Beleuchtung } from './grafik.ts';

/**
 * WebGPU-Fassung aller eigenen Materialien und der Nachbearbeitung, geschrieben in Three.js-Knoten (TSL).
 * Wird nur geladen, wenn WebGPU genutzt wird; dieselben Werte (Zeit, Nacht, Farben, Lichtkarte) wie bei WebGL.
 */
type N = any; // TSL-Knoten sind in den Typen sehr verschachtelt

// ---------- gemeinsame Werte ----------
const uZeit = uniform(0).onFrameUpdate(() => ZEIT.value);
const uNacht = uniform(0).onFrameUpdate(() => LICHT_U.uNacht.value);
const uBlick = uniform(new THREE.Vector2()).onFrameUpdate(() => LICHT_U.uBlick.value);
const uLichtFarbe = uniform(LICHT_U.uLichtFarbe.value);
const weltUV = (p: N) => p.xz.add(WR).div(2 * WR);
const lichtWert = () => texture(lichtTex, weltUV(positionWorld)).r;

// ---------- Rauschen wie NOISE_GLSL ----------
const h1 = Fn(([p]: N[]) => fract(sin(dot(p, vec2(12.9898, 78.233))).mul(43758.5453))).setLayout({ name: 'h1', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });
const h2 = Fn(([p]: N[]) => { const q = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(q).mul(43758.5453)); }).setLayout({ name: 'h2', type: 'vec2', inputs: [{ name: 'p', type: 'vec2' }] });
const rausch = Fn(([p]: N[]) => {
  const i: N = floor(p), f0: N = fract(p), f: N = f0.mul(f0).mul(f0.mul(-2).add(3));
  return mix(mix(h1(i), h1(i.add(vec2(1, 0))), f.x), mix(h1(i.add(vec2(0, 1))), h1(i.add(vec2(1, 1))), f.x), f.y);
}).setLayout({ name: 'rausch', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });
const fbm = Fn(([p0]: N[]) => {
  const s = float(0).toVar(), p = vec2(p0).toVar();
  for (const a of [0.5, 0.25, 0.125, 0.0625]) { s.addAssign(rausch(p).mul(a)); p.mulAssign(2.03); }
  return s;
}).setLayout({ name: 'fbm', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });
const fbm3 = Fn(([p0]: N[]) => {
  const s = float(0).toVar(), p = vec2(p0).toVar();
  for (const a of [0.5, 0.25, 0.125]) { s.addAssign(rausch(p).mul(a)); p.mulAssign(2.03); }
  return s.mul(1.07);
}).setLayout({ name: 'fbm3', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });

// ---------- Zufall je Sechseck-Zelle wie bhash in HEX_GLSL ----------
const bhash = (p: N): N => fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))).mul(43758.5453));

// ---------- Fotoboden wie FOTO_GLSL in grafik.ts ----------
function fotoBoden(ft: THREE.Texture): { c: N; w: N; schnee: N; schneeW: N; glutC: N } {
  const b1: N = attribute('aB1', 'vec4'), b2: N = attribute('aB2', 'vec4'), b3: N = attribute('aB3', 'vec4'), b4: N = attribute('aB4', 'vec4'), b5: N = attribute('aB5', 'vec4'), wg: N = attribute('aWeg', 'vec4'), vc: N = attribute('color', 'vec3'), fw: N[] = [b1.x, b1.y, b1.z, b2.x, b2.y, b2.z, b2.w, b3.x, b3.y, b3.z, b3.w, b4.x, b4.y, b4.z, b5.x, b5.y, b5.z], Z = fw.length;
  let i1: N = float(0), v1: N = fw[0];
  for (let k = 1; k < Z; k++) { const c = fw[k].greaterThan(v1); i1 = select(c, float(k), i1); v1 = max(v1, fw[k]); }
  let i2: N = select(i1.equal(0), float(1), float(0)), v2: N = select(i1.equal(0), fw[1], fw[0]);
  for (let k = 0; k < Z; k++) { const c = fw[k].greaterThan(v2).and(i1.notEqual(k)); i2 = select(c, float(k), i2); v2 = select(c, fw[k], v2); }
  const k1: N = i1, k2: N = i2; i1 = select(k1.lessThan(7), k1, select(k1.lessThan(14), k1.add(2), k1.add(7))); i2 = select(k2.lessThan(7), k2, select(k2.lessThan(14), k2.add(2), k2.add(7))); // Ebene im Texturstapel (Plätze 14–16 → 21–23)
  const nachI = (i: N, liste: number[][]): N => { let r: N = vec3(...liste[0]); for (let k = 1; k < liste.length; k++) r = select(i.equal(k), vec3(...liste[k]), r); return r; };
  const massI = (i: N): N => { let r: N = float(FOTO_MASSSTAB[0]); for (let k = 1; k < FOTO_MASSSTAB.length; k++) r = select(i.equal(k), float(FOTO_MASSSTAB[k]), r); return r; };
  let su: N = fw[0]; for (let k = 1; k < Z; k++) su = su.add(fw[k]);
  let bW: N = clamp(su.mul(1.02), 0, 1);
  const uv: N = positionWorld.xz.div(FOTO_W.m), ug: N = vec2(uv.x.mul(0.6).sub(uv.y.mul(0.8)), uv.x.mul(0.8).add(uv.y.mul(0.6))).mul(0.125).add(0.21);
  const E = BODEN_FOTO.einfach; // niedrige Grafikstufe: je Bodenart eine Abfrage, keine grobe Lage, kein Randrauschen
  const lage = (l: N, u: N): N => { if (E) return texture(ft, u).depth(int(l)); // Sechseck-Kachelung wie fotoHex in grafik.ts
    const g: N = u.mul(2), sk: N = vec2(g.x.sub(g.y.mul(0.57735027)), g.y.mul(1.15470054)), b: N = floor(sk), fx: N = fract(sk.x), fy: N = fract(sk.y), fz: N = float(1).sub(fx).sub(fy);
    const s: N = step(0, fz.negate()), s2: N = s.mul(2).sub(1), h0: N = vec3(fz.negate().mul(s2), s.sub(fy.mul(s2)), s.sub(fx.mul(s2))), h5: N = h0.mul(h0).mul(h0).mul(h0).mul(h0), hw: N = h5.div(h5.x.add(h5.y).add(h5.z));
    const probe = (v: N): N => { const h: N = bhash(v), a: N = h.x.mul(6.2832), cs: N = cos(a), sn: N = sin(a); return texture(ft, vec2(u.x.mul(cs).add(u.y.mul(sn)), u.y.mul(cs).sub(u.x.mul(sn))).add(h.mul(7.31))).depth(int(l)); };
    return probe(b.add(vec2(s, s))).mul(hw.x).add(probe(b.add(vec2(s, s.oneMinus()))).mul(hw.y)).add(probe(b.add(vec2(s.oneMinus(), s))).mul(hw.z));
  };
  const S1: N = massI(i1), S2: N = massI(i2), M1: N = nachI(i1, BODEN_MITTEL), M2: N = nachI(i2, BODEN_MITTEL);
  const A0: N = lage(i1, uv.mul(S1)), B0: N = lage(i2, uv.mul(S2)), Ag: N = texture(ft, ug.mul(S1)).depth(int(select(i1.equal(12), float(16), i1))), Bg: N = texture(ft, ug.mul(S2)).depth(int(select(i2.equal(12), float(16), i2)));
  const A: N = E ? A0.rgb : A0.rgb.mul(mix(vec3(1, 1, 1), Ag.rgb.div(M1), FOTO_W.grob)), B: N = E ? B0.rgb : B0.rgb.mul(mix(vec3(1, 1, 1), Bg.rgb.div(M2), FOTO_W.grob));
  const sw0: N = max(su, 1e-4), s1: N = v1.div(sw0).add(A0.a.sub(0.75).mul(FOTO_W.hk * 2)), s3: N = v2.div(sw0).add(B0.a.sub(0.75).mul(FOTO_W.hk * 2)), m: N = max(s1, s3).sub(FOTO_W.fuge);
  const g1: N = max(s1.sub(m), 0), g2: N = max(s3.sub(m), 0), gs: N = g1.add(g2).add(1e-5);
  const c0: N = A.mul(g1).add(B.mul(g2)).div(gs).mul(smoothstep(0.5, 0.95, max(g1, g2).div(gs)).mul(0.2).add(0.8));
  const L = vec3(0.2126, 0.7152, 0.0722), mn: N = M1.mul(g1).add(M2.mul(g2)).div(gs), lv: N = dot(vc, L).add(1e-4), lm: N = dot(mn, L);
  let c: N = c0.mul(mix(vec3(1, 1, 1), vc.div(lv).div(mn.div(lm)), 0.25));
  // Wegband wie in FOTO_GLSL
  const hb: N = max(wg.z, 0.05), pf: N = step(0.5, wg.w), wv: N = wg.y.div(hb.mul(WEG_W.quer)).add(0.5), wl: N = hb.mul(WEG_W.quer).mul(mix(float(WEG_W.laenge[0]), float(WEG_W.laenge[1]), pf));
  const W: N = texture(ft, vec2(wg.x.div(wl), clamp(wv, 0.002, 0.998))).depth(int(pf.add(7)));
  const wr: N = E ? float(0.75) : texture(ft, positionWorld.xz.mul(0.06).add(0.3)).depth(int(1)).a.mul(0.6).add(texture(ft, positionWorld.xz.mul(0.23)).depth(int(2)).a.mul(0.4)), wb: N = smoothstep(WEG_W.rand[0], WEG_W.rand[1], abs(wv.sub(0.5)).add(wr.sub(0.75).mul(0.32))).oneMinus().mul(step(0.05, wg.z)), swg: N = wb.add(W.a.sub(0.75).mul(1.2)), sb: N = wb.oneMinus().add(max(A0.a, B0.a).sub(0.75).mul(1.2)), mw: N = max(swg, sb).sub(0.22);
  const gw2: N = max(swg.sub(mw), 0), gb: N = max(sb.sub(mw), 0), ww: N = gw2.div(gw2.add(gb).add(1e-5));
  c = mix(c, W.rgb, ww).mul(smoothstep(0.15, 0.6, abs(ww.sub(0.5)).mul(2)).mul(0.18).add(0.82));
  bW = max(bW, ww);
  // Herbst: Laubdecke wie in FOTO_GLSL
  const ln: N = texture(ft, positionWorld.xz.mul(0.043).add(0.61)).depth(int(2)).a.mul(0.6).add(texture(ft, positionWorld.xz.mul(0.17).add(0.2)).depth(int(1)).a.mul(0.4));
  const L1: N = texture(ft, uv.mul(2.1)).depth(int(17)), L2: N = texture(ft, uv.mul(1.9).add(0.37)).depth(int(18)), L3: N = texture(ft, uv.mul(2.0).add(0.71)).depth(int(19));
  const ls1: N = smoothstep(0.62, 0.82, texture(ft, positionWorld.xz.mul(0.031)).depth(int(3)).a), ls2: N = smoothstep(0.66, 0.86, texture(ft, positionWorld.xz.mul(0.027).add(0.5)).depth(int(4)).a);
  const Lb: N = mix(mix(L1, L2, ls1), L3, ls2), auf: N = fw[0].add(fw[1]).add(fw[2]).add(fw[3]).add(fw[4]).div(sw0).add(ww);
  const lw: N = smoothstep(uHe.mul(-0.3).add(0.86), uHe.mul(-0.2).add(0.94), ln.add(Lb.a.sub(0.75).mul(0.6))).mul(clamp(auf, 0, 1)).mul(step(0.01, uHe)).mul(0.9);
  c = (E ? c : mix(c, Lb.rgb, lw)).mul(b1.w).mul(FOTO_W.hell); // niedrige Grafikstufe ohne Laubdecke
  c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))).mul(vec3(0.82, 0.93, 1.18)), uNacht.mul(0.55)).mul(uNacht.mul(ww).mul(-0.3).add(1)); // Nacht: schwächere, kühlere Farben, Straße dunkler
  // Winter: Schneedecke als Foto (nach jahreszeit eingesetzt)
  const Sd0: N = lage(float(12), uv.mul(0.8).add(0.3)), Sd: N = vec4(Sd0.rgb.mul(mix(vec3(1, 1, 1), texture(ft, ug.mul(0.1)).depth(int(16)).rgb.div(vec3(...BODEN_MITTEL[12])), 0.35)), Sd0.a), schnee: N = Sd.rgb.mul(1.25).mul(b1.w.mul(0.25).add(0.75)), schneeW: N = smoothstep(0.55, 0.95, normalWorld.y).mul(uWi).mul(0.95).mul(bW);
  // Lavarand glüht (wie in FOTO_GLSL): Anteil Lava/Kruste, heiße Stellen, flackernd
  const glut: N = select(i1.equal(15), g1, float(0)).add(select(i2.equal(15), g2, float(0))).add(select(i1.equal(14), g1, float(0)).add(select(i2.equal(14), g2, float(0))).mul(0.3)).div(gs).mul(bW);
  const fl: N = texture(ft, positionWorld.xz.mul(0.09).add(vec2(uZeit.mul(0.021), uZeit.mul(-0.017)))).depth(int(1)).a, zuck: N = sin(uZeit.mul(3.1).add(fl.mul(19))).mul(sin(uZeit.mul(1.7).add(positionWorld.x.mul(0.3)))).mul(0.2).add(0.8);
  const glutC: N = c.mul(smoothstep(0.03, 0.2, c.x.sub(c.z.mul(1.4)))).mul(glut).mul(smoothstep(0.62, 0.9, fl).mul(0.9).add(0.55)).mul(zuck).mul(2.2);
  return { c, w: bW, schnee, schneeW, glutC };
}

// ---------- Jahreszeit (wie JAHR_GLSL) ----------
const uFr = uniform(0).onFrameUpdate(() => JAHR_U.uFruehling.value), uHe = uniform(0).onFrameUpdate(() => JAHR_U.uHerbst.value), uWi = uniform(0).onFrameUpdate(() => JAHR_U.uWinter.value);
const jahreszeit = (c0: N, n: N): N => {
  const gruen = smoothstep(0, 0.05, c0.g.sub(max(c0.r, c0.b))), l = dot(c0, vec3(0.299, 0.587, 0.114));
  let c: N = mix(c0, c0.mul(vec3(1.08, 1.12, 0.78)).add(vec3(0.01, 0.015, 0)), gruen.mul(uFr));
  const herbst = mix(vec3(l.mul(1.7), l.mul(0.85), l.mul(0.22)), vec3(l.mul(1.25), l.mul(0.48), l.mul(0.12)), step(0.5, fract(c0.g.mul(37))));
  c = mix(c, herbst, gruen.mul(uHe).mul(0.7));
  c = mix(c, vec3(l).mul(vec3(0.82, 0.88, 0.92)), gruen.mul(uWi).mul(0.55));
  return mix(c, vec3(0.86, 0.9, 0.96), smoothstep(0.55, 0.95, n.y).mul(uWi).mul(0.88));
};

// ---------- Materialien ----------
const uSonne = uniform(LICHT_U.uSonne.value).onFrameUpdate(() => LICHT_U.uSonne.value), uSonneC = uniform(LICHT_U.uSonneC.value).onFrameUpdate(() => LICHT_U.uSonneC.value);
function licht(p: THREE.MeshStandardMaterialParameters, staerke = 1.7, maske?: THREE.Texture, schwelle = 0.5, durch = 0, wind: WindWerte | 0 = 0, _fade = false, boden = false, ueb = 0): THREE.Material {
  const m = new THREE.MeshStandardNodeMaterial(p as any);
  m.userData = { ...m.userData }; m.userData.fabrik = { p, a: [staerke, maske, schwelle, durch, wind, _fade, boden] };
  if (m.userData.laubDeck && p.map) { // wie in grafik.ts: Laub-Deckkraft mit der Texturstufe anheben
    const img = (p.map as THREE.Texture).image as { width?: number; height?: number } | undefined, lt: N = uv().mul(vec2(img?.width ?? 1024, img?.height ?? 1024));
    const ax: N = dFdx(lt), ay: N = dFdy(lt), lm: N = (dot(ax, ax) as N).max(dot(ay, ay));
    m.opacityNode = float(1).add((log2(lm).mul(0.5) as N).max(0).mul(LAUB_DECK));
  }
  if (boden && p.map) { // Bodenshader wie BODEN_GLSL in grafik.ts: Detailmuster nach Bodenart (aus der Vertexfarbe), drei Maßstäbe
    const vc: N = attribute('color', 'vec3'), sm = vc.x.add(vc.y).add(vc.z).add(1e-5), q = vc.y.sub(vc.x.add(vc.z).mul(0.5)).div(sm), wg = smoothstep(0.015, 0.17, q);
    const mx = max(vc.x, max(vc.y, vc.z)), mn = vc.x.min(vc.y).min(vc.z), sat = mx.sub(mn).div(mx.add(1e-5)), ws = wg.oneMinus().mul(smoothstep(0.30, 0.12, sat)), we = max(float(0), wg.oneMinus().sub(ws)), w3 = vec3(wg, we, ws);
    // wie BODEN_GLSL: zwei Maßstäbe in Sechseck-Kachelung, feine Lage, große Flecken färben Wiese und Weg
    const tex = p.map as THREE.Texture, bp = positionWorld.xz, r1: N = vec2(bp.x.mul(0.825).sub(bp.y.mul(0.565)), bp.x.mul(0.565).add(bp.y.mul(0.825)));
    const tn: N = texture(tex, bp.mul(0.45)), tm: N = texture(tex, r1.mul(0.12).add(0.3)), tf: N = texture(tex, r1.mul(1.37).add(vec2(0.4, 0.1)));
    const pat: N = mix(dot(tn.rgb, w3), dot(tm.rgb, w3), 0.4).add(dot(tf.rgb, w3).sub(0.5).mul(0.35));
    const k: N = vec3(clamp(pat.mul(0.78).add(0.3), 0, 2).mul(tm.a.mul(0.28).add(0.86)));
    m.map = null; m.colorNode = vec4(k, 1);
  }
  if (wind) { // Wind wie WIND_GLSL in grafik.ts: Fuß fest, nach oben stärker, eine gemeinsame langsame Welle (bei WebGPU ohne Instanzphase: alle schwanken im Gleichtakt)
    // Höhe am Modell (positionGeometry): positionNode wirkt erst nach dem Platzieren der Instanz
    const wh = pow(clamp(positionGeometry.y.mul(wind[1]), 0, 1), 1.6), wk = uv().y.mul(0.4).mul(step(uv().x, wind[2])).add(1), wt = uZeit.mul(0.9);
    const sx = sin(wt).mul(0.75).add(sin(wt.mul(2.1).add(1.3)).mul(0.25)), sz = cos(wt.mul(0.8).add(0.6)).mul(0.75).add(sin(wt.mul(1.7)).mul(0.25)), a = wh.mul(wk).mul(wind[0]);
    m.positionNode = positionLocal.add(vec3(sx.mul(a), 0, sz.mul(a)));
  }
  if (m.userData.morph) { // Geomorphing wie in grafik.ts; positionNode wirkt nach dem Platzieren der Instanz: Versatz mit Drehung (aDreh.x) und Größe (aDreh.yzw) in die Welt bringen
    const am: N = attribute('aMorph', 'vec4'), ad: N = attribute('aDreh', 'vec4'), mp: N = attribute('aMorphP', 'vec3'), mn: N = attribute('aMorphN', 'vec3');
    const k: N = uniform(MORPH_K.value).onFrameUpdate(() => MORPH_K.value), md = length(am.xyz.sub(cameraPosition)), mf: N = clamp(md.sub(am.w.mul(k.x)).div(am.w.mul(k.y.sub(k.x)).max(1e-3)), 0, 1);
    const cs: N = cos(ad.x), sn: N = sin(ad.x), rot = (v: N): N => vec3(cs.mul(v.x).add(sn.mul(v.z)), v.y, sn.negate().mul(v.x).add(cs.mul(v.z)));
    const dl: N = mp.sub(positionGeometry).mul(ad.yzw).mul(mf);
    m.positionNode = ((m.positionNode as N | null) ?? positionLocal).add(rot(dl));
    const nl: N = normalize(mix(normalGeometry, mn, mf).div(ad.yzw)); m.normalNode = normalize(cameraViewMatrix.mul(vec4(rot(nl), 0)).xyz);
    if (p.normalMap) { // Reliefkarte auf die gemorphte Normale legen (wie perturbNormal2Arb in three: Tangenten aus den Ableitungen von Lage und UV)
      const nb: N = m.normalNode, q0: N = dFdx(positionView), q1: N = dFdy(positionView), s0: N = dFdx(uv()), s1: N = dFdy(uv());
      const q1p: N = cross(q1, nb), q0p: N = cross(nb, q0), T: N = q1p.mul(s0.x).add(q0p.mul(s1.x)), B: N = q1p.mul(s0.y).add(q0p.mul(s1.y)), sk: N = inverseSqrt(max(dot(T, T), dot(B, B)).max(1e-12));
      const ns = p.normalScale ? p.normalScale.x : 1, tn: N = texture(p.normalMap, uv()).xyz.mul(2).sub(1).mul(vec3(ns, ns, 1));
      m.normalNode = normalize(T.mul(tn.x.mul(sk)).add(B.mul(tn.y.mul(sk))).add(nb.mul(tn.z)));
    }
  }
  if (m.userData.schrumpf) { // wie in grafik.ts: kleine Dinge schrumpfen in der Ferne (aInst = Mitte und Größe je Instanz)
    const ai: N = attribute('aInst', 'vec4'), dk = length(ai.xyz.sub(cameraPosition)), dc = ai.w.mul(uniform(SCHRUMPF_K.value).onFrameUpdate(() => SCHRUMPF_K.value)).min(uniform(SCHRUMPF_MAX.value).onFrameUpdate(() => SCHRUMPF_MAX.value).mul(+m.userData.schrumpf));
    const fuss: N = vec3(ai.x, ai.y.sub(ai.w.mul(0.4)), ai.z); // um den eigenen Fuß schrumpfen (positionNode wirkt nach dem Platzieren der Instanz, also in Weltkoordinaten)
    m.positionNode = fuss.add(((m.positionNode as N | null) ?? positionLocal).sub(fuss).mul(clamp(dc.sub(dk).div(dc.mul(0.35)), 0, 1)));
  }
  const okt = m.userData.okt as { nrm: THREE.Texture; g: [number, number, number, number]; z: [number, number] } | undefined;
  if (okt && p.map) { // Fernbild wie in grafik.ts: Fläche zur Kamera, vier nächste Ansichten mischen, gebackene Normalen
    const ap: N = attribute('aPos', 'vec4'), ao: N = attribute('aOkt', 'vec4'), G = okt.g, oc: N = ap.xyz, ov: N = normalize(cameraPosition.sub(oc)), orr: N = normalize(cross(vec3(0, 1, 0), ov)), ouu: N = cross(ov, orr);
    m.positionNode = oc.add(orr.mul(positionLocal.x).add(ouu.mul(positionLocal.y)).mul(ao.z.mul(ap.w)));
    const ocs: N = cos(ao.w), osn: N = sin(ao.w), ovm: N = vec3(ocs.mul(ov.x).sub(osn.mul(ov.z)), ov.y, osn.mul(ov.x).add(ocs.mul(ov.z)));
    const oaz0: N = atan(ovm.x, ovm.z), oaz: N = select(oaz0.lessThan(0), oaz0.add(6.2831853), oaz0), ofa: N = oaz.div(6.2831853).mul(G[0]);
    const ofe: N = clamp(asin(clamp(ovm.y, -1, 1)).sub(G[2]).div(G[3] - G[2]).mul(G[1] - 1), 0, G[1] - 1), oa0: N = floor(ofa), oe0: N = floor(ofe);
    const vA: N = varying(vec4(mod(oa0, G[0]), mod(oa0.add(1), G[0]), oe0, oe0.add(1).min(G[1] - 1))), vW: N = varying(vec2(ofa.sub(oa0), ofe.sub(oe0))), vB: N = varying(ao.xy), vR: N = varying(vec2(ocs, osn));
    const ot: N = clamp(uv(), 0.01, 0.99), Z = vec2(okt.z[0], okt.z[1]), tF = p.map as THREE.Texture;
    const pz = (a: N, e: N): N => vB.add(vec2(a, e).add(ot).mul(Z));
    const p00 = pz(vA.x, vA.z), p10 = pz(vA.y, vA.z), p01 = pz(vA.x, vA.w), p11 = pz(vA.y, vA.w);
    const w00: N = vW.x.oneMinus().mul(vW.y.oneMinus()), w10: N = vW.x.mul(vW.y.oneMinus()), w01: N = vW.x.oneMinus().mul(vW.y), w11: N = vW.x.mul(vW.y);
    const of: N = texture(tF, p00).mul(w00).add(texture(tF, p10).mul(w10)).add(texture(tF, p01).mul(w01)).add(texture(tF, p11).mul(w11));
    const on: N = texture(okt.nrm, p00).mul(w00).add(texture(okt.nrm, p10).mul(w10)).add(texture(okt.nrm, p01).mul(w01)).add(texture(okt.nrm, p11).mul(w11));
    const onm: N = normalize(on.xyz.div(max(on.a, 1e-3)).mul(2).sub(1).add(1e-4)), nW: N = vec3(vR.x.mul(onm.x).add(vR.y.mul(onm.z)), onm.y, vR.y.negate().mul(onm.x).add(vR.x.mul(onm.z)));
    const olt: N = uv().mul(Z).mul(vec2((tF.image as { width?: number })?.width ?? 2048, (tF.image as { height?: number })?.height ?? 2048)), oax: N = dFdx(olt), oay: N = dFdy(olt), olm: N = (dot(oax, oax) as N).max(dot(oay, oay));
    m.map = null; m.colorNode = vec4(of.rgb.div(max(of.a, 1e-3)), of.a.mul(float(1).add((log2(olm).mul(0.5) as N).max(0).mul(LAUB_DECK)))); m.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
  }
  const uiArt = m.userData.uebInst as number | undefined, uiV: N | null = uiArt ? (() => { const au: N = attribute('aUeb', 'vec2'), uf = clamp(uniform(0).onFrameUpdate(() => UHR.value).sub(au.x).div(UEB_DAUER), 0, 1); return select(au.y.greaterThan(0), uf, uf.oneMinus()); })() : null;
  // nach dem Zusammensetzen der Grundfarbe (Material, Ecken- und Instanzfarbe) die Jahreszeit anwenden
  const grund = (m as any).setupDiffuseColor.bind(m), foto = boden && BODEN_FOTO.tex ? fotoBoden(BODEN_FOTO.tex) : null;
  // Überblendung wie UEB_GLSL in grafik.ts: gegenläufiges Pixelmuster, Wert je Kanal
  const uebU = ueb ? uniform(1).onFrameUpdate(() => UEB_KANAELE[(ueb - 1) % 4].value) : null, uebAus = ueb > 4;
  (m as any).setupDiffuseColor = (b: unknown) => {
    if (uebU) { const d = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)); If(uebAus ? d.lessThan(uebU) : d.greaterThanEqual(uebU), () => { Discard(); }); }
    if (uiV) { const d = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)); If(uiArt === 1 ? d.greaterThanEqual(uiV) : d.lessThan(uiV), () => { Discard(); }); }
    grund(b); if (foto) diffuseColor.assign(vec4(mix(diffuseColor.rgb, foto.c, foto.w), diffuseColor.a));
    const jz = jahreszeit(diffuseColor.rgb, normalWorld), dz = smoothstep(90, 360, length(positionWorld.xz.sub(uBlick))); // Tiefenwirkung wie DUNST_GLSL (ab dem Blickpunkt)
    const jz2: N = foto ? mix(jz, foto.schnee, foto.schneeW) : jz, dunst: N = mix(jz2, mix(vec3(0.42, 0.5, 0.6), vec3(0.05, 0.06, 0.1), uNacht), dz.mul(0.34)); diffuseColor.assign(vec4(dunst, diffuseColor.a));
  };
  const lm = lichtWert();
  const nachts = diffuseColor.rgb.mul(uLichtFarbe).mul(lm.mul(lm)).mul(uNacht).mul(staerke);
  // Durchleuchten: Laub glüht, wenn man gegen die Sonne schaut (wie in licht() in grafik.ts)
  const rueck = pow(clamp(dot(normalize(cameraPosition.sub(positionWorld)).negate(), uSonne), 0, 1), 2.2);
  m.emissiveNode = durch > 0 ? nachts.add(diffuseColor.rgb.mul(uSonneC).mul(rueck).mul(durch)) : nachts;
  if (foto) m.emissiveNode = (m.emissiveNode as N).add(foto.glutC.mul(uNacht.mul(0.9).add(0.35))); // Lavarand glüht
  if (maske && schwelle < 0) { // Wald-Maske mit Überblendung wie in grafik.ts (WALD_MASKE)
    const mw = texture(maske, weltUV(positionWorld)).r, d = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189));
    const weg = mw.greaterThan(0.755).or(mw.greaterThan(0.505).and(d.lessThan(mw.sub(0.51).div(0.24)))).or(mw.greaterThan(0.255).and(mw.lessThanEqual(0.505)).and(d.greaterThanEqual(mw.sub(0.26).div(0.24))));
    m.opacityNode = select(weg, float(0), float(1)); m.alphaTest = Math.max(m.alphaTest, 0.5);
  } else if (maske) { m.opacityNode = select(texture(maske, weltUV(positionWorld)).r.greaterThan(schwelle), float(0), float(1)); m.alphaTest = 0.5; }
  return m;
}
function wasser(): THREE.Material {
  const m = new THREE.MeshBasicNodeMaterial({ fog: false, transparent: true, depthWrite: false });
  const W = WASSER_U;
  const uTief = uniform(W.uTief.value), uHell = uniform(W.uHell.value), uFunkeln = uniform(W.uFunkeln.value), tiefeA = attribute('aTiefe', 'float');
  // gleiche Rechnung wie wasserGL() in grafik.ts: vier Wellen mit analytischer Neigung, Kräuselung, Fresnel, Glanzlicht, Tiefenfarbe, Uferschaum
  m.colorNode = Fn(() => {
    const p = positionWorld.xz, t = uZeit;
    const tw = t.mul(2.4); // schnellere Wellenbewegung
    const grad = (q: N) => { const n = rausch(q); return vec2(rausch(q.add(vec2(0.08, 0))).sub(n), rausch(q.add(vec2(0, 0.08))).sub(n)).div(0.08); };
    const g = grad(p.mul(0.35).add(vec2(tw.mul(0.05), tw.mul(0.03)))).mul(0.35 * 1.2).add(grad(p.mul(0.9).add(vec2(tw.mul(-0.08), tw.mul(0.06))).add(3.1)).mul(0.9 * 0.8)).add(grad(p.mul(2.2).add(vec2(tw.mul(0.12), tw.mul(-0.1))).add(7.7)).mul(2.2 * 0.42)).add(grad(p.mul(5).add(vec2(tw.mul(-0.2), tw.mul(0.15))).add(1.9)).mul(5 * 0.2)).mul(0.22).toVar();
    const N = normalize(vec3(g.x.negate(), 1, g.y.negate())), V = normalize(cameraPosition.sub(positionWorld)), R = reflect(V.negate(), N);
    const fr = pow(clamp(dot(V, N), 0, 1).oneMinus(), 5).mul(0.98).add(0.02);
    const himmel = mix(uHell.mul(1.1).add(uFunkeln.mul(0.25)), uFunkeln.mul(0.6).add(vec3(0.35, 0.5, 0.7).mul(0.5).mul(uNacht.oneMinus())), clamp(R.y, 0, 1));
    const tiefe = clamp(tiefeA.mul(2.2), 0, 3);
    const flach = mix(uHell.mul(1.1), vec3(0.16, 0.26, 0.2), smoothstep(0, 0.8, tiefe).oneMinus().mul(0.45));
    const durch = exp(tiefeA.mul(-0.7)); // Durchsicht nach Beer-Lambert (gleiche Rechnung wie wasserGL)
    const c = mix(mix(flach, uTief.mul(durch.oneMinus().mul(-0.35).add(0.75)), smoothstep(0, 0.85, durch.oneMinus())), himmel, fr.mul(0.8)).toVar();
    const sd = clamp(dot(R, uSonne), 0, 1); c.addAssign(uSonneC.mul(pow(sd, 220).mul(6).add(pow(sd, 24).mul(0.4))));
    // Uferschaum wie in wasserGL(): stehender Saum und laufende Schaumkante, in Blasen aufgelöst
    const lap = sin(t.mul(1.1).add(rausch(p.mul(0.35)).mul(6.28))).mul(0.5).add(0.5);
    const kante = smoothstep(0.07, 0, abs(tiefeA.sub(lap.mul(0.11).add(0.025)).add(rausch(p.mul(2).add(t.mul(0.1))).sub(0.5).mul(0.05))));
    const saum = smoothstep(0.07, 0, tiefeA.add(rausch(p.mul(3).add(t.mul(0.15))).sub(0.5).mul(0.04)));
    const blasen = smoothstep(0.32, 0.72, rausch(p.mul(9).add(vec2(t.mul(0.2), t.mul(-0.15)))).mul(0.6).add(rausch(p.mul(23).sub(t.mul(0.4))).mul(0.4)));
    const sch = clamp(kante.mul(lap.mul(0.45).add(0.55)).add(saum.mul(0.8)).mul(blasen).mul(rausch(p.mul(1.3).add(t.mul(0.05))).mul(0.3).add(0.7)), 0, 1);
    c.assign(mix(c, vec3(0.92, 0.95, 0.92).mul(uNacht.oneMinus().mul(0.5).add(0.5)), sch.mul(0.85)));
    const lm = lichtWert(); c.addAssign(uLichtFarbe.mul(lm.mul(lm)).mul(uNacht).mul(0.35));
    const alpha = clamp(durch.oneMinus().mul(0.9).add(0.04).add(fr.mul(0.26)).add(sch.mul(0.45)), 0, 1);
    return vec4(c, alpha);
  })();
  return m;
}
function lava(): THREE.Material {
  const m = new THREE.MeshBasicNodeMaterial({ fog: false, transparent: true, depthWrite: false }), tiefeA = attribute('aTiefe', 'float');
  const zellen = Fn(([p, t]: N[]) => {
    const i = floor(p), f = fract(p), d1 = float(8).toVar(), d2 = float(8).toVar();
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      const g = vec2(x, y), o = sin(t.mul(0.35).add(h2(i.add(g)).mul(6.2831))).mul(0.4).add(0.5), d = length(g.add(o).sub(f)).toVar();
      If(d.lessThan(d1), () => { d2.assign(d1); d1.assign(d); }).ElseIf(d.lessThan(d2), () => { d2.assign(d); });
    }
    return d2.sub(d1);
  }).setLayout({ name: 'zellen', type: 'float', inputs: [{ name: 'p', type: 'vec2' }, { name: 't', type: 'float' }] });
  // gleiche Rechnung wie lavaGL() in grafik.ts: Strömung, Blasen, Risse, Kruste am Rand
  m.colorNode = Fn(() => {
    const t = uZeit, p = positionWorld.xz.mul(0.5);
    const fl = vec2(fbm(p.mul(0.5).add(vec2(t.mul(0.05), 0))), fbm(p.mul(0.5).add(vec2(3.7, t.mul(-0.04)))));
    const q = p.mul(0.9).add(fl.mul(1.6)).toVar();
    const riss = zellen(q.mul(1.3), t.mul(1.4)).toVar(), adern = fbm(q.mul(2.2).add(t.mul(0.2))).toVar();
    const see = smoothstep(0.5, 0.68, fbm(q.mul(0.7).add(vec2(t.mul(0.05), t.mul(-0.04)))));
    const hitze0 = max(max(smoothstep(0.42, 0.04, riss), see.mul(0.9)), smoothstep(0.64, 0.9, adern).mul(0.6));
    const bg = positionWorld.xz.div(2.4), bi = floor(bg), bf = fract(bg), bh = h2(bi), ph = fract(t.mul(bh.x.mul(0.2).add(0.16)).add(bh.y.mul(7)));
    const bc = h2(bi.add(7)).mul(0.4).add(0.3), bd = length(bf.sub(bc)), br = ph.mul(0.28).add(0.04);
    const blase = smoothstep(br, br.sub(0.05), bd).mul(smoothstep(br.sub(0.12), br.sub(0.04), bd)).mul(ph.mul(0.5).oneMinus()).add(smoothstep(0.14, 0, bd).mul(smoothstep(0.8, 0.94, ph)).mul(smoothstep(0.94, 1, ph).oneMinus()).mul(1.4));
    const hitze = clamp(max(hitze0, blase), 0, 1).mul(sin(t.mul(2.2).add(adern.mul(8)).add(p.x.mul(1.7))).mul(0.15).add(0.85)).mul(smoothstep(0.03, 0.8, tiefeA)).toVar();
    const kruste = mix(vec3(0.07, 0.02, 0.015), vec3(0.22, 0.05, 0.02), fbm(q.mul(4))).add(vec3(0.35, 0.06, 0).mul(smoothstep(0.7, 0.2, riss)).mul(0.6).mul(smoothstep(0.1, 0.7, tiefeA)));
    const glut = mix(vec3(0.75, 0.1, 0.02), vec3(1, 0.38, 0.05), smoothstep(0.25, 0.65, hitze)).toVar();
    glut.assign(mix(glut, vec3(1, 0.72, 0.22), smoothstep(0.72, 0.95, hitze)));
    glut.assign(mix(glut, vec3(1, 0.95, 0.75), smoothstep(0.97, 1, hitze)));
    const c = mix(kruste.mul(1.4), glut.mul(1.7), smoothstep(0.12, 0.45, hitze)).add(vec3(0.15, 0.03, 0).mul(smoothstep(0.1, 0.6, tiefeA)));
    return vec4(c, smoothstep(0.02, 0.3, tiefeA));
  })();
  return m;
}
function dampf(lage: number): THREE.Material {
  const m = new THREE.MeshBasicNodeMaterial({ fog: false, transparent: true, depthWrite: false }), tiefeA = attribute('aTiefe', 'float');
  m.colorNode = Fn(() => {
    const t = uZeit, p = positionWorld.xz.mul(0.3).add(vec2(t.mul(0.04), t.mul(0.03))).add(lage * 5);
    const w = vec2(fbm3(p.add(vec2(0, t.mul(-0.12)))), fbm3(p.add(vec2(4, t.mul(0.1)))));
    const n = fbm3(p.mul(1.3).add(w.mul(1.5)).add(vec2(0, t.mul(-0.2))));
    const a = smoothstep(0.38, 0.78, n).mul(smoothstep(-0.2, 0.5, tiefeA)).mul(0.3 * (1 - lage * 0.4));
    return vec4(mix(vec3(0.62, 0.58, 0.56), vec3(1, 0.6, 0.3), 0.3 * (1 - lage)), a);
  })();
  return m;
}
function himmel(u: { uTop: { value: THREE.Color }; uBot: { value: THREE.Color }; uFog: { value: THREE.Color } }): THREE.Material {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  const top = uniform(u.uTop.value), bot = uniform(u.uBot.value), fog = uniform(u.uFog.value);
  const h = normalize(positionLocal).y;
  m.colorNode = select(h.greaterThan(0), mix(bot, top, smoothstep(0, 0.55, h)), mix(bot, fog, smoothstep(0, 0.25, h.negate())));
  return m;
}
function nebel(u: NebelU, lage: number, zahl: number): THREE.Material {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  const farbe = uniform(u.uFarbe.value), dichte = uniform(0).onFrameUpdate(() => u.uDichte.value), dunstU = uniform(0).onFrameUpdate(() => u.uDunst.value);
  const land = varying(attribute('aLand', 'float'));
  const gross = varying(fbm(positionWorld.xz.mul(0.0065).add(vec2(uZeit.mul(0.006), uZeit.mul(-0.004)))));
  m.colorNode = Fn(() => {
    const n = float(0).toVar(), a = float(0).toVar();
    If(land.lessThan(0.01), () => { Discard(); });
    const frei = smoothstep(0.2, 0.8, texture(u.uMaske.value, weltUV(positionWorld)).r);
    If(frei.greaterThan(0.995).and(dunstU.lessThan(0.01)), () => { Discard(); });
    const p = positionWorld.xz.mul(0.03).add(vec2(uZeit.mul(0.012 * (1 + lage * 0.3)), uZeit.mul(0.007))).add(lage * 3.7);
    n.assign(fbm3(p));
    const wechsel = mix(0.4, 1.25, smoothstep(0.32, 0.72, gross)).mul(sin(uZeit.mul(0.21).add(gross.mul(9))).mul(0.12).add(0.88));
    const dunst = frei.mul(dunstU).mul(smoothstep(0.38, 0.72, gross)).mul(n.mul(0.8).add(0.6));
    const a0 = dichte.mul(n.mul(0.9).add(0.45)).mul(wechsel).mul(frei.oneMinus().add(dunst)).mul(land).mul(1 - lage * 0.06);
    a.assign(pow(clamp(a0, 0, 0.98).oneMinus(), zahl).oneMinus());
    If(a.lessThan(0.01), () => { Discard(); });
    return vec4(farbe.mul(n.mul(0.18).add(0.9)), a);
  })();
  return m;
}
function wegLeuchten(u: { uZeit: { value: number }; uStaerke: { value: number } }): THREE.Material {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const st = uniform(0).onFrameUpdate(() => u.uStaerke.value), ph = attribute('aPhase', 'float');
  m.colorNode = vec3(1.6, 0.72, 0.4);
  m.opacityNode = smoothstep(0.3, 1, sin(ph.mul(0.9).sub(uZeit.mul(5))).mul(0.5).add(0.5)).mul(st);
  return m;
}
function kegel(): THREE.Material {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  m.colorNode = vec3(1, 0.9, 0.65);
  m.opacityNode = clamp(positionLocal.z, 0, 1).oneMinus().mul(0.05);
  return m;
}

// ---------- Nachbearbeitung ----------
class NachbearbeitungGPU implements Post {
  private pipe: THREE.RenderPipeline; private bl: any;
  private uStaerke = uniform(0.5); private uTint = uniform(new THREE.Color('#ffd9a8'));
  constructor(private renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera, private tiltWert: number) {
    this.uStaerke.value = tiltWert;
    const szene = pass(scene, camera, { samples: 4 } as never), farbe = szene.getTextureNode('output');
    this.bl = bloom(farbe, 0.3, 0.75, 0.85);
    const st = this.uStaerke;
    const tiltR = (q: N) => smoothstep(0.36, 1, abs(q.y.sub(0.5)).mul(2)).mul(st).mul(screenSize.y).div(330);
    const blur = (tex: N, q: N, schritt: N) => {
      const c = vec3(0).toVar(); let ws = 0;
      for (let i = -4; i <= 4; i++) { const w = Math.exp(-(i * i) / 6); c.addAssign(tex.sample(q.add(schritt.mul(i))).rgb.mul(w)); ws += w; }
      return c.div(ws);
    };
    const summe = convertToTexture(vec4(farbe.rgb.add(this.bl.rgb), 1));
    const waag = convertToTexture(Fn(() => { const q = uv(), r = tiltR(q); return vec4(select(r.lessThan(0.05), summe.sample(q).rgb, blur(summe, q, vec2(r, 0).div(screenSize))), 1); })());
    const tint = this.uTint;
    this.pipe = new THREE.RenderPipeline(renderer, Fn(() => {
      const q = uv(), r = tiltR(q);
      const c = vec3(select(r.lessThan(0.05), waag.sample(q).rgb, blur(waag, q, vec2(0, r).div(screenSize)))).toVar();
      c.assign(pow(max(c, 0).div(0.18), vec3(1.04)).mul(0.18).add(vec3(0.016, 0.018, 0.026))); // sanfter Kontrast, Aufheller in den Tiefen
      const l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c.assign(mix(c, c.mul(tint), smoothstep(0.3, 1, l).mul(0.35)));
      c.assign(mix(c, c.mul(vec3(0.78, 0.92, 1.16)), smoothstep(0, 0.45, l).oneMinus().mul(0.5)));
      c.assign(mix(vec3(l), c, 0.96));
      const d = q.sub(0.5); c.mulAssign(dot(d, d).mul(-0.85).add(1));
      return vec4(max(c, 0), 1);
    })());
  }
  set tilt(an: boolean) { this.uStaerke.value = an ? this.tiltWert : 0; }
  groesse(): void { /* Knoten folgen der Leinwand selbst */ }
  setze(b: Beleuchtung): void { this.bl.strength.value = b.werte.bloom; this.uTint.value.copy(b.werte.tint); this.renderer.toneMappingExposure = b.werte.exp; }
  render(): void { this.pipe.render(); }
}

/** WebGPU-Zeichner anlegen und alle Materialien umstellen; null, wenn das Gerät es nicht kann */
export async function webgpuRenderer(canvas: HTMLCanvasElement, ueberWebGL = false, beiVerlust?: () => void): Promise<any> {
  const r = new THREE.WebGPURenderer({ canvas, antialias: true, powerPreference: 'high-performance', forceWebGL: ueberWebGL });
  if (beiVerlust) r.onDeviceLost = (info: unknown) => { console.error('WebGPU-Gerät verloren', info); beiVerlust(); };
  await r.init();
  if (!ueberWebGL && !(r.backend as any).isWebGPUBackend) { r.dispose(); return null; }
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
  Object.assign(FABRIK, {
    gpu: true, licht, wasser, lava, dampf, himmel, nebel, wegLeuchten, kegel,
    post: (_r: unknown, scene: THREE.Scene, camera: THREE.Camera, tilt: number) => new NachbearbeitungGPU(r, scene, camera, tilt)
  });
  materialienNeu();
  return r;
}
void exp; void step;
