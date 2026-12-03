// Eksempelværktøjets regler for elementer. Builderne erstatter testen sammen med app.ts.
import { describe, expect, it } from 'vitest';
import { MAX_TEKST, validerElement } from './app';

describe('validerElement', () => {
  it('godtager en gyldig seddel', () => {
    expect(validerElement({ type: 'seddel', tekst: 'Hej', farve: 'gul' })).toBe(true);
  });
  it('afviser ukendte felter, typer, farver og for lang tekst', () => {
    expect(validerElement({ type: 'seddel', tekst: 'Hej', farve: 'gul', html: '<b>' })).toBe(false);
    expect(validerElement({ type: 'billede', tekst: 'Hej', farve: 'gul' })).toBe(false);
    expect(validerElement({ type: 'seddel', tekst: 'Hej', farve: 'roed' })).toBe(false);
    expect(validerElement({ type: 'seddel', tekst: 1, farve: 'gul' })).toBe(false);
    expect(validerElement({ type: 'seddel', tekst: 'x'.repeat(MAX_TEKST + 1), farve: 'gul' })).toBe(false);
  });
});
