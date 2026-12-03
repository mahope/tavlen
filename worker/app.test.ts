import { describe, expect, it } from 'vitest';
import { validerElement } from './app';
import type { Element } from './ramme/protokol';

const ramme = (o: Record<string, unknown> = {}) => ({ type: 'ramme', x: 0, y: 0, b: 400, h: 300, titel: 'Gruppe', ...o }) as Element;
const streg = (o: Record<string, unknown> = {}) => ({ type: 'streg', punkter: [0, 0, 10, 10], farve: 'sort', tykkelse: 4, ...o }) as Element;

describe('validerElement', () => {
  it('rammer', () => {
    expect(validerElement(ramme())).toBe(true);
    expect(validerElement(ramme({ titel: '' }))).toBe(true);
    expect(validerElement(ramme({ b: 20_000, h: 40 }))).toBe(true);
    expect(validerElement(ramme({ b: 20_001 }))).toBe(false);
    expect(validerElement(ramme({ titel: 'x'.repeat(201) }))).toBe(false);
    expect(validerElement(ramme({ x: Infinity }))).toBe(false);
    expect(validerElement(ramme({ farve: 'gul' }))).toBe(false);
  });
  it('streger', () => {
    expect(validerElement(streg())).toBe(true);
    expect(validerElement(streg({ punkter: [1, 2] }))).toBe(true);
    expect(validerElement(streg({ punkter: new Array(4000).fill(1) }))).toBe(true);
    expect(validerElement(streg({ punkter: new Array(4002).fill(1) }))).toBe(false);
    expect(validerElement(streg({ punkter: [1, 2, 3] }))).toBe(false);
    expect(validerElement(streg({ punkter: [] }))).toBe(false);
    expect(validerElement(streg({ punkter: [1, '2'] }))).toBe(false);
    expect(validerElement(streg({ punkter: [1, 2_000_000] }))).toBe(false);
    expect(validerElement(streg({ farve: 'gul' }))).toBe(false);
    expect(validerElement(streg({ tykkelse: 3 }))).toBe(false);
    expect(validerElement(streg({ punkter: 'abc' }))).toBe(false);
  });
  it('afviser andet', () => {
    expect(validerElement({ sbm_gate: 'test' })).toBe(false);
    expect(validerElement({ type: 'pil', fra: 'a', til: 'b', ekstra: null })).toBe(false);
  });
});
