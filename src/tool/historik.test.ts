import { describe, expect, it } from 'vitest';
import { Historik } from './historik';

describe('Historik', () => {
  it('fortryder og gentager i rækkefølge', () => {
    const h = new Historik<string>();
    h.gem([{ id: 'a', foer: null, efter: 'x' }]);
    h.gem([{ id: 'a', foer: 'x', efter: 'y' }]);
    expect(h.fortryd()).toEqual([{ id: 'a', vaerdi: 'x' }]);
    expect(h.fortryd()).toEqual([{ id: 'a', vaerdi: null }]);
    expect(h.fortryd()).toBeNull();
    expect(h.gentag()).toEqual([{ id: 'a', vaerdi: 'x' }]);
    h.gem([{ id: 'b', foer: null, efter: 'z' }]);
    expect(h.kanGentage).toBe(false);
  });
  it('ignorerer ændringer uden forskel', () => {
    const h = new Historik<string>();
    h.gem([{ id: 'a', foer: 'x', efter: 'x' }]);
    expect(h.kanFortryde).toBe(false);
  });
});
