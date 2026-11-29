import { setzeSeed, spalte, deko, orte, B, RISS, seedAusCode, neuerWeltcode, rng } from '../src/index.ts';
let fehler = 0;
const pruefe = (ok: boolean, text: string) => { if (!ok) { fehler++; console.error('FEHLER:', text); } else console.log('ok –', text); };

setzeSeed(seedAusCode('NEBELKRAKE-4127'));
const a = JSON.stringify([spalte(10, 20), spalte(-200, 133), deko(37, -80), orte().length]);
setzeSeed(seedAusCode('FROSTWOLF-1000'));
const b = JSON.stringify([spalte(10, 20), spalte(-200, 133), deko(37, -80), orte().length]);
setzeSeed(seedAusCode('nebelkrake 4127'));
const c = JSON.stringify([spalte(10, 20), spalte(-200, 133), deko(37, -80), orte().length]);
pruefe(a === c, 'gleicher Weltcode ergibt gleiche Welt (auch klein geschrieben)');
pruefe(a !== b, 'anderer Weltcode ergibt andere Welt');
pruefe(!!spalte(B.x, B.z) && spalte(B.x, B.z)!.h === 6, 'Feste steht auf ebenem Grund');
pruefe(!!spalte(RISS.x, RISS.z), 'Riss liegt auf Land');
pruefe(spalte(600, 600) === null, 'außerhalb der Welt ist nichts');
pruefe(/^[A-ZÄÖÜ]+-\d{4}$/.test(neuerWeltcode(rng(3))), 'Weltcode ist lesbar');
if (fehler) process.exit(1);

// Regel: Lava und Wasser grenzen nie aneinander (mindestens 4 Blöcke Land dazwischen)
{
  const { spalte, B: BB } = await import('../src/index.ts');
  let lavaNahWasser = 0, lavaZahl = 0;
  for (let x = -480; x <= 480; x += 2) for (let z = -480; z <= 480; z += 2) {
    const s = spalte(x, z); if (!s || s.a !== 'l') continue; lavaZahl++;
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) { const q = spalte(x + dx, z + dz); if (q && q.a === 'w') { lavaNahWasser++; dx = dz = 99; } }
  }
  void BB;
  if (lavaNahWasser) { console.error(`FEHLER: ${lavaNahWasser} Lavafelder liegen näher als 4 Blöcke an Wasser`); process.exit(1); }
  console.log(`ok – Lava und Wasser getrennt (${lavaZahl} Lavafelder geprüft)`);
}
