import { describe, expect, it } from 'vitest';
import { lavPdf } from './pdf';

describe('lavPdf', () => {
  it('laver en PDF med rigtige xref-offsets', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
    const pdf = lavPdf(jpeg, 200, 100);
    const tekst = new TextDecoder('latin1').decode(pdf);
    expect(tekst.startsWith('%PDF-')).toBe(true);
    expect(tekst.trimEnd().endsWith('%%EOF')).toBe(true);
    const startxref = Number(/startxref\n(\d+)/.exec(tekst)?.[1]);
    expect(tekst.slice(startxref, startxref + 4)).toBe('xref');
    const offsets = [...tekst.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((o, i) => expect(tekst.slice(o).startsWith(`${i + 1} 0 obj`)).toBe(true));
    expect(tekst).toContain('/MediaBox [0 0 150 75]');
  });
});
