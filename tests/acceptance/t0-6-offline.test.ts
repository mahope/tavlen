// T0-6: ændringer lavet uden forbindelse lægges oven på rummets tilstand og sendes bagefter.
import { describe, expect, test } from 'vitest';
import type { Element } from '../../worker/ramme/protokol';
import { Udbakke } from '../../worker/ramme/udbakke';

const s = (tekst: string): Element => ({ type: 'seddel', x: 0, y: 0, b: 160, h: 120, tekst, farve: 'gul' });

describe('T0-6 virker uden forbindelse', () => {
  test('T0-6: offline-ændringer vinder over et ældre snapshot og sendes, når forbindelsen kommer', () => {
    const ud = new Udbakke<Element>();
    ud.saet('a', s('rettet offline'));
    ud.slet('b');
    ud.saet('c', s('ny offline'));
    const flettet = ud.flet({ a: s('gammel'), b: s('slettes'), d: s('fra en anden') });
    expect(flettet).toEqual({ a: s('rettet offline'), c: s('ny offline'), d: s('fra en anden') });
    const { beskeder } = ud.tag(0);
    expect(beskeder).toHaveLength(3);
    expect(ud.stoerrelse).toBe(0);
  });

  test('T0-6: beskeder, der ikke kom af sted, sendes igen uden at overskrive nyere ændringer', () => {
    const ud = new Udbakke<Element>();
    ud.saet('a', s('v1'));
    const { beskeder } = ud.tag(0);
    ud.saet('a', s('v2'));
    ud.tilbage(beskeder);
    const igen = ud.tag(2000).beskeder;
    expect(igen).toEqual([{ t: 'saet', id: 'a', el: s('v2') }]);
  });
});
