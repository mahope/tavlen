// T0-5: ændringer går gennem rammens protokol og værktøjets validering og kommer straks af sted.
import { describe, expect, test } from 'vitest';
import { validerElement } from '../../worker/app';
import { laesKlientBesked, type Element } from '../../worker/ramme/protokol';
import { Udbakke } from '../../worker/ramme/udbakke';

const seddel: Element = { type: 'seddel', x: 0, y: 0, b: 160, h: 120, tekst: 'Hej fra A', farve: 'gul' };

/** Som rummet: læs beskeden, og tjek elementet med værktøjets regler. */
function rummetGodtager(raa: string): boolean {
  const b = laesKlientBesked(raa);
  if (!b) return false;
  if (b.t === 'saet') return validerElement(b.el);
  return true;
}

describe('T0-5 realtid mellem to browsere', () => {
  test('T0-5: seddel, pil og sletning godtages af rummet', () => {
    expect(rummetGodtager(JSON.stringify({ t: 'saet', id: 's1', el: seddel }))).toBe(true);
    expect(rummetGodtager(JSON.stringify({ t: 'saet', id: 'p1', el: { type: 'pil', fra: 's1', til: 's2' } }))).toBe(true);
    expect(rummetGodtager(JSON.stringify({ t: 'slet', id: 's1' }))).toBe(true);
  });

  test('T0-5: ugyldige elementer afvises af rummet', () => {
    expect(rummetGodtager(JSON.stringify({ t: 'saet', id: 's1', el: { ...seddel, ekstra: 1 } }))).toBe(false);
    expect(rummetGodtager(JSON.stringify({ t: 'saet', id: 's1', el: { ...seddel, farve: 'pink' } }))).toBe(false);
  });

  test('T0-5: en ændring sendes med det samme (ingen ventetid)', () => {
    const ud = new Udbakke<Element>();
    ud.saet('s1', seddel);
    const { beskeder, ventMs } = ud.tag(1_000);
    expect(beskeder).toEqual([{ t: 'saet', id: 's1', el: seddel }]);
    expect(ventMs).toBeNull();
  });

  test('T0-5: under træk kommer den seneste position frem inden for et sekund', () => {
    const ud = new Udbakke<Element>();
    let sendt: unknown[] = [];
    let nu = 0;
    // 120 pointermove i sekundet i to sekunder, plus en anden seddel, der rettes.
    for (let i = 0; i < 240; i++) {
      nu = Math.round((i * 1000) / 120);
      ud.saet('s1', { ...seddel, x: i });
      ud.saet('s2', { ...seddel, tekst: `t${i}` });
      sendt = sendt.concat(ud.tag(nu).beskeder);
    }
    expect(sendt.length).toBeLessThanOrEqual(2 * 60);
    let slut = nu;
    while (ud.stoerrelse > 0 && slut < nu + 1000) {
      slut += 10;
      sendt = sendt.concat(ud.tag(slut).beskeder);
    }
    expect(ud.stoerrelse).toBe(0);
    const sidste = (id: string) => [...sendt].reverse().find((b) => (b as { id: string }).id === id) as { el: Element };
    expect(sidste('s1').el.x).toBe(239);
    expect(sidste('s2').el.tekst).toBe('t239');
  });
});
