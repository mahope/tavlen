// Rammens udbakke på klienten (klasse B): ændringer, der endnu ikke er sendt til rummet.
// Ren TypeScript uden browser- og Cloudflare-typer, så Vitest kan teste den.
// - Én ventende ændring pr. element: træk ved hver pointermove bliver til én besked.
// - Sender højst KLIENT_MAX_PR_VINDUE beskeder i et glidende vindue, godt under rummets
//   rate limit (RATE_MAX_BESKEDER), så forbindelsen aldrig lukkes med 1008.
// - Ændringer uden forbindelse bliver liggende og flettes ind i næste snapshot.
import { RATE_MAX_BESKEDER, RATE_VINDUE_MS } from './graenser';
import type { Element, KlientBesked } from './protokol';

/** Klientens loft: under halvdelen af rummets, så netværksforsinkelse ikke kan presse det over. */
export const KLIENT_MAX_PR_VINDUE = Math.floor(RATE_MAX_BESKEDER * 0.6);
/** Markører må kun bruge en del af loftet, så elementændringer altid kommer frem. */
export const KLIENT_MAX_MARKOERER_PR_VINDUE = Math.floor(KLIENT_MAX_PR_VINDUE / 2);
export const KLIENT_VINDUE_MS = RATE_VINDUE_MS;

type Aendring<E extends Element> = { t: 'saet'; el: E } | { t: 'slet' };

export class Udbakke<E extends Element> {
  private readonly koe = new Map<string, Aendring<E>>();
  /** Tidspunkter for sendte beskeder i det glidende vindue. */
  private sendt: number[] = [];

  get stoerrelse(): number {
    return this.koe.size;
  }

  har(id: string): boolean {
    return this.koe.has(id);
  }

  saet(id: string, el: E): void {
    this.koe.delete(id);
    this.koe.set(id, { t: 'saet', el });
  }

  slet(id: string): void {
    this.koe.delete(id);
    this.koe.set(id, { t: 'slet' });
  }

  /** Lægger de ventende ændringer oven på et snapshot fra rummet. */
  flet(snapshot: Record<string, E>): Record<string, E> {
    const ud: Record<string, E> = { ...snapshot };
    for (const [id, a] of this.koe) {
      if (a.t === 'saet') ud[id] = a.el;
      else delete ud[id];
    }
    return ud;
  }

  private ryd(nu: number): void {
    while (this.sendt.length && nu - (this.sendt[0] ?? 0) >= KLIENT_VINDUE_MS) this.sendt.shift();
  }

  /** Må en markør sendes nu? Tæller den med, hvis ja. */
  markoer(nu: number): boolean {
    this.ryd(nu);
    if (this.sendt.length >= KLIENT_MAX_MARKOERER_PR_VINDUE) return false;
    this.sendt.push(nu);
    return true;
  }

  /**
   * Tager så mange ventende ændringer, som loftet tillader nu (ældste først).
   * Returnerer beskederne og, hvis noget venter, hvor mange ms der går til næste plads.
   */
  tag(nu: number): { beskeder: KlientBesked[]; ventMs: number | null } {
    this.ryd(nu);
    const beskeder: KlientBesked[] = [];
    for (const [id, a] of this.koe) {
      if (this.sendt.length >= KLIENT_MAX_PR_VINDUE) break;
      beskeder.push(a.t === 'saet' ? { t: 'saet', id, el: a.el } : { t: 'slet', id });
      this.koe.delete(id);
      this.sendt.push(nu);
    }
    const ventMs = this.koe.size ? Math.max(1, (this.sendt[0] ?? nu) + KLIENT_VINDUE_MS - nu) : null;
    return { beskeder, ventMs };
  }

  /** Lægger beskeder, der ikke kom af sted, tilbage (uden at overskrive nyere ændringer). */
  tilbage(beskeder: KlientBesked[]): void {
    for (const b of beskeder) {
      if (b.t === 'markoer' || this.koe.has(b.id)) continue;
      this.koe.set(b.id, b.t === 'saet' ? { t: 'saet', el: b.el as E } : { t: 'slet' });
    }
  }
}
