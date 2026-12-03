// Fortryd og gentag for egne ændringer (T2-1). Ren TypeScript: en post er en liste af
// elementer med værdien før og efter (null = findes ikke).
export interface Aendring<E> {
  id: string;
  foer: E | null;
  efter: E | null;
}
export type Post<E> = Aendring<E>[];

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

  /** Det, der skal sættes for at fortryde: hvert id med sin tidligere værdi. */
  fortryd(): { id: string; vaerdi: E | null }[] | null {
    const p = this.fortrydStak.pop();
    if (!p) return null;
    this.gentagStak.push(p);
    return [...p].reverse().map((a) => ({ id: a.id, vaerdi: a.foer }));
  }

  gentag(): { id: string; vaerdi: E | null }[] | null {
    const p = this.gentagStak.pop();
    if (!p) return null;
    this.fortrydStak.push(p);
    return p.map((a) => ({ id: a.id, vaerdi: a.efter }));
  }
}
