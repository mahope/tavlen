// T0-7: PNG-eksporten dækker hele tavlen, også det, der ikke er på skærmen.
import { describe, expect, test } from 'vitest';
import type { Element } from '../../worker/ramme/protokol';
import { tavlensGraenser, type Boks } from '../../src/tool/geometri';

function rummer(ydre: Boks, x: number, y: number) {
  expect(x).toBeGreaterThanOrEqual(ydre.x - 1e-9);
  expect(y).toBeGreaterThanOrEqual(ydre.y - 1e-9);
  expect(x).toBeLessThanOrEqual(ydre.x + ydre.b + 1e-9);
  expect(y).toBeLessThanOrEqual(ydre.y + ydre.h + 1e-9);
}

describe('T0-7 hent hele tavlen som PNG', () => {
  test('T0-7: en tom tavle har ingen grænser', () => {
    expect(tavlensGraenser({})).toBeNull();
    expect(tavlensGraenser({ p: { type: 'pil', fra: 'a', til: 'b' } })).toBeNull();
  });

  test('T0-7: grænserne rummer alle sedler, også langt fra hinanden', () => {
    const el: Record<string, Element> = {
      a: { type: 'seddel', x: -5000, y: 200, b: 160, h: 120, tekst: 'langt til venstre', farve: 'gul' },
      b: { type: 'seddel', x: 8000, y: -3000, b: 200, h: 150, tekst: 'langt oppe', farve: 'blaa' },
      p: { type: 'pil', fra: 'a', til: 'b' },
    };
    const g = tavlensGraenser(el);
    expect(g).not.toBeNull();
    if (!g) return;
    rummer(g, -5000, 200);
    rummer(g, -5000 + 160, 200 + 120);
    rummer(g, 8000, -3000);
    rummer(g, 8200, -2850);
    // Ikke meget større end nødvendigt (en margin er fin).
    expect(g.b).toBeLessThan(13_200 + 2000);
    expect(g.h).toBeLessThan(3_320 + 2000);
  });

  test('T0-7: rammer og streger tæller med', () => {
    const el: Record<string, Element> = {
      r: { type: 'ramme', x: 0, y: 0, b: 400, h: 300, titel: 'Gruppe' },
      s: { type: 'streg', punkter: [1000, 1000, 1200, 1500, -300, 50], farve: 'sort', tykkelse: 4 },
    };
    const g = tavlensGraenser(el);
    expect(g).not.toBeNull();
    if (!g) return;
    rummer(g, 0, 0);
    rummer(g, 400, 300);
    rummer(g, 1200, 1500);
    rummer(g, -300, 50);
  });
});
