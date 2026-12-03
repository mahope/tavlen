// Rammens protokol mellem browser og rum (docs/klasse-b.md). Ren TypeScript uden
// Cloudflare-typer, så både Worker, frontend og Vitest kan importere den.
import { MAX_BESKED_BYTES } from './graenser';

/** Et element er et almindeligt JSON-objekt. Værktøjet bestemmer felterne (worker/app.ts). */
export type Element = { [felt: string]: Json };
export type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

export type KlientBesked =
  | { t: 'saet'; id: string; el: Element }
  | { t: 'slet'; id: string }
  | { t: 'markoer'; x: number; y: number };

export type ServerBesked =
  | { t: 'snapshot'; du: string; antal: number; elementer: Record<string, Element> }
  | { t: 'saet'; id: string; el: Element; fra: string }
  | { t: 'slet'; id: string; fra: string }
  | { t: 'markoer'; fra: string; x: number; y: number }
  | { t: 'tilstede'; antal: number }
  | { t: 'fejl'; kode: FejlKode };

export type FejlKode = 'for_stor' | 'for_mange' | 'fuldt' | 'fuldt_rum' | 'ugyldig' | 'afvist';

/** Element-id: korte, sikre tegn (bruges som nøgle i storage og i React). */
export const ELEMENT_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Rum-id: et Durable Object-id fra newUniqueId(), 64 hex-tegn. */
export const RUM_ID = /^[0-9a-f]{64}$/;

/** Største absolutte koordinat for en markør. */
const MAX_KOORDINAT = 1e7;

/** Bytes i en streng som UTF-8. */
export function utf8Bytes(s: string): number {
  return new TextEncoder().encode(s).byteLength;
}

function erObjekt(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Læser en besked fra en klient. Returnerer null for alt, der ikke er præcis en af de
 * tre beskedtyper med gyldige felter. Elementets indhold tjekkes bagefter af værktøjet.
 */
export function laesKlientBesked(raa: string): KlientBesked | null {
  if (utf8Bytes(raa) > MAX_BESKED_BYTES) return null;
  let v: unknown;
  try {
    v = JSON.parse(raa);
  } catch {
    return null;
  }
  if (!erObjekt(v)) return null;
  const noegler = Object.keys(v).sort().join(',');
  if (v.t === 'saet') {
    if (noegler !== 'el,id,t') return null;
    if (typeof v.id !== 'string' || !ELEMENT_ID.test(v.id) || !erObjekt(v.el)) return null;
    return { t: 'saet', id: v.id, el: v.el as Element };
  }
  if (v.t === 'slet') {
    if (noegler !== 'id,t') return null;
    if (typeof v.id !== 'string' || !ELEMENT_ID.test(v.id)) return null;
    return { t: 'slet', id: v.id };
  }
  if (v.t === 'markoer') {
    if (noegler !== 't,x,y') return null;
    const { x, y } = v;
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    if (Math.abs(x) > MAX_KOORDINAT || Math.abs(y) > MAX_KOORDINAT) return null;
    return { t: 'markoer', x, y };
  }
  return null;
}

/** Simpel rate limit pr. forbindelse: et fast vindue med et loft. */
export class RateLimit {
  private vinduesStart = 0;
  private antal = 0;
  private readonly max: number;
  private readonly vindueMs: number;
  constructor(max: number, vindueMs: number) {
    this.max = max;
    this.vindueMs = vindueMs;
  }
  /** true, hvis beskeden må komme igennem. */
  tael(nu: number): boolean {
    if (nu - this.vinduesStart >= this.vindueMs) {
      this.vinduesStart = nu;
      this.antal = 0;
    }
    this.antal++;
    return this.antal <= this.max;
  }
}
