// T0-2: sedler valideres felt for felt i worker/app.ts (SPEC 2.1).
import { describe, expect, test } from 'vitest';
import { validerElement } from '../../worker/app';
import type { Element } from '../../worker/ramme/protokol';

const seddel = (over: Record<string, unknown> = {}): Element =>
  ({ type: 'seddel', x: 10, y: -20, b: 160, h: 120, tekst: 'Hej', farve: 'gul', ...over }) as Element;

describe('T0-2 seddel med tekst, position og farve', () => {
  test('T0-2: en gyldig seddel godtages i alle farver', () => {
    for (const farve of ['gul', 'roed', 'groen', 'blaa', 'lilla']) expect(validerElement(seddel({ farve }))).toBe(true);
    expect(validerElement(seddel({ tekst: '' }))).toBe(true);
    expect(validerElement(seddel({ tekst: 'x'.repeat(2000) }))).toBe(true);
    expect(validerElement(seddel({ tekst: '<img src=x onerror=alert(1)>' }))).toBe(true);
  });

  test('T0-2: en flyttet seddel (nye koordinater) godtages', () => {
    expect(validerElement(seddel({ x: 999_999, y: -999_999 }))).toBe(true);
    expect(validerElement(seddel({ x: 0.5, y: 12.25 }))).toBe(true);
  });

  test('T0-2: ugyldige sedler afvises', () => {
    expect(validerElement(seddel({ tekst: 'x'.repeat(2001) }))).toBe(false);
    expect(validerElement(seddel({ tekst: 42 }))).toBe(false);
    expect(validerElement(seddel({ farve: 'rod' }))).toBe(false);
    expect(validerElement(seddel({ x: Number.NaN }))).toBe(false);
    expect(validerElement(seddel({ y: 2_000_000 }))).toBe(false);
    expect(validerElement(seddel({ x: '10' }))).toBe(false);
    expect(validerElement(seddel({ b: 10 }))).toBe(false);
    expect(validerElement(seddel({ h: 5000 }))).toBe(false);
    expect(validerElement(seddel({ html: '<b>x</b>' }))).toBe(false);
    const { farve: _f, ...udenFarve } = seddel() as Record<string, unknown>;
    expect(validerElement(udenFarve as Element)).toBe(false);
  });

  test('T0-2: ukendte elementtyper afvises', () => {
    expect(validerElement({ type: 'billede', x: 0, y: 0, b: 100, h: 100, src: 'data:image/png;base64,' })).toBe(false);
    expect(validerElement({})).toBe(false);
  });
});
