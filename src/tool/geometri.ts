// Tavlens geometri (SPEC.md 2.2): kamera, zoom, pile og grænser. Ren TypeScript uden React og DOM.
import type { Element } from '../../worker/ramme/protokol';

export interface Punkt {
  x: number;
  y: number;
}
export interface Boks {
  x: number;
  y: number;
  b: number;
  h: number;
}
/** Skærm = (verden − {x, y}) · zoom, målt i CSS-pixels fra fladens øverste venstre hjørne. */
export interface Kamera {
  x: number;
  y: number;
  zoom: number;
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

export function klemZoom(z: number): number {
  if (!Number.isFinite(z)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

export function verdenTilSkaerm(k: Kamera, p: Punkt): Punkt {
  return { x: (p.x - k.x) * k.zoom, y: (p.y - k.y) * k.zoom };
}

export function skaermTilVerden(k: Kamera, p: Punkt): Punkt {
  return { x: p.x / k.zoom + k.x, y: p.y / k.zoom + k.y };
}

/** Zoomer med faktor omkring et skærmpunkt; verdenspunktet under det står stille. */
export function zoomOmkring(k: Kamera, faktor: number, skaermPunkt: Punkt): Kamera {
  const zoom = klemZoom(k.zoom * faktor);
  const v = skaermTilVerden(k, skaermPunkt);
  return { zoom, x: v.x - skaermPunkt.x / zoom, y: v.y - skaermPunkt.y / zoom };
}

/** Flytter indholdet dx, dy skærm-pixels. */
export function panorer(k: Kamera, dx: number, dy: number): Kamera {
  return { zoom: k.zoom, x: k.x - dx / k.zoom, y: k.y - dy / k.zoom };
}

function midt(a: Punkt, b: Punkt): Punkt {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function afstand(a: Punkt, b: Punkt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** To fingre: verdenspunktet under midtpunktet før ender under midtpunktet efter. */
export function knib(k: Kamera, foer: [Punkt, Punkt], efter: [Punkt, Punkt]): Kamera {
  const m0 = midt(foer[0], foer[1]);
  const m1 = midt(efter[0], efter[1]);
  const d0 = afstand(foer[0], foer[1]);
  const d1 = afstand(efter[0], efter[1]);
  const faktor = d0 > 0 && d1 > 0 ? d1 / d0 : 1;
  const zoom = klemZoom(k.zoom * faktor);
  const v = skaermTilVerden(k, m0);
  return { zoom, x: v.x - m1.x / zoom, y: v.y - m1.y / zoom };
}

function centrum(b: Boks): Punkt {
  return { x: b.x + b.b / 2, y: b.y + b.h / 2 };
}

/** Punktet, hvor strålen fra boksens centrum mod `mod` forlader boksen. */
function kantMod(b: Boks, mod: Punkt): Punkt {
  const c = centrum(b);
  const dx = mod.x - c.x;
  const dy = mod.y - c.y;
  if (dx === 0 && dy === 0) return c;
  const tx = dx !== 0 ? b.b / 2 / Math.abs(dx) : Infinity;
  const ty = dy !== 0 ? b.h / 2 / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty, 1);
  return { x: c.x + dx * t, y: c.y + dy * t };
}

/** Pilens endepunkter på kanten af hver boks, mod den anden boks. */
export function pilEnder(fra: Boks, til: Boks): { fra: Punkt; til: Punkt } {
  const cf = centrum(fra);
  const ct = centrum(til);
  return { fra: kantMod(fra, ct), til: kantMod(til, cf) };
}

/** Boksen for en seddel eller ramme, ellers null. */
export function elementBoks(el: Element | undefined): Boks | null {
  if (!el || (el.type !== 'seddel' && el.type !== 'ramme')) return null;
  const { x, y, b, h } = el;
  if (typeof x !== 'number' || typeof y !== 'number' || typeof b !== 'number' || typeof h !== 'number') return null;
  return { x, y, b, h };
}

/** Boksen om en streg (uden tykkelse), eller null. */
export function stregBoks(punkter: readonly number[]): Boks | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i + 1 < punkter.length; i += 2) {
    const x = punkter[i] as number;
    const y = punkter[i + 1] as number;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (!Number.isFinite(x0)) return null;
  return { x: x0, y: y0, b: x1 - x0, h: y1 - y0 };
}

/** Den mindste boks, der rummer alle sedler, rammer og streger (pile ignoreres). */
export function tavlensGraenser(elementer: Record<string, Element>): Boks | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const tag = (b: Boks | null) => {
    if (!b) return;
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.b);
    y1 = Math.max(y1, b.y + b.h);
  };
  for (const el of Object.values(elementer)) {
    if (el.type === 'streg' && Array.isArray(el.punkter)) {
      const p = el.punkter.filter((v): v is number => typeof v === 'number');
      const b = stregBoks(p);
      const t = typeof el.tykkelse === 'number' ? el.tykkelse / 2 : 0;
      tag(b && { x: b.x - t, y: b.y - t, b: b.b + 2 * t, h: b.h + 2 * t });
    } else tag(elementBoks(el));
  }
  if (!Number.isFinite(x0)) return null;
  return { x: x0, y: y0, b: x1 - x0, h: y1 - y0 };
}

/**
 * Kameraet, der viser hele boksen midt i en flade på bredde × hoejde skærm-pixels med mindst
 * `luft` pixels til kanterne. Zoom klemmes til [MIN_ZOOM, MAX_ZOOM]; er boksen for stor selv ved
 * MIN_ZOOM, står dens midte stadig midt på fladen.
 */
export function kameraForBoks(boks: Boks, bredde: number, hoejde: number, luft = 48): Kamera {
  const plads = (n: number) => Math.max(1, n - 2 * luft);
  const zoom = klemZoom(Math.min(plads(bredde) / Math.max(1, boks.b), plads(hoejde) / Math.max(1, boks.h)));
  return { zoom, x: boks.x + boks.b / 2 - bredde / (2 * zoom), y: boks.y + boks.h / 2 - hoejde / (2 * zoom) };
}

export function iBoks(p: Punkt, b: Boks): boolean {
  return p.x >= b.x && p.x <= b.x + b.b && p.y >= b.y && p.y <= b.y + b.h;
}

/** Normaliserer et rektangel mellem to hjørner. */
export function rektangel(a: Punkt, b: Punkt): Boks {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), b: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

function afstandTilLinje(p: Punkt, a: Punkt, b: Punkt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return afstand(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return afstand(p, { x: a.x + t * dx, y: a.y + t * dy });
}

/** Ramer–Douglas–Peucker på en flad punktliste [x0, y0, x1, y1, …]. */
export function forenkl(punkter: readonly number[], tolerance: number): number[] {
  const n = Math.floor(punkter.length / 2);
  if (n <= 2) return punkter.slice(0, n * 2);
  const pt = (i: number): Punkt => ({ x: punkter[2 * i] as number, y: punkter[2 * i + 1] as number });
  const behold = new Uint8Array(n);
  behold[0] = 1;
  behold[n - 1] = 1;
  const stak: [number, number][] = [[0, n - 1]];
  while (stak.length) {
    const [s, e] = stak.pop() as [number, number];
    let maxD = -1;
    let idx = -1;
    const a = pt(s);
    const b = pt(e);
    for (let i = s + 1; i < e; i++) {
      const d = afstandTilLinje(pt(i), a, b);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx >= 0 && maxD > tolerance) {
      behold[idx] = 1;
      stak.push([s, idx], [idx, e]);
    }
  }
  const ud: number[] = [];
  for (let i = 0; i < n; i++) if (behold[i]) ud.push(punkter[2 * i] as number, punkter[2 * i + 1] as number);
  return ud;
}
