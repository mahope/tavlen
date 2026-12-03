// Værktøjets del af Workeren. Builderne ændrer denne fil: her står, hvilke elementer et
// rum må indeholde. Alt andet (forbindelser, grænser, lagring, oprydning) er rammens.
// Ren TypeScript uden Cloudflare-typer, så Vitest kan teste den direkte.
import type { Element } from './ramme/protokol';

/** Eksemplets element: en seddel med en tekst og en farve. */
export interface Seddel {
  type: 'seddel';
  tekst: string;
  farve: 'gul' | 'blaa' | 'groen';
}

const FARVER = new Set(['gul', 'blaa', 'groen']);
export const MAX_TEKST = 500;

/**
 * Må elementet ligge i rummet? Tjek hvert felt: type, længde og interval. Ukendte felter
 * afvises, så ingen kan gemme vilkårlige data. Kaldes for hver `saet`-besked.
 */
export function validerElement(el: Element): boolean {
  const noegler = Object.keys(el).sort().join(',');
  if (noegler !== 'farve,tekst,type') return false;
  if (el.type !== 'seddel') return false;
  if (typeof el.tekst !== 'string' || el.tekst.length > MAX_TEKST) return false;
  if (typeof el.farve !== 'string' || !FARVER.has(el.farve)) return false;
  return true;
}
