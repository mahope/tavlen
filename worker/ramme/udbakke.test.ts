// Klientens udbakke (klasse B): drosling under rummets rate limit og fletning ved genforbindelse.
import { describe, expect, it } from 'vitest';
import { RATE_MAX_BESKEDER, RATE_VINDUE_MS } from './graenser';
import { RateLimit } from './protokol';
import { KLIENT_MAX_MARKOERER_PR_VINDUE, KLIENT_MAX_PR_VINDUE, Udbakke } from './udbakke';

type El = { x: number };

describe('Udbakke', () => {
  it('holder sig under rummets rate limit, også når 200 elementer deles på én gang', () => {
    const u = new Udbakke<El>();
    for (let i = 0; i < 200; i++) u.saet(`e${i}`, { x: i });
    const rum = new RateLimit(RATE_MAX_BESKEDER, RATE_VINDUE_MS);
    const modtaget = new Set<string>();
    let nu = 1_000;
    for (let runde = 0; runde < 100 && u.stoerrelse; runde++) {
      const { beskeder, ventMs } = u.tag(nu);
      for (const b of beskeder) {
        // Rummet ser beskederne lidt senere og tættere sammen; de skal stadig igennem.
        expect(rum.tael(nu + 5)).toBe(true);
        if (b.t === 'saet') modtaget.add(b.id);
      }
      expect(beskeder.length).toBeLessThanOrEqual(KLIENT_MAX_PR_VINDUE);
      if (ventMs === null) break;
      nu += ventMs;
    }
    expect(modtaget.size).toBe(200);
    expect(u.stoerrelse).toBe(0);
  });

  it('samler træk til én besked pr. element', () => {
    const u = new Udbakke<El>();
    for (let i = 0; i < 120; i++) u.saet('seddel', { x: i });
    const { beskeder, ventMs } = u.tag(0);
    expect(beskeder).toEqual([{ t: 'saet', id: 'seddel', el: { x: 119 } }]);
    expect(ventMs).toBeNull();
  });

  it('fletter ventende ændringer oven på et nyt snapshot', () => {
    const u = new Udbakke<El>();
    u.saet('a', { x: 2 });
    u.slet('b');
    u.saet('ny', { x: 9 });
    expect(u.flet({ a: { x: 1 }, b: { x: 1 }, c: { x: 1 } })).toEqual({ a: { x: 2 }, c: { x: 1 }, ny: { x: 9 } });
    // Fletningen tømmer ikke udbakken: ændringerne skal stadig sendes.
    expect(u.stoerrelse).toBe(3);
  });

  it('lægger usendte beskeder tilbage uden at overskrive nyere ændringer', () => {
    const u = new Udbakke<El>();
    u.saet('a', { x: 1 });
    u.saet('b', { x: 1 });
    const { beskeder } = u.tag(0);
    u.saet('a', { x: 2 });
    u.tilbage(beskeder);
    expect(u.flet({})).toEqual({ a: { x: 2 }, b: { x: 1 } });
  });

  it('giver markører højst en del af loftet', () => {
    const u = new Udbakke<El>();
    let ok = 0;
    for (let i = 0; i < 100; i++) if (u.markoer(i)) ok++;
    expect(ok).toBe(KLIENT_MAX_MARKOERER_PR_VINDUE);
    for (let i = 0; i < 100; i++) u.saet(`e${i}`, { x: i });
    expect(u.tag(100).beskeder.length).toBe(KLIENT_MAX_PR_VINDUE - KLIENT_MAX_MARKOERER_PR_VINDUE);
  });
});
