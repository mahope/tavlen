// En lille PDF-skriver: én side med ét JPEG-billede (DCTDecode). Ren TypeScript, ingen netværk.

/** Største sidemål i punkter (PDF-læsere accepterer typisk op til 14 400). */
const MAX_SIDE_PT = 14_400;

export function lavPdf(jpeg: Uint8Array, bredde: number, hoejde: number): Uint8Array {
  // 96 px pr. tomme på skærmen, 72 punkter pr. tomme i PDF.
  let s = 0.75;
  const laengst = Math.max(bredde, hoejde) * s;
  if (laengst > MAX_SIDE_PT) s *= MAX_SIDE_PT / laengst;
  const w = Math.max(1, Math.round(bredde * s * 100) / 100);
  const h = Math.max(1, Math.round(hoejde * s * 100) / 100);

  const enc = new TextEncoder();
  const dele: Uint8Array[] = [];
  const offsets: number[] = [];
  let laengde = 0;
  const skriv = (d: string | Uint8Array) => {
    const b = typeof d === 'string' ? enc.encode(d) : d;
    dele.push(b);
    laengde += b.byteLength;
  };
  const obj = (n: number, krop: string) => {
    offsets[n] = laengde;
    skriv(`${n} 0 obj\n${krop}\nendobj\n`);
  };

  skriv('%PDF-1.4\n');
  skriv(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  offsets[4] = laengde;
  skriv(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${bredde} /Height ${hoejde} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.byteLength} >>\nstream\n`,
  );
  skriv(jpeg);
  skriv('\nendstream\nendobj\n');
  const indhold = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
  obj(5, `<< /Length ${indhold.length} >>\nstream\n${indhold}\nendstream`);

  const xref = laengde;
  let tabel = `xref\n0 6\n0000000000 65535 f \n`;
  for (let i = 1; i <= 5; i++) tabel += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  skriv(tabel);
  skriv(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const ud = new Uint8Array(laengde);
  let o = 0;
  for (const d of dele) {
    ud.set(d, o);
    o += d.byteLength;
  }
  return ud;
}
