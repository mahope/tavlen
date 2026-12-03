// T0-3: pile gemmer kun fra/til og tegnes ud fra sedlernes aktuelle position.
import { describe, expect, test } from 'vitest';
import { validerElement } from '../../worker/app';
import { pilEnder, type Boks, type Punkt } from '../../src/tool/geometri';

const TOL = 0.5;
function iBoks(p: Punkt, b: Boks): boolean {
  return p.x >= b.x - TOL && p.x <= b.x + b.b + TOL && p.y >= b.y - TOL && p.y <= b.y + b.h + TOL;
}

describe('T0-3 pil mellem to sedler', () => {
  test('T0-3: en pil med fra og til godtages, uden koordinater', () => {
    expect(validerElement({ type: 'pil', fra: 'seddel_a', til: 'seddel-b' })).toBe(true);
  });

  test('T0-3: ugyldige pile afvises', () => {
    expect(validerElement({ type: 'pil', fra: 'a', til: 'a' })).toBe(false);
    expect(validerElement({ type: 'pil', fra: 'a', til: '' })).toBe(false);
    expect(validerElement({ type: 'pil', fra: 'a b', til: 'c' })).toBe(false);
    expect(validerElement({ type: 'pil', fra: 'a', til: 7 })).toBe(false);
    expect(validerElement({ type: 'pil', fra: 'a', til: 'b', x1: 0 })).toBe(false);
    expect(validerElement({ type: 'pil', fra: 'a' })).toBe(false);
  });

  test('T0-3: pilens ender ligger på de to sedler', () => {
    const a: Boks = { x: 0, y: 0, b: 160, h: 120 };
    const b: Boks = { x: 400, y: 300, b: 160, h: 120 };
    const { fra, til } = pilEnder(a, b);
    expect(iBoks(fra, a)).toBe(true);
    expect(iBoks(til, b)).toBe(true);
    expect(fra.x).toBeLessThan(til.x);
    expect(fra.y).toBeLessThan(til.y);
  });

  test('T0-3: pilen følger med, når en seddel flyttes', () => {
    const a: Boks = { x: 0, y: 0, b: 160, h: 120 };
    const b: Boks = { x: 400, y: 0, b: 160, h: 120 };
    const foer = pilEnder(a, b);
    const flyttet: Boks = { ...a, x: -300, y: 500 };
    const efter = pilEnder(flyttet, b);
    expect(iBoks(efter.fra, flyttet)).toBe(true);
    expect(iBoks(efter.til, b)).toBe(true);
    expect(efter.fra).not.toEqual(foer.fra);
    // Til-enden flytter sig på kanten mod den flyttede seddel, men bliver på b.
    const b2: Boks = { ...b, x: 1200, y: -800 };
    const efter2 = pilEnder(a, b2);
    expect(iBoks(efter2.til, b2)).toBe(true);
    expect(iBoks(efter2.fra, a)).toBe(true);
  });
});
