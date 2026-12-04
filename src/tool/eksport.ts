// PNG- og PDF-eksport af hele tavlen (T0-7, T1-3). Tegnes i browseren på et <canvas>,
// uden netværkskald. Skala 1 (1 px pr. verdensenhed); skaleres kun ned over 8 192 px.
import type { Pil, Ramme, Seddel, Streg, TavleElement } from '../../worker/app';
import { BLAEK, FLADE, PIL_FARVE, RAMME_FYLD, RAMME_KANT, SEDDEL_FYLD, STREG_FARVE } from './farver';
import { elementBoks, pilEnder, tavlensGraenser, type Punkt } from './geometri';
import { lavPdf } from './pdf';

export const MARGIN = 40;
export const MAX_SIDE_PX = 8_192;
const SKRIFT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Linjer, der passer i bredden (ord brydes; for lange ord deles). */
function ombryd(ctx: CanvasRenderingContext2D, tekst: string, bredde: number): string[] {
  const linjer: string[] = [];
  const passer = (t: string) => ctx.measureText(t).width <= bredde;
  for (const afsnit of tekst.split('\n')) {
    let linje = '';
    for (const ord of afsnit.split(/(\s+)/)) {
      if (passer(linje + ord)) {
        linje += ord;
        continue;
      }
      if (linje.trim()) linjer.push(linje.trimEnd());
      linje = ord.trimStart();
      while (linje && !passer(linje)) {
        let n = 1;
        while (n < linje.length && passer(linje.slice(0, n + 1))) n++;
        linjer.push(linje.slice(0, n));
        linje = linje.slice(n);
      }
    }
    linjer.push(linje);
  }
  return linjer;
}

export function pilHoved(fra: Punkt, til: Punkt, laengde = 14): [Punkt, Punkt, Punkt] {
  const v = Math.atan2(til.y - fra.y, til.x - fra.x);
  const a = Math.PI / 7;
  return [
    til,
    { x: til.x - laengde * Math.cos(v - a), y: til.y - laengde * Math.sin(v - a) },
    { x: til.x - laengde * Math.cos(v + a), y: til.y - laengde * Math.sin(v + a) },
  ];
}

/** Tegner hele tavlen på et nyt canvas. */
export function tegnTavle(elementer: Record<string, TavleElement>): HTMLCanvasElement {
  const g = tavlensGraenser(elementer) ?? { x: 0, y: 0, b: 320, h: 200 };
  const x0 = g.x - MARGIN;
  const y0 = g.y - MARGIN;
  const bv = g.b + 2 * MARGIN;
  const hv = g.h + 2 * MARGIN;
  const skala = Math.min(1, MAX_SIDE_PX / Math.max(bv, hv));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(bv * skala));
  canvas.height = Math.max(1, Math.ceil(hv * skala));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas understøttes ikke');
  ctx.fillStyle = FLADE;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(skala, 0, 0, skala, -x0 * skala, -y0 * skala);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const alle = Object.values(elementer);
  const rammer = alle.filter((e): e is Ramme => e.type === 'ramme');
  const streger = alle.filter((e): e is Streg => e.type === 'streg');
  const pile = alle.filter((e): e is Pil => e.type === 'pil');
  const sedler = alle.filter((e): e is Seddel => e.type === 'seddel');

  for (const r of rammer) {
    ctx.fillStyle = RAMME_FYLD;
    ctx.fillRect(r.x, r.y, r.b, r.h);
    ctx.strokeStyle = RAMME_KANT;
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x, r.y, r.b, r.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.b, 36);
    ctx.clip();
    ctx.fillStyle = BLAEK;
    ctx.font = `600 18px ${SKRIFT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(r.titel, r.x + 10, r.y + 18);
    ctx.restore();
  }

  for (const s of streger) {
    ctx.strokeStyle = STREG_FARVE[s.farve];
    ctx.lineWidth = s.tykkelse;
    ctx.beginPath();
    const p = s.punkter;
    ctx.moveTo(p[0] ?? 0, p[1] ?? 0);
    if (p.length === 2) ctx.lineTo((p[0] ?? 0) + 0.01, p[1] ?? 0);
    for (let i = 2; i + 1 < p.length; i += 2) ctx.lineTo(p[i] ?? 0, p[i + 1] ?? 0);
    ctx.stroke();
  }

  for (const pil of pile) {
    const a = elementBoks(elementer[pil.fra]);
    const b = elementBoks(elementer[pil.til]);
    if (!a || !b) continue;
    const { fra, til } = pilEnder(a, b);
    ctx.strokeStyle = PIL_FARVE;
    ctx.fillStyle = PIL_FARVE;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(fra.x, fra.y);
    ctx.lineTo(til.x, til.y);
    ctx.stroke();
    const [h0, h1, h2] = pilHoved(fra, til);
    ctx.beginPath();
    ctx.moveTo(h0.x, h0.y);
    ctx.lineTo(h1.x, h1.y);
    ctx.lineTo(h2.x, h2.y);
    ctx.closePath();
    ctx.fill();
  }

  // Sedlerne får samme papir-look som på skærmen (.seddel i index.css): afrundede hjørner, en blød
  // skygge og en svag limkant øverst. Skyggens blur og forskydning følger ikke canvas-transformen,
  // så de ganges med skalaen selv.
  for (const s of sedler) {
    const papir = () => {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(s.x, s.y, s.b, s.h, 3);
      else ctx.rect(s.x, s.y, s.b, s.h);
    };
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.2)';
    ctx.shadowBlur = 8 * skala;
    ctx.shadowOffsetY = 3 * skala;
    ctx.fillStyle = SEDDEL_FYLD[s.farve];
    papir();
    ctx.fill();
    ctx.restore();
    ctx.save();
    papir();
    ctx.clip();
    const lim = ctx.createLinearGradient(0, s.y, 0, s.y + 14);
    lim.addColorStop(0, 'rgba(15, 23, 42, 0.05)');
    lim.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = lim;
    ctx.fillRect(s.x, s.y, s.b, 14);
    ctx.fillStyle = BLAEK;
    ctx.font = `16px ${SKRIFT}`;
    ctx.textBaseline = 'top';
    const linjer = ombryd(ctx, s.tekst, s.b - 24);
    linjer.forEach((l, i) => ctx.fillText(l, s.x + 12, s.y + 12 + i * 21));
    ctx.restore();
  }
  return canvas;
}

function blob(canvas: HTMLCanvasElement, type: string, kvalitet?: number): Promise<Blob> {
  return new Promise((ok, fejl) => canvas.toBlob((b) => (b ? ok(b) : fejl(new Error('billedet kunne ikke laves'))), type, kvalitet));
}

function gem(b: Blob, filnavn: string): void {
  const url = URL.createObjectURL(b);
  const a = document.createElement('a');
  a.href = url;
  a.download = filnavn;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function dato(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function hentPng(elementer: Record<string, TavleElement>): Promise<void> {
  gem(await blob(tegnTavle(elementer), 'image/png'), `tavle-${dato()}.png`);
}

export async function hentPdf(elementer: Record<string, TavleElement>): Promise<void> {
  const canvas = tegnTavle(elementer);
  const jpeg = new Uint8Array(await (await blob(canvas, 'image/jpeg', 0.92)).arrayBuffer());
  const pdf = lavPdf(jpeg, canvas.width, canvas.height);
  gem(new Blob([pdf.buffer as ArrayBuffer], { type: 'application/pdf' }), `tavle-${dato()}.pdf`);
}
