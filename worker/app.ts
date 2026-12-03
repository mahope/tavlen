// Værktøjets del af Workeren: hvilke elementer en tavle må indeholde (SPEC.md 2.1).
// Ren TypeScript uden Cloudflare-typer, så Vitest kan teste den direkte.
import { ELEMENT_ID, type Element } from './ramme/protokol';

export const MAX_KOORD = 1_000_000;
export const MAX_TEKST = 2_000;
export const MAX_TITEL = 200;
export const MAX_PUNKTER = 4_000;

export const SEDDEL_FARVER = ['gul', 'roed', 'groen', 'blaa', 'lilla'] as const;
export const STREG_FARVER = ['sort', 'roed', 'blaa', 'groen'] as const;
export const TYKKELSER = [2, 4, 8] as const;

export type SeddelFarve = (typeof SEDDEL_FARVER)[number];
export type StregFarve = (typeof STREG_FARVER)[number];
export type Tykkelse = (typeof TYKKELSER)[number];

export type Seddel = {
  type: 'seddel';
  x: number;
  y: number;
  b: number;
  h: number;
  tekst: string;
  farve: SeddelFarve;
}
export type Pil = {
  type: 'pil';
  fra: string;
  til: string;
}
export type Ramme = {
  type: 'ramme';
  x: number;
  y: number;
  b: number;
  h: number;
  titel: string;
}
export type Streg = {
  type: 'streg';
  punkter: number[];
  farve: StregFarve;
  tykkelse: Tykkelse;
}
export type TavleElement = Seddel | Pil | Ramme | Streg;

function noegler(el: Record<string, unknown>, forventet: string): boolean {
  return Object.keys(el).sort().join(',') === forventet;
}

function tal(v: unknown, min: number, max: number): boolean {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
}

function koord(v: unknown): boolean {
  return tal(v, -MAX_KOORD, MAX_KOORD);
}

function id(v: unknown): boolean {
  return typeof v === 'string' && ELEMENT_ID.test(v);
}

function streng(v: unknown, max: number): boolean {
  return typeof v === 'string' && v.length <= max;
}

function enAf(v: unknown, liste: readonly unknown[]): boolean {
  return liste.includes(v);
}

/**
 * Må elementet ligge i rummet? Tjekker type, længde og interval for hvert felt og afviser
 * ukendte eller manglende felter. Kaldes for hver `saet`-besked.
 */
export function validerElement(el: Element): boolean {
  if (typeof el !== 'object' || el === null || Array.isArray(el)) return false;
  switch (el.type) {
    case 'seddel':
      return (
        noegler(el, 'b,farve,h,tekst,type,x,y') &&
        koord(el.x) &&
        koord(el.y) &&
        tal(el.b, 40, 4_000) &&
        tal(el.h, 40, 4_000) &&
        streng(el.tekst, MAX_TEKST) &&
        enAf(el.farve, SEDDEL_FARVER)
      );
    case 'pil':
      return noegler(el, 'fra,til,type') && id(el.fra) && id(el.til) && el.fra !== el.til;
    case 'ramme':
      return (
        noegler(el, 'b,h,titel,type,x,y') &&
        koord(el.x) &&
        koord(el.y) &&
        tal(el.b, 40, 20_000) &&
        tal(el.h, 40, 20_000) &&
        streng(el.titel, MAX_TITEL)
      );
    case 'streg': {
      if (!noegler(el, 'farve,punkter,tykkelse,type')) return false;
      const p = el.punkter;
      if (!Array.isArray(p) || p.length < 2 || p.length > MAX_PUNKTER || p.length % 2 !== 0) return false;
      if (!p.every(koord)) return false;
      return enAf(el.farve, STREG_FARVER) && enAf(el.tykkelse, TYKKELSER);
    }
    default:
      return false;
  }
}
