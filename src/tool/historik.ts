// Fortryd og gentag for egne ændringer (T2-1). Ren TypeScript: en post er en liste af
// elementer med værdien før og efter (null = findes ikke).
export interface Aendring<E> {
  id: string;
  foer: E | null;
  efter: E | null;
}
export type Post<E> = Aendring<E>[];
export interface Anvendelse<E> {
  id: string;
  vaerdi: E | null;
  forventet: E | null;
}

/** Samme værdi uanset nøglernes rækkefølge (elementer er rene JSON-værdier). */
export function samme(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  return ka.every((k) => Object.prototype.hasOwnProperty.call(rb, k) && samme(ra[k], rb[k]));
}

export class Historik<E> {
  private fortrydStak: Post<E>[] = [];
  private gentagStak: Post<E>[] = [];
  constructor(private readonly max = 200) {}

  get kanFortryde(): boolean {
    return this.fortrydStak.length > 0;
  }
  get kanGentage(): boolean {
    return this.gentagStak.length > 0;
  }

  /** Gemmer en ny ændring. Ændringer uden forskel ignoreres. Rydder gentag-stakken. */
  gem(post: Post<E>): void {
    const reel = post.filter((a) => JSON.stringify(a.foer) !== JSON.stringify(a.efter));
    if (!reel.length) return;
    this.fortrydStak.push(reel);
    if (this.fortrydStak.length > this.max) this.fortrydStak.shift();
    this.gentagStak = [];
  }

  /**
   * Det, der skal sættes for at fortryde: hvert id med sin tidligere værdi og den værdi,
   * elementet forventes at have nu. Afviger den nuværende værdi (en anden har ændret
   * elementet siden), skal ændringen springes over, så kun egne ændringer fortrydes.
   */
  fortryd(): Anvendelse<E>[] | null {
    const p = this.fortrydStak.pop();
    if (!p) return null;
    this.gentagStak.push(p);
    return [...p].reverse().map((a) => ({ id: a.id, vaerdi: a.foer, forventet: a.efter }));
  }

  gentag(): Anvendelse<E>[] | null {
    const p = this.gentagStak.pop();
    if (!p) return null;
    this.fortrydStak.push(p);
    return p.map((a) => ({ id: a.id, vaerdi: a.efter, forventet: a.foer }));
  }
}
