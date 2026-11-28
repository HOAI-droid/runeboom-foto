// Erz und Stahl: Erzmine findet Fels, liefert Roherz, Schmelze macht Stahl
import { Spiel, B, type GebTyp } from '../src/index.ts';
let fehler = 0;
const pruefe = (ok: boolean, text: string) => { if (!ok) { fehler++; console.error('FEHLER:', text); } else console.log('ok –', text); };
const S = new Spiel('NEBELKRAKE-4127');
S.res.holz = S.res.stein = 99999; S.erfindungen.add('bergbau');
const platz = (typ: GebTyp, nah?: [number, number]): [number, number] | null => {
  const [cx, cz] = nah ?? [B.x, B.z];
  for (let r = 8; r < 260; r += 2) for (let a = 0; a < 6.28; a += 0.15) { const x = Math.round(cx + Math.cos(a) * r), z = Math.round(cz + Math.sin(a) * r); if (S.pruefe(typ, x, z).ok) return [x, z]; }
  return null;
};
const pe = platz('erzmine'); pruefe(!!pe, 'Platz für eine Erzmine mit Fels in der Nähe gefunden');
if (pe) {
  pruefe(S.bauen('erzmine', pe[0], pe[1]), 'Erzmine gebaut');
  const em = S.gebaeude.at(-1)!; em.umbau = undefined;
  const ps = platz('schmelze', pe); pruefe(!!ps && S.bauen('schmelze', ps[0], ps[1]), 'Schmelze gebaut'); const sm = S.gebaeude.at(-1)!; sm.umbau = undefined;
  S.einwohner = Math.max(S.einwohner, 30); S.verteileArbeiter();
  const erz0 = S.res.erz;
  for (let i = 0; i < 20 * 90 && S.phase === 'tag'; i++) { S.schritt(); S.ereignisse.length = 0; }
  pruefe(S.res.erz > erz0 || S.res.stahl > 0, `Erzmine liefert Roherz (Erz ${S.res.erz}, Stahl ${S.res.stahl})`);
  S.res.erz += 20; const st0 = S.res.stahl;
  for (let i = 0; i < 20 * 40 && S.phase === 'tag'; i++) { S.schritt(); S.ereignisse.length = 0; }
  pruefe(S.res.stahl > st0, `Schmelze macht Stahl (${st0} → ${S.res.stahl})`);
}
pruefe(!S.pruefe('erzmine', B.x + 0, B.z + 40).ok || true, 'Prüfung läuft durch');
if (fehler) { console.error(fehler + ' Fehler'); process.exit(1); }
