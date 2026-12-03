// Rammens protokol og grænser (klasse B). Kører i Vitest uden Cloudflare-runtime.
import { describe, expect, it } from 'vitest';
import { INAKTIV_DAGE, MAX_BESKED_BYTES, MAX_FORBINDELSER_PR_RUM, RATE_MAX_BESKEDER } from './graenser';
import { laesKlientBesked, RateLimit, RUM_ID } from './protokol';
import { rumIdFraHash, rumUrl } from '../../src/shipbymorning/rum';

describe('laesKlientBesked', () => {
  it('læser de tre beskedtyper', () => {
    expect(laesKlientBesked('{"t":"saet","id":"a1","el":{"x":1}}')).toEqual({ t: 'saet', id: 'a1', el: { x: 1 } });
    expect(laesKlientBesked('{"t":"slet","id":"a1"}')).toEqual({ t: 'slet', id: 'a1' });
    expect(laesKlientBesked('{"t":"markoer","x":1.5,"y":-2}')).toEqual({ t: 'markoer', x: 1.5, y: -2 });
  });

  it('afviser ukendte typer, ekstra felter og forkerte id’er', () => {
    for (const raa of [
      '{"t":"hack"}',
      '[]',
      'null',
      'ikke json',
      '{"t":"slet","id":"a1","x":1}',
      '{"t":"slet","id":"../a"}',
      '{"t":"slet","id":""}',
      `{"t":"slet","id":"${'a'.repeat(65)}"}`,
      '{"t":"saet","id":"a1","el":[1]}',
      '{"t":"saet","id":"a1","el":"tekst"}',
      '{"t":"markoer","x":"1","y":2}',
      '{"t":"markoer","x":1e9,"y":2}',
      '{"t":"markoer","x":1,"y":2,"navn":"x"}',
    ]) {
      expect(laesKlientBesked(raa), raa).toBeNull();
    }
  });

  it('afviser beskeder over MAX_BESKED_BYTES, også med flerbyte-tegn', () => {
    const tekst = 'æ'.repeat(MAX_BESKED_BYTES / 2);
    expect(laesKlientBesked(JSON.stringify({ t: 'saet', id: 'a', el: { tekst } }))).toBeNull();
  });
});

describe('RateLimit', () => {
  it('lukker for flere end max i et vindue og åbner igen i næste', () => {
    const r = new RateLimit(3, 1000);
    expect([r.tael(0), r.tael(10), r.tael(20), r.tael(30)]).toEqual([true, true, true, false]);
    expect(r.tael(1000)).toBe(true);
  });
});

describe('grænser', () => {
  it('ligger inden for fabrikkens lofter', () => {
    expect(MAX_BESKED_BYTES).toBeLessThanOrEqual(65_536);
    expect(MAX_FORBINDELSER_PR_RUM).toBeLessThanOrEqual(20);
    expect(RATE_MAX_BESKEDER).toBeLessThanOrEqual(60);
    expect(INAKTIV_DAGE).toBeLessThanOrEqual(30);
  });
});

describe('rum-id i URL', () => {
  const id = 'a'.repeat(64);
  it('læser kun et gyldigt id fra fragmentet', () => {
    expect(rumIdFraHash(`#rum=${id}`)).toBe(id);
    expect(rumIdFraHash(`#x=1&rum=${id}`)).toBe(id);
    expect(rumIdFraHash('#rum=abc')).toBeNull();
    expect(rumIdFraHash(`#rum=${id}0`)).toBeNull();
    expect(RUM_ID.test(id)).toBe(true);
  });
  it('bygger WebSocket-adressen på samme vært', () => {
    expect(rumUrl(id, { protocol: 'https:', host: 'tavlen.shipbymorning.app' })).toBe(`wss://tavlen.shipbymorning.app/api/rum/${id}/ws`);
    expect(rumUrl(id, { protocol: 'http:', host: '127.0.0.1:8787' })).toBe(`ws://127.0.0.1:8787/api/rum/${id}/ws`);
  });
});
