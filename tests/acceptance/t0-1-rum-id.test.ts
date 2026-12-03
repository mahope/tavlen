// T0-1: rum-id'et er tilfældigt (64 hex fra newUniqueId) og læses kun fra URL'ens fragment.
import { describe, expect, test } from 'vitest';
import { RUM_ID } from '../../worker/ramme/protokol';
import { rumIdFraHash } from '../../src/shipbymorning/rum';

const ID = 'a3'.repeat(32);

describe('T0-1 delbart link med tilfældigt rum-id', () => {
  test('T0-1: rum-id er 64 hex-tegn, gættelige id afvises', () => {
    expect(RUM_ID.test(ID)).toBe(true);
    expect(RUM_ID.test('1234')).toBe(false);
    expect(RUM_ID.test('mit-rum')).toBe(false);
    expect(RUM_ID.test('A3'.repeat(32))).toBe(false);
    expect(RUM_ID.test('a3'.repeat(33))).toBe(false);
  });

  test('T0-1: linkets fragment #rum=<id> giver rummets id', () => {
    expect(rumIdFraHash(`#rum=${ID}`)).toBe(ID);
    expect(rumIdFraHash('')).toBeNull();
    expect(rumIdFraHash('#rum=1234')).toBeNull();
    expect(rumIdFraHash(`#rum=${ID}<script>`)).toBeNull();
  });
});
