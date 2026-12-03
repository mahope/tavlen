import { describe, expect, it } from 'vitest';
import { Historik, samme } from './historik';

describe('Historik', () => {
  it('fortryder og gentager i rækkefølge', () => {
    const h = new Historik<string>();
    h.gem([{ id: 'a', foer: null, efter: 'x' }]);
    h.gem([{ id: 'a', foer: 'x', efter: 'y' }]);
    expect(h.fortryd()).toEqual([{ id: 'a', vaerdi: 'x', forventet: 'y' }]);
    expect(h.fortryd()).toEqual([{ id: 'a', vaerdi: null, forventet: 'x' }]);
    expect(h.fortryd()).toBeNull();
    expect(h.gentag()).toEqual([{ id: 'a', vaerdi: 'x', forventet: null }]);
    h.gem([{ id: 'b', foer: null, efter: 'z' }]);
    expect(h.kanGentage).toBe(false);
  });
  it('ignorerer ændringer uden forskel', () => {
    const h = new Historik<string>();
    h.gem([{ id: 'a', foer: 'x', efter: 'x' }]);
    expect(h.kanFortryde).toBe(false);
  });
  it('sammenligner elementer uanset nøglernes rækkefølge', () => {
    expect(samme({ a: 1, b: [1, 2] }, { b: [1, 2], a: 1 })).toBe(true);
    expect(samme({ a: 1 }, { a: 2 })).toBe(false);
    expect(samme(null, { a: 1 })).toBe(false);
    expect(samme(null, null)).toBe(true);
  });
});
