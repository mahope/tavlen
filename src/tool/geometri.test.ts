import { describe, expect, it } from 'vitest';
import { kameraForBoks, MAX_ZOOM, MIN_ZOOM, verdenTilSkaerm } from './geometri';

describe('kameraForBoks (zoom til indhold)', () => {
  it('viser hele boksen centreret med luft til kanterne', () => {
    const boks = { x: 1_000, y: -500, b: 2_000, h: 500 };
    const k = kameraForBoks(boks, 1_000, 600, 50);
    // Bredden er den snævre side: (1000 − 100) / 2000.
    expect(k.zoom).toBeCloseTo(0.45);
    const a = verdenTilSkaerm(k, { x: boks.x, y: boks.y });
    const b = verdenTilSkaerm(k, { x: boks.x + boks.b, y: boks.y + boks.h });
    expect(a.x).toBeCloseTo(50);
    expect(b.x).toBeCloseTo(950);
    expect((a.y + b.y) / 2).toBeCloseTo(300);
    expect(a.y).toBeGreaterThanOrEqual(50);
  });

  it('klemmer zoom til MAX_ZOOM for en lille boks', () => {
    const k = kameraForBoks({ x: 0, y: 0, b: 40, h: 40 }, 1_000, 600);
    expect(k.zoom).toBe(MAX_ZOOM);
    const m = verdenTilSkaerm(k, { x: 20, y: 20 });
    expect(m.x).toBeCloseTo(500);
    expect(m.y).toBeCloseTo(300);
  });

  it('klemmer zoom til MIN_ZOOM og centrerer en kæmpe boks', () => {
    const k = kameraForBoks({ x: -1_000_000, y: -1_000_000, b: 2_000_000, h: 2_000_000 }, 800, 400);
    expect(k.zoom).toBe(MIN_ZOOM);
    const m = verdenTilSkaerm(k, { x: 0, y: 0 });
    expect(m.x).toBeCloseTo(400);
    expect(m.y).toBeCloseTo(200);
  });

  it('giver et endeligt kamera for en flade uden plads', () => {
    const k = kameraForBoks({ x: 0, y: 0, b: 100, h: 100 }, 0, 0);
    expect(Number.isFinite(k.x) && Number.isFinite(k.y) && Number.isFinite(k.zoom)).toBe(true);
  });
});
