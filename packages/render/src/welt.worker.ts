/// <reference lib="webworker" />
import { setzeSeed, setzeHoehe, hoehenLeeren } from '@runeboom/core';
import { bauChunk, uebersicht } from './chunk.ts';

/** Hintergrund-Rechner: baut Kacheln und die Übersicht, ohne das Bild ruckeln zu lassen. */
const ich = self as unknown as DedicatedWorkerGlobalScope;
ich.onmessage = (e: MessageEvent) => {
  const m = e.data;
  if (m.art === 'seed') { setzeSeed(m.seed); return; }
  if (m.art === 'chunk') {
    hoehenLeeren(); for (const [x, z, h] of m.hoehen || []) setzeHoehe(x, z, h);
    const r = bauChunk(m.cx, m.cz, m.aend || [], m.stufe ?? 3, m.pfade || [], m.bauten || [], m.strassen || [], m.teile ?? 'alles'); const tr: ArrayBuffer[] = [];
    for (const set of [r.grob, r.fein]) for (const b of set) if (b) tr.push(b.p.buffer as ArrayBuffer, b.n.buffer as ArrayBuffer, b.c.buffer as ArrayBuffer, b.i.buffer as ArrayBuffer);
    if (r.boden) tr.push(r.boden.p.buffer as ArrayBuffer, r.boden.n.buffer as ArrayBuffer, r.boden.c.buffer as ArrayBuffer, r.boden.i.buffer as ArrayBuffer, r.boden.uv.buffer as ArrayBuffer); if (r.boden?.b1) tr.push(r.boden.b1.buffer as ArrayBuffer, r.boden.b2!.buffer as ArrayBuffer, r.boden.weg!.buffer as ArrayBuffer, r.boden.b3!.buffer as ArrayBuffer, r.boden.b4!.buffer as ArrayBuffer, r.boden.b5!.buffer as ArrayBuffer);
    tr.push(r.wasser.buffer as ArrayBuffer, r.lava.buffer as ArrayBuffer, r.natur.buffer as ArrayBuffer);
    ich.postMessage({ art: 'chunk', cx: m.cx, cz: m.cz, gen: m.gen, stufe: m.stufe ?? 3, r }, tr);
  }
  if (m.art === 'natur') { // Welt-Bewuchs: nur die Instanzlisten mehrerer Kacheln (bewuchs.ts)
    const teil: { cx: number; cz: number; natur: Float32Array }[] = [];
    for (const t of m.teil) {
      hoehenLeeren(); for (const [x, z, h] of t.hoehen || []) setzeHoehe(x, z, h);
      teil.push({ cx: t.cx, cz: t.cz, natur: bauChunk(t.cx, t.cz, t.aend || [], 3, t.pfade || [], t.bauten || [], t.strassen || [], 'natur').natur });
    }
    ich.postMessage({ art: 'natur', gen: m.gen, teil }, teil.map((e) => e.natur.buffer as ArrayBuffer));
  }
  if (m.art === 'uebersicht') {
    const u = uebersicht();
    ich.postMessage({ art: 'uebersicht', gen: m.gen, u }, [u.p.buffer, u.n.buffer, u.uv.buffer, u.c.buffer, u.i.buffer, u.dekoListe.buffer] as ArrayBuffer[]);
  }
};
