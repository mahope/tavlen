// Tavlen: en uendelig whiteboard med sedler, pile, rammer og pen, delt i realtid via rammens
// useRum(). Alt brugerindhold vises som tekst gennem React (aldrig som HTML).
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent as ReactFocusEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { useLang } from '../shipbymorning/Frame';
import { useRum, type RumStatus } from '../shipbymorning/rum';
import {
  MAX_KOORD,
  MAX_PUNKTER,
  SEDDEL_FARVER,
  STREG_FARVER,
  TYKKELSER,
  validerElement,
  type Pil,
  type Ramme,
  type Seddel,
  type SeddelFarve,
  type Streg,
  type StregFarve,
  type TavleElement,
  type Tykkelse,
} from '../../worker/app';
import { MAX_BESKED_BYTES, MAX_ELEMENTER_PR_RUM, MAX_RUM_BYTES } from '../../worker/ramme/graenser';
import { hentPdf, hentPng, pilHoved } from './eksport';
import { BLAEK, deltagerFarve, FLADE, PIL_FARVE, SEDDEL_FYLD, STREG_FARVE, VALGT } from './farver';
import { FLAGS } from './flags';
import {
  elementBoks,
  forenkl,
  iBoks,
  kameraForBoks,
  knib,
  panorer,
  pilEnder,
  rektangel,
  skaermTilVerden,
  tavlensGraenser,
  verdenTilSkaerm,
  zoomOmkring,
  type Kamera,
  type Punkt,
} from './geometri';
import { Historik, samme, type Aendring, type Anvendelse } from './historik';
import {
  IkonFortryd,
  IkonGentag,
  IkonHent,
  IkonMinus,
  IkonPen,
  IkonPerson,
  IkonPil,
  IkonPlus,
  IkonRamme,
  IkonSeddel,
  IkonSlet,
  IkonTilpas,
  IkonVaelg,
} from './Ikoner';
import { tekster, type Tekster } from './tekster';

type Vaerktoej = 'vaelg' | 'seddel' | 'pil' | 'ramme' | 'pen';
type E = TavleElement;

const SEDDEL_B = 160;
const SEDDEL_H = 120;
const RAMME_STD = { b: 480, h: 320 };
const RAMME_TITEL_H = 36;
const ZOOM_TRIN = 1.25;
const FLYT_TAERSKEL = 3;
const DOBBELT_MS = 450;
const MARKOER_SYNLIG_MS = 5_000;
/** En pennestreg deles i et nyt element, når de rå punkter når hertil, så forenklingen pr. bevægelse har en fast pris. */
const PEN_SEGMENT = Math.min(MAX_PUNKTER, 1_200);
/** Plads til beskedens indpakning ({"t":"saet","id":…,"el":…}) oven i elementets JSON. */
const BESKED_OMKOST = 128;
const SEDDEL_TRIN = 10;
const KOPIERET_MS = 2_000;
/** Mindste og største størrelse pr. type (SPEC.md 2.1). */
const STOERRELSE = { seddel: { min: 40, max: 4_000 }, ramme: { min: 40, max: 20_000 } } as const;
/**
 * Sedlens farvelinje: 5 knapper på 44 px med 4 px mellemrum, 2 px luft og 1 px kant. Luften til sedlen
 * dækker markeringens ramme (5 px) over den og håndtaget (op til 22 px) under den.
 */
const KONTEKST = { b: 5 * 44 + 4 * 4 + 2 * 2 + 2, h: 44 + 2 * 2 + 2, luft: 10, luftUnder: 28 } as const;
/** Pennens linje: 4 farver og 3 tykkelser. */
const PEN_LINJE_B = 7 * 44 + 6 * 4 + 2 * 2 + 2;

/** Hvor meget af fladens kanter de svævende værktøjer dækker (i px), plus fladens størrelse. */
interface Reserve {
  top: number;
  bund: number;
  venstre: number;
  hoejre: number;
  b: number;
  h: number;
}
const INGEN_RESERVE: Reserve = { top: 0, bund: 0, venstre: 0, hoejre: 0, b: 0, h: 0 };

/** Måler de elementer (data-overlay), der svæver over fladen: lodrette skinner tæller i siden, resten øverst eller nederst. */
function maalReserve(flade: HTMLElement, tavle: HTMLElement): Reserve {
  const f = flade.getBoundingClientRect();
  // Fladens indre (uden kant), som er det, positionerne inde i fladen regnes fra.
  const r: Reserve = { ...INGEN_RESERVE, b: flade.clientWidth, h: flade.clientHeight };
  for (const el of tavle.querySelectorAll<HTMLElement>('[data-overlay]')) {
    const o = el.getBoundingClientRect();
    if (o.width === 0 || o.height === 0) continue;
    if (o.right <= f.left || o.left >= f.right || o.bottom <= f.top || o.top >= f.bottom) continue;
    const lodret = o.height > o.width * 1.5;
    if (lodret) {
      if (o.left + o.width / 2 < f.left + f.width / 2) r.venstre = Math.max(r.venstre, o.right - f.left);
      else r.hoejre = Math.max(r.hoejre, f.right - o.left);
    } else if (o.top + o.height / 2 < f.top + f.height / 2) r.top = Math.max(r.top, o.bottom - f.top);
    else r.bund = Math.max(r.bund, f.bottom - o.top);
  }
  for (const k of ['top', 'bund', 'venstre', 'hoejre'] as const) r[k] = Math.ceil(r[k]);
  return r;
}

const tekstKoder = new TextEncoder();
const utf8Bytes = (s: string) => tekstKoder.encode(s).length;

type Gestus =
  | { t: 'flyt'; startS: Punkt; orig: Record<string, E>; sidst: Record<string, E>; flyttet: boolean; id: string }
  | { t: 'panorer'; sidst: Punkt; startS: Punkt; flyttet: boolean }
  | { t: 'seddel'; startS: Punkt }
  | { t: 'pil'; fra: string }
  | { t: 'ramme'; startV: Punkt }
  | { t: 'pen'; id: string; raa: number[]; sidst: Record<string, Streg>; farve: StregFarve; tykkelse: Tykkelse }
  | { t: 'skaler'; id: string; startS: Punkt; orig: Seddel | Ramme; sidst: Seddel | Ramme | null; flyttet: boolean }
  | { t: 'knib' };

interface Redigering {
  id: string;
  foer: E | null;
}

function nytId(): string {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return [...b].map((x) => (x % 36).toString(36)).join('');
}

const afrund = (v: number) => Math.round(v * 100) / 100;
const klemKoord = (v: number) => Math.max(-MAX_KOORD, Math.min(MAX_KOORD, afrund(v)));

function flyttet(el: E, dx: number, dy: number): E {
  if (el.type === 'seddel' || el.type === 'ramme') return { ...el, x: klemKoord(el.x + dx), y: klemKoord(el.y + dy) };
  if (el.type === 'streg') return { ...el, punkter: el.punkter.map((v, i) => klemKoord(v + (i % 2 === 0 ? dx : dy))) };
  return el;
}

function erTekstfelt(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT';
}

function stregSti(p: readonly number[]): string {
  if (p.length < 2) return '';
  let d = `M${p[0]} ${p[1]}`;
  if (p.length === 2) return `${d}L${(p[0] ?? 0) + 0.01} ${p[1]}`;
  for (let i = 2; i + 1 < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
  return d;
}

export function Tool() {
  const { lang } = useLang();
  const s = tekster[lang];
  const uid = useId();
  const rum = useRum<E>();

  const [vaerktoej, setVaerktoej] = useState<Vaerktoej>('vaelg');
  const [kamera, setKamera] = useState<Kamera>({ x: 0, y: 0, zoom: 1 });
  const [valgt, setValgt] = useState<string | null>(null);
  const [redigering, setRedigering] = useState<Redigering | null>(null);
  const [penFarve, setPenFarve] = useState<StregFarve>('sort');
  const [penTykkelse, setPenTykkelse] = useState<Tykkelse>(4);
  const [deler, setDeler] = useState<'nej' | 'ja' | 'fejl'>('nej');
  const [kopieret, setKopieret] = useState(0); // tidspunkt for seneste kopiering, 0 = ingen
  /** Linkfeltet er skjult på mobil, indtil kopieringen fejler og linket skal kopieres i hånden. */
  const [visLink, setVisLink] = useState(false);
  const [eksportFejl, setEksportFejl] = useState(false);
  const [forhaand, setForhaand] = useState<{ pil?: { fra: string; til: Punkt }; ramme?: { a: Punkt; b: Punkt } } | null>(null);
  const [, setNu] = useState(0);
  const [, setHistorikVersion] = useState(0);

  const fladeRef = useRef<HTMLDivElement | null>(null);
  const gestus = useRef<{ pointerId: number; g: Gestus } | null>(null);
  const touch = useRef(new Map<number, Punkt>());
  const sidsteTap = useRef<{ id: string; tid: number } | null>(null);
  const historik = useRef(new Historik<E>());
  const afsluttet = useRef<Redigering | null>(null);
  const linjeRef = useRef<HTMLDivElement | null>(null);
  /** Den knap i værktøjslinjen, som Tab lander på (roving tabindex): den sidst fokuserede. */
  const linjeFokus = useRef<HTMLButtonElement | null>(null);
  const tavleRef = useRef<HTMLElement | null>(null);

  // Hvor de svævende værktøjer (telefon) dækker fladen, så hjælp, kontekstlinje og redigering kan
  // holde sig fri af dem. Måles igen, når fladen, værktøjerne eller vinduet ændrer størrelse.
  const [reserve, setReserve] = useState<Reserve>(INGEN_RESERVE);
  const reserveRef = useRef(reserve);
  reserveRef.current = reserve;
  useLayoutEffect(() => {
    const f = fladeRef.current;
    const t = tavleRef.current;
    if (!f || !t) return;
    const maal = () => {
      const r = maalReserve(f, t);
      setReserve((g) => ((Object.keys(r) as (keyof Reserve)[]).every((k) => g[k] === r[k]) ? g : r));
    };
    maal();
    const ro = new ResizeObserver(maal);
    ro.observe(f);
    for (const el of t.querySelectorAll('[data-overlay]')) ro.observe(el);
    addEventListener('resize', maal);
    return () => {
      ro.disconnect();
      removeEventListener('resize', maal);
    };
  }, []);

  // Roving tabindex: værktøjslinjen er ét Tab-stop. Kun én aktiv knap har tabindex 0 – den sidst
  // fokuserede, ellers det valgte værktøj. Kører efter hver render, så en knap, der bliver inaktiv
  // (fx Slet, når intet er valgt), aldrig efterlader linjen uden Tab-stop.
  useLayoutEffect(() => {
    const linje = linjeRef.current;
    if (!linje) return;
    const knapper = [...linje.querySelectorAll<HTMLButtonElement>('button')];
    const aktive = knapper.filter((b) => !b.disabled);
    const sidst = linjeFokus.current;
    const stop = (sidst && aktive.includes(sidst) ? sidst : null) ?? aktive.find((b) => b.getAttribute('aria-pressed') === 'true') ?? aktive[0];
    for (const b of knapper) b.tabIndex = b === stop ? 0 : -1;
  });

  const linjeTast = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const linje = linjeRef.current;
    if (!linje) return;
    const aktive = [...linje.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.disabled);
    const i = aktive.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const n = aktive.length;
    // Op og ned også: på en telefon på langs står værktøjerne lodret.
    const maal = { ArrowRight: (i + 1) % n, ArrowDown: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (maal === undefined) return;
    e.preventDefault();
    aktive[maal]?.focus();
  };
  const linjeFokuseret = (e: ReactFocusEvent<HTMLDivElement>) => {
    if (!(e.target instanceof HTMLButtonElement)) return;
    linjeFokus.current = e.target;
    for (const b of linjeRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []) b.tabIndex = b === e.target ? 0 : -1;
  };

  // Kun gyldige elementer tegnes (rummet validerer også, men lokalt kan alt ske). Pile, hvis
  // ender ikke findes længere (fx slettet af en anden samtidig), ryddes op i stedet for at
  // ligge usynligt i rummet.
  const { elementer, haengende } = useMemo(() => {
    // Uden prototype: et id som "__proto__" eller "constructor" er gyldigt og må ikke ramme
    // Object.prototype (så forsvinder elementet eller en pil peger på noget, der ikke findes).
    const ud = Object.create(null) as Record<string, E>;
    const haeng: string[] = [];
    for (const [id, el] of Object.entries(rum.elementer)) if (validerElement(el)) ud[id] = el;
    const kanForbindes = (id: string) => {
      const t = ud[id]?.type;
      return t === 'seddel' || t === 'ramme';
    };
    for (const [id, el] of Object.entries(ud))
      if (el.type === 'pil' && (!kanForbindes(el.fra) || !kanForbindes(el.til))) {
        delete ud[id];
        // Kun pile, hvis ende er væk, ryddes op; peger den på et element, der ikke kan vises
        // her, skjules pilen blot, så den ikke slettes for andre.
        if (!Object.hasOwn(rum.elementer, el.fra) || !Object.hasOwn(rum.elementer, el.til)) haeng.push(id);
      }
    return { elementer: ud, haengende: haeng };
  }, [rum.elementer]);

  // Rummets brug lige nu (som rummet selv tæller det), så vi kan sige fra lokalt, før rummet
  // afviser en ændring uden at give besked.
  const forbrug = useMemo(() => {
    const bytes: Record<string, number> = {};
    let ialt = 0;
    for (const [id, el] of Object.entries(rum.elementer)) {
      const b = utf8Bytes(JSON.stringify(el));
      bytes[id] = b;
      ialt += b;
    }
    return { bytes, ialt, antal: Object.keys(rum.elementer).length };
  }, [rum.elementer]);
  const forbrugRef = useRef(forbrug);
  forbrugRef.current = forbrug;
  const [fuld, setFuld] = useState(false);
  /** Kort besked til skærmlæsere (fx ny størrelse fra tastaturet). */
  const [besked, setBesked] = useState('');

  // Seneste værdier til event-handlere.
  const st = useRef({ kamera, elementer, vaerktoej, valgt, redigering, penFarve, penTykkelse });
  st.current = { kamera, elementer, vaerktoej, valgt, redigering, penFarve, penTykkelse };

  const gemHistorik = useCallback((post: Aendring<E>[]) => {
    if (!FLAGS.fortryd) return;
    historik.current.gem(post);
    setHistorikVersion((v) => v + 1);
  }, []);

  const { slet, sendMarkoer } = rum;
  const rumSaet = rum.saet;
  const rumElementer = useRef(rum.elementer);
  rumElementer.current = rum.elementer;

  /**
   * Sætter et element, men kun hvis rummet vil tage imod det: ugyldige elementer, for store
   * beskeder og ændringer, der ville sprænge rummets grænser, afvises her med en besked til
   * brugeren i stedet for at blive afvist tavst af rummet (og så forsvinde ved næste snapshot).
   */
  const saet = useCallback(
    (id: string, el: E): boolean => {
      if (!validerElement(el)) return false;
      const b = utf8Bytes(JSON.stringify(el));
      const f = forbrugRef.current;
      const gammel = f.bytes[id] ?? 0;
      const ny = !(id in rumElementer.current);
      if (
        b + BESKED_OMKOST > MAX_BESKED_BYTES ||
        (ny && f.antal >= MAX_ELEMENTER_PR_RUM) ||
        f.ialt - gammel + b > MAX_RUM_BYTES
      ) {
        setFuld(true);
        return false;
      }
      rumSaet(id, el);
      return true;
    },
    [rumSaet],
  );

  // "Kopieret" er en kvittering, ikke en tilstand: knappen hedder "Kopiér" igen efter 2 sekunder.
  useEffect(() => {
    if (kopieret === 0) return;
    const t = setTimeout(() => setKopieret(0), KOPIERET_MS);
    return () => clearTimeout(t);
  }, [kopieret]);

  useEffect(() => {
    if (!fuld) return;
    const t = setTimeout(() => setFuld(false), 6_000);
    return () => clearTimeout(t);
  }, [fuld]);

  // Hængende pile slettes (af den, der ser dem; at slette to gange er ufarligt), men først når de
  // har hængt et stykke tid: en pil kan ankomme før den seddel, den peger på (fx når ventende
  // ændringer sendes efter en afbrydelse), og må ikke slettes i mellemtiden.
  const haengendeRef = useRef(haengende);
  haengendeRef.current = haengende;
  // Nøglen ændrer sig kun, når mængden af hængende pile ændrer sig, så timeren ikke startes
  // forfra ved hver anden ændring i rummet (fx når nogen trækker en seddel).
  const haengendeNoegle = [...haengende].sort().join(',');
  const rumStatus = rum.status;
  useEffect(() => {
    // Kun når rummets tilstand er kendt (forbundet eller rent lokal tavle): under forbindelse,
    // afbrydelse eller et fuldt rum kan en pils ende være på vej og må ikke slettes for de andre.
    if (haengendeNoegle === '' || (rumStatus !== 'forbundet' && rumStatus !== 'lokal')) return;
    const t = setTimeout(() => {
      for (const id of haengendeRef.current) if (haengendeNoegle.split(',').includes(id)) slet(id);
    }, 3_000);
    return () => clearTimeout(t);
  }, [haengendeNoegle, slet, rumStatus]);

  // --- Kamera ---------------------------------------------------------------------------
  const fladeMidte = useCallback((): Punkt => {
    const r = fladeRef.current?.getBoundingClientRect();
    return r ? { x: r.width / 2, y: r.height / 2 } : { x: 0, y: 0 };
  }, []);
  const zoomKnap = useCallback((faktor: number) => setKamera((k) => zoomOmkring(k, faktor, fladeMidte())), [fladeMidte]);
  const zoom100 = useCallback(() => setKamera((k) => zoomOmkring(k, 1 / k.zoom, fladeMidte())), [fladeMidte]);
  /** Viser hele tavlen (tavlensGraenser) midt i den del af fladen, som værktøjerne ikke dækker; en tom tavle røres ikke. */
  const zoomTilIndhold = useCallback(() => {
    const g = tavlensGraenser(st.current.elementer);
    const f = fladeRef.current;
    if (!g || !f) return;
    const r = reserveRef.current;
    const b = Math.max(1, f.clientWidth - r.venstre - r.hoejre);
    const h = Math.max(1, f.clientHeight - r.top - r.bund);
    let k = kameraForBoks(g, b, h);
    // Højst 100 %: få sedler bliver ikke kæmpestore, de lægges bare midt på fladen.
    if (k.zoom > 1) k = { zoom: 1, x: g.x + g.b / 2 - b / 2, y: g.y + g.h / 2 - h / 2 };
    setKamera({ zoom: k.zoom, x: k.x - r.venstre / k.zoom, y: k.y - r.top / k.zoom });
  }, []);

  // På touch: når en seddel eller rammetitel skal rettes, flyttes den op i den øverste del af fladen,
  // før tastaturet kommer. Så skal browseren ikke rulle siden (og værktøjerne) væk for at vise feltet.
  const redigeringId = redigering?.id ?? null;
  useEffect(() => {
    if (!redigeringId || !matchMedia('(pointer: coarse)').matches) return;
    const el = st.current.elementer[redigeringId];
    if (!el || (el.type !== 'seddel' && el.type !== 'ramme')) return;
    const r = reserveRef.current;
    const k = st.current.kamera;
    const p = verdenTilSkaerm(k, el);
    const b = el.b * k.zoom;
    const h = (el.type === 'seddel' ? el.h : RAMME_TITEL_H) * k.zoom;
    const fri = { top: r.top + 12, venstre: r.venstre + 12, hoejre: r.b - r.hoejre - 12 };
    // Den øverste 45 % af fladen er det, der normalt er synligt over et tastatur på en telefon.
    const dy = p.y >= fri.top && p.y + h <= r.h * 0.45 ? 0 : fri.top - p.y;
    const dx = p.x < fri.venstre ? fri.venstre - p.x : p.x + b > fri.hoejre ? Math.max(fri.venstre - p.x, fri.hoejre - (p.x + b)) : 0;
    if (dx || dy) setKamera((kk) => panorer(kk, dx, dy));
  }, [redigeringId]);

  const tilSkaerm = useCallback((e: { clientX: number; clientY: number }): Punkt => {
    const r = fladeRef.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  }, []);

  // Wheel: ikke passiv, så browserens egen zoom/rulning stoppes på fladen.
  useEffect(() => {
    const f = fladeRef.current;
    if (!f) return;
    const paaHjul = (e: WheelEvent) => {
      e.preventDefault();
      const enhed = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? f.clientHeight : 1;
      const dx = e.deltaX * enhed;
      const dy = e.deltaY * enhed;
      const p = tilSkaerm(e);
      if (e.ctrlKey || e.metaKey) {
        const faktor = Math.exp(-Math.max(-100, Math.min(100, dy)) / 100);
        setKamera((k) => zoomOmkring(k, faktor, p));
      } else setKamera((k) => panorer(k, -dx, -dy));
    };
    f.addEventListener('wheel', paaHjul, { passive: false });
    return () => f.removeEventListener('wheel', paaHjul);
  }, [tilSkaerm]);

  // --- Elementer ------------------------------------------------------------------------
  const sletElement = useCallback(
    (id: string) => {
      const alle = st.current.elementer;
      const el = alle[id];
      if (!el) return;
      const post: Aendring<E>[] = [{ id, foer: el, efter: null }];
      for (const [pid, p] of Object.entries(alle)) if (p.type === 'pil' && (p.fra === id || p.til === id)) post.push({ id: pid, foer: p, efter: null });
      for (const a of post) slet(a.id);
      gemHistorik(post);
      setValgt(null);
    },
    [slet, gemHistorik],
  );

  /** Flytter en seddel eller ramme fra tastaturet; en ramme tager sine sedler med, som når den trækkes. */
  const flytMedTastatur = useCallback(
    (id: string, dx: number, dy: number) => {
      const alle = st.current.elementer;
      const el = alle[id];
      if (!el || (el.type !== 'seddel' && el.type !== 'ramme')) return;
      const med: [string, E][] = [[id, el]];
      if (el.type === 'ramme')
        for (const [sid, se] of Object.entries(alle))
          if (se.type === 'seddel' && iBoks({ x: se.x + se.b / 2, y: se.y + se.h / 2 }, el)) med.push([sid, se]);
      const post: Aendring<E>[] = [];
      for (const [mid, m] of med) {
        const ny = flyttet(m, dx, dy);
        if (saet(mid, ny)) post.push({ id: mid, foer: m, efter: ny });
      }
      if (post.length) gemHistorik(post);
    },
    [saet, gemHistorik],
  );

  /** Ændrer størrelsen fra nederste højre hjørne, inden for grænserne i SPEC.md 2.1, og kan fortrydes. */
  const skalerMedTastatur = useCallback(
    (id: string, db: number, dh: number) => {
      const el = st.current.elementer[id];
      if (!el || (el.type !== 'seddel' && el.type !== 'ramme')) return;
      const graense = STOERRELSE[el.type];
      const klem = (v: number) => Math.min(graense.max, Math.max(graense.min, afrund(v)));
      const ny = { ...el, b: klem(el.b + db), h: klem(el.h + dh) };
      if (ny.b === el.b && ny.h === el.h) return;
      if (saet(id, ny)) {
        gemHistorik([{ id, foer: el, efter: ny }]);
        setBesked(s.stoerrelse(Math.round(ny.b), Math.round(ny.h)));
      }
    },
    [saet, gemHistorik, s],
  );

  const afslutRedigering = useCallback(
    (tastatur = false) => {
      const r = st.current.redigering;
      if (!r || afsluttet.current === r) return;
      afsluttet.current = r;
      const efter = st.current.elementer[r.id] ?? null;
      gemHistorik([{ id: r.id, foer: r.foer, efter }]);
      setRedigering(null);
      setVaerktoej('vaelg');
      // Fra tastaturet: fokus tilbage på sedlen, så man kan fortsætte derfra.
      if (tastatur)
        requestAnimationFrame(() => fladeRef.current?.querySelector<HTMLElement>(`[data-fokus="${r.id}"]`)?.focus());
    },
    [gemHistorik],
  );

  const anvend = useCallback(
    (liste: Anvendelse<E>[] | null) => {
      if (!liste) return;
      setRedigering(null);
      // Kun egne ændringer: har en anden ændret eller slettet elementet siden, røres det ikke.
      const nu = rumElementer.current;
      const anvendt = liste.filter(({ id, forventet }) => samme(nu[id] ?? null, forventet));
      for (const { id, vaerdi } of anvendt) {
        if (vaerdi) saet(id, vaerdi);
        else slet(id);
      }
      setValgt((v) => (v && anvendt.some((a) => a.id === v && !a.vaerdi) ? null : v));
      setHistorikVersion((v) => v + 1);
    },
    [saet, slet],
  );
  const fortryd = useCallback(() => anvend(historik.current.fortryd()), [anvend]);
  const gentag = useCallback(() => anvend(historik.current.gentag()), [anvend]);

  const vaelgVaerktoej = useCallback((v: Vaerktoej) => {
    setVaerktoej(v);
    if (v !== 'vaelg') setValgt(null);
  }, []);

  // --- Tastatur ---------------------------------------------------------------------------
  useEffect(() => {
    const paaTast = (e: KeyboardEvent) => {
      if (erTekstfelt(e.target) || e.altKey) return;
      const mod = e.ctrlKey || e.metaKey;
      const tast = e.key.toLowerCase();
      if (mod) {
        if (!FLAGS.fortryd) return;
        if (tast === 'z' && !e.shiftKey) {
          e.preventDefault();
          fortryd();
        } else if ((tast === 'z' && e.shiftKey) || tast === 'y') {
          e.preventDefault();
          gentag();
        }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const v = st.current.valgt;
        if (v) {
          e.preventDefault();
          sletElement(v);
        }
        return;
      }
      if (e.key === 'Escape') {
        setValgt(null);
        setVaerktoej('vaelg');
        return;
      }
      if (!FLAGS.genveje) return;
      // Shift+1 (tasten, ikke tegnet, som afhænger af tastaturets layout): vis hele tavlen.
      if (e.code === 'Digit1' && e.shiftKey) {
        e.preventDefault();
        zoomTilIndhold();
        return;
      }
      const genvej: Record<string, () => void> = {
        v: () => vaelgVaerktoej('vaelg'),
        n: () => vaelgVaerktoej('seddel'),
        a: () => vaelgVaerktoej('pil'),
        '+': () => zoomKnap(ZOOM_TRIN),
        '=': () => zoomKnap(ZOOM_TRIN),
        '-': () => zoomKnap(1 / ZOOM_TRIN),
        '0': () => zoom100(),
      };
      if (FLAGS.rammer) genvej.f = () => vaelgVaerktoej('ramme');
      if (FLAGS.pen) genvej.p = () => vaelgVaerktoej('pen');
      const h = genvej[e.key] ?? genvej[tast];
      if (h) {
        e.preventDefault();
        h();
      }
    };
    addEventListener('keydown', paaTast);
    return () => removeEventListener('keydown', paaTast);
  }, [fortryd, gentag, sletElement, vaelgVaerktoej, zoomKnap, zoom100, zoomTilIndhold]);

  // --- Markører: skjul efter 5 sekunders stilhed --------------------------------------------
  const harMarkoerer = FLAGS.markoerer && Object.keys(rum.markoerer).length > 0;
  useEffect(() => {
    if (!harMarkoerer) return;
    const t = setInterval(() => setNu(Date.now()), 1000);
    return () => clearInterval(t);
  }, [harMarkoerer]);

  // --- Pointer ------------------------------------------------------------------------------
  /** Den øverste seddel, ellers den mindste ramme, under et verdenspunkt. */
  const ramt = useCallback((v: Punkt): string | null => {
    const alle = Object.entries(st.current.elementer);
    for (let i = alle.length - 1; i >= 0; i--) {
      const [id, el] = alle[i] as [string, E];
      if (el.type === 'seddel' && iBoks(v, el)) return id;
    }
    let bedst: string | null = null;
    let areal = Infinity;
    for (const [id, el] of alle)
      if (el.type === 'ramme' && iBoks(v, el) && el.b * el.h < areal) {
        bedst = id;
        areal = el.b * el.h;
      }
    return bedst;
  }, []);

  const afslutGestus = useCallback(
    (g: Gestus, e: { clientX: number; clientY: number } | null) => {
      const { kamera: k, elementer: alle } = st.current;
      if (g.t === 'flyt') {
        if (g.flyttet)
          gemHistorik(
            Object.keys(g.sidst).map((id) => {
              const o = g.orig[id] ?? null;
              const efter = g.sidst[id] ?? null;
              // Før = det samme element på sin gamle plads (andres samtidige tekstændringer bevares).
              const foer = o && efter && (efter.type === 'seddel' || efter.type === 'ramme') && (o.type === 'seddel' || o.type === 'ramme') ? { ...efter, x: o.x, y: o.y } : o;
              return { id, foer, efter };
            }),
          );
        else if (e) {
          // Et tryk: vælg, og to tryk på samme seddel/ramme åbner redigeringen.
          const tid = Date.now();
          const forrige = sidsteTap.current;
          const el = alle[g.id];
          if (forrige && forrige.id === g.id && tid - forrige.tid < DOBBELT_MS && el && (el.type === 'seddel' || el.type === 'ramme')) {
            sidsteTap.current = null;
            setRedigering({ id: g.id, foer: el });
          } else sidsteTap.current = { id: g.id, tid };
        }
      } else if (g.t === 'panorer') {
        if (!g.flyttet) setValgt(null);
      } else if (g.t === 'seddel' && e) {
        const v = skaermTilVerden(k, tilSkaerm(e));
        const id = nytId();
        const el: Seddel = { type: 'seddel', x: klemKoord(v.x - SEDDEL_B / 2), y: klemKoord(v.y - SEDDEL_H / 2), b: SEDDEL_B, h: SEDDEL_H, tekst: '', farve: 'gul' };
        if (saet(id, el)) {
          setValgt(id);
          setRedigering({ id, foer: null });
        }
      } else if (g.t === 'pil') {
        setForhaand(null);
        let til: string | null = null;
        if (e) {
          const maal = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-el]')?.dataset.el;
          const mEl = maal ? alle[maal] : undefined;
          til = maal && mEl && (mEl.type === 'seddel' || mEl.type === 'ramme') ? maal : ramt(skaermTilVerden(k, tilSkaerm(e)));
        }
        if (til && til !== g.fra && alle[g.fra]) {
          const id = nytId();
          const pil: Pil = { type: 'pil', fra: g.fra, til };
          if (saet(id, pil)) {
            gemHistorik([{ id, foer: null, efter: pil }]);
            setValgt(id);
          }
        }
        setVaerktoej('vaelg');
      } else if (g.t === 'ramme') {
        setForhaand(null);
        if (e) {
          const slut = skaermTilVerden(k, tilSkaerm(e));
          let r = rektangel(g.startV, slut);
          if (r.b < 40 || r.h < 40) r = { x: g.startV.x - RAMME_STD.b / 2, y: g.startV.y - RAMME_STD.h / 2, ...RAMME_STD };
          const id = nytId();
          const ramme: Ramme = {
            type: 'ramme',
            x: klemKoord(r.x),
            y: klemKoord(r.y),
            b: Math.min(20_000, Math.max(40, afrund(r.b))),
            h: Math.min(20_000, Math.max(40, afrund(r.h))),
            titel: s.nyRamme,
          };
          if (saet(id, ramme)) {
            setValgt(id);
            setRedigering({ id, foer: null });
          }
        } else setVaerktoej('vaelg');
      } else if (g.t === 'pen') {
        gemHistorik(Object.entries(g.sidst).map(([id, el]) => ({ id, foer: null, efter: el })));
      } else if (g.t === 'skaler') {
        // Før = det samme element med den gamle størrelse (andres samtidige ændringer bevares).
        if (g.flyttet && g.sidst) gemHistorik([{ id: g.id, foer: { ...g.sidst, b: g.orig.b, h: g.orig.h }, efter: g.sidst }]);
      }
    },
    [gemHistorik, ramt, saet, s.nyRamme, tilSkaerm],
  );

  const paaNed = (e: RPointerEvent<HTMLDivElement>) => {
    const maal = e.target as HTMLElement;
    if (maal.closest('[data-kontrol]') || erTekstfelt(maal)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Ingen musekompatible events: fokus flyttes ikke, og intet markeres.
    e.preventDefault();
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
    if (st.current.redigering) {
      afslutRedigering();
      return;
    }
    const f = fladeRef.current;
    try {
      f?.setPointerCapture(e.pointerId);
    } catch {
      // Syntetiske events har ingen aktiv pointer; det er fint.
    }
    const p = tilSkaerm(e);
    if (e.pointerType === 'touch') {
      touch.current.set(e.pointerId, p);
      if (touch.current.size >= 2) {
        const g = gestus.current?.g;
        if (g?.t === 'pen') {
          for (const id of Object.keys(g.sidst)) slet(id);
        } else if (g) afslutGestus(g, null);
        gestus.current = { pointerId: -1, g: { t: 'knib' } };
        return;
      }
    }
    if (gestus.current) return;
    const { kamera: k, elementer: alle, vaerktoej: v } = st.current;
    const vp = skaermTilVerden(k, p);
    const elId = maal.closest<HTMLElement>('[data-el]')?.dataset.el ?? null;
    const el = elId ? alle[elId] : undefined;
    const hId = maal.closest<HTMLElement>('[data-haandtag]')?.dataset.haandtag ?? null;
    const hEl = hId ? alle[hId] : undefined;
    let g: Gestus;
    if (v === 'vaelg' && hId && hEl && (hEl.type === 'seddel' || hEl.type === 'ramme'))
      g = { t: 'skaler', id: hId, startS: p, orig: hEl, sidst: null, flyttet: false };
    else if (v === 'seddel') g = { t: 'seddel', startS: p };
    else if (v === 'pil') {
      const fra = el && (el.type === 'seddel' || el.type === 'ramme') ? (elId as string) : ramt(vp);
      if (fra) {
        g = { t: 'pil', fra };
        setForhaand({ pil: { fra, til: vp } });
      } else g = { t: 'panorer', sidst: p, startS: p, flyttet: false };
    } else if (v === 'ramme' && FLAGS.rammer) {
      g = { t: 'ramme', startV: vp };
      setForhaand({ ramme: { a: vp, b: vp } });
    } else if (v === 'pen' && FLAGS.pen) {
      const id = nytId();
      const { penFarve: farve, penTykkelse: tykkelse } = st.current;
      const streg: Streg = { type: 'streg', punkter: [klemKoord(vp.x), klemKoord(vp.y)], farve, tykkelse };
      const ok = saet(id, streg);
      g = { t: 'pen', id, raa: [...streg.punkter], sidst: ok ? { [id]: streg } : {}, farve, tykkelse };
    } else if (elId && el) {
      setValgt(elId);
      const orig: Record<string, E> = { [elId]: el };
      if (el.type === 'ramme') {
        // Sedler, hvis midtpunkt ligger i rammen, flytter med.
        for (const [sid, se] of Object.entries(alle))
          if (se.type === 'seddel' && iBoks({ x: se.x + se.b / 2, y: se.y + se.h / 2 }, el)) orig[sid] = se;
      }
      g = { t: 'flyt', startS: p, orig, sidst: { ...orig }, flyttet: false, id: elId };
    } else g = { t: 'panorer', sidst: p, startS: p, flyttet: false };
    gestus.current = { pointerId: e.pointerId, g };
  };

  const paaFlyt = (e: RPointerEvent<HTMLDivElement>) => {
    const p = tilSkaerm(e);
    const k = st.current.kamera;
    if (FLAGS.markoerer && rum.id && e.pointerType !== 'touch') {
      const v = skaermTilVerden(k, p);
      sendMarkoer(afrund(v.x), afrund(v.y));
    }
    const aktiv = gestus.current;
    if (e.pointerType === 'touch' && touch.current.has(e.pointerId)) {
      const foer = touch.current.get(e.pointerId) as Punkt;
      if (aktiv?.g.t === 'knib' && touch.current.size >= 2) {
        const [a, b] = [...touch.current.entries()];
        if (a && b) {
          const par = (q: [number, Punkt]): Punkt => (q[0] === e.pointerId ? p : q[1]);
          const foerPar: [Punkt, Punkt] = [a[0] === e.pointerId ? foer : a[1], b[0] === e.pointerId ? foer : b[1]];
          setKamera((kk) => knib(kk, foerPar, [par(a), par(b)]));
        }
      }
      touch.current.set(e.pointerId, p);
      if (aktiv?.g.t === 'knib') return;
    }
    if (!aktiv || aktiv.pointerId !== e.pointerId) return;
    const g = aktiv.g;
    if (g.t === 'panorer') {
      if (!g.flyttet && Math.hypot(p.x - g.startS.x, p.y - g.startS.y) < FLYT_TAERSKEL) return;
      g.flyttet = true;
      const dx = p.x - g.sidst.x;
      const dy = p.y - g.sidst.y;
      g.sidst = p;
      setKamera((kk) => panorer(kk, dx, dy));
    } else if (g.t === 'flyt') {
      if (!g.flyttet && Math.hypot(p.x - g.startS.x, p.y - g.startS.y) < FLYT_TAERSKEL) return;
      g.flyttet = true;
      const dx = (p.x - g.startS.x) / k.zoom;
      const dy = (p.y - g.startS.y) / k.zoom;
      const nu = st.current.elementer;
      for (const [id, el] of Object.entries(g.orig)) {
        const aktuel = nu[id];
        if (!aktuel) {
          // Slettet af en anden under trækket: genopliv det ikke.
          delete g.sidst[id];
          continue;
        }
        // Positionen regnes fra startpladsen, resten (tekst, farve, titel) tages fra den
        // aktuelle værdi, så en andens samtidige ændring ikke overskrives.
        const ny =
          (aktuel.type === 'seddel' || aktuel.type === 'ramme') && (el.type === 'seddel' || el.type === 'ramme')
            ? { ...aktuel, x: klemKoord(el.x + dx), y: klemKoord(el.y + dy) }
            : flyttet(el, dx, dy);
        if (saet(id, ny)) g.sidst[id] = ny;
      }
    } else if (g.t === 'skaler') {
      if (!g.flyttet && Math.hypot(p.x - g.startS.x, p.y - g.startS.y) < FLYT_TAERSKEL) return;
      g.flyttet = true;
      const aktuel = st.current.elementer[g.id];
      if (!aktuel || aktuel.type !== g.orig.type || (aktuel.type !== 'seddel' && aktuel.type !== 'ramme')) return;
      const graense = STOERRELSE[aktuel.type];
      const klem = (v: number) => Math.min(graense.max, Math.max(graense.min, afrund(v)));
      const ny = { ...aktuel, b: klem(g.orig.b + (p.x - g.startS.x) / k.zoom), h: klem(g.orig.h + (p.y - g.startS.y) / k.zoom) };
      if (saet(g.id, ny)) g.sidst = ny;
    } else if (g.t === 'pil') {
      setForhaand({ pil: { fra: g.fra, til: skaermTilVerden(k, p) } });
    } else if (g.t === 'ramme') {
      setForhaand({ ramme: { a: g.startV, b: skaermTilVerden(k, p) } });
    } else if (g.t === 'pen') {
      const v = skaermTilVerden(k, p);
      const n = g.raa.length;
      if (Math.hypot(v.x - (g.raa[n - 2] ?? 0), v.y - (g.raa[n - 1] ?? 0)) < 1.5 / k.zoom) return;
      if (n + 2 > PEN_SEGMENT) {
        // Lange streger deles op i flere elementer, så hverken forenklingen ved hver bevægelse
        // eller elementets størrelse (højst 64 KiB pr. besked) vokser med stregens længde.
        g.id = nytId();
        g.raa = [g.raa[n - 2] ?? 0, g.raa[n - 1] ?? 0];
      }
      g.raa.push(klemKoord(v.x), klemKoord(v.y));
      const punkter = forenkl(g.raa, 0.6 / k.zoom).map(afrund);
      const streg: Streg = { type: 'streg', punkter, farve: g.farve, tykkelse: g.tykkelse };
      if (saet(g.id, streg)) g.sidst[g.id] = streg;
    }
  };

  const paaOp = (e: RPointerEvent<HTMLDivElement>, annulleret = false) => {
    if (e.pointerType === 'touch') {
      touch.current.delete(e.pointerId);
      if (gestus.current?.g.t === 'knib') {
        if (touch.current.size === 0) gestus.current = null;
        return;
      }
    }
    const aktiv = gestus.current;
    if (!aktiv || aktiv.pointerId !== e.pointerId) return;
    gestus.current = null;
    afslutGestus(aktiv.g, annulleret ? null : e);
  };

  // --- Deling og eksport ----------------------------------------------------------------------
  async function del() {
    if (deler === 'ja') return;
    setDeler('ja');
    try {
      await rum.del();
      setDeler('nej');
    } catch {
      setDeler('fejl');
    }
  }

  async function eksporter(type: 'png' | 'pdf') {
    setEksportFejl(false);
    try {
      if (type === 'png') await hentPng(elementer);
      else await hentPdf(elementer);
    } catch {
      setEksportFejl(true);
    }
  }

  // --- Tegning ------------------------------------------------------------------------------
  const alle = Object.entries(elementer);
  // Hjælpen til en tom tavle vises kun, når tavlens indhold er kendt: mens et delt rum forbinder,
  // er tavlen ikke tom, den er bare ikke hentet endnu.
  const tom = alle.length === 0 && (rum.status === 'lokal' || rum.status === 'forbundet');
  const rammer = alle.filter((a): a is [string, Ramme] => a[1].type === 'ramme');
  const sedler = alle.filter((a): a is [string, Seddel] => a[1].type === 'seddel');
  const streger = alle.filter((a): a is [string, Streg] => a[1].type === 'streg');
  const pile = alle.filter((a): a is [string, Pil] => a[1].type === 'pil');
  const valgtEl = valgt ? elementer[valgt] : undefined;
  const verdenStil = { transform: `translate(${-kamera.x * kamera.zoom}px, ${-kamera.y * kamera.zoom}px) scale(${kamera.zoom})` };
  const svgTransform = `matrix(${kamera.zoom} 0 0 ${kamera.zoom} ${-kamera.x * kamera.zoom} ${-kamera.y * kamera.zoom})`;
  const gitter = 24 * kamera.zoom;
  const markoerer = FLAGS.markoerer ? Object.entries(rum.markoerer).filter(([, m]) => Date.now() - m.set < MARKOER_SYNLIG_MS) : [];
  const forhaandPil = forhaand?.pil ? elementBoks(elementer[forhaand.pil.fra]) : null;
  const cursor = vaerktoej === 'vaelg' ? 'cursor-default' : 'cursor-crosshair';

  // Kontekstlinjen. Sedlens farver står over sedlen eller under den, hvis der ikke er plads over,
  // inden for den del af fladen, som værktøjerne ikke dækker. Pennens farver: på telefon lige over
  // værktøjerne i bunden, ellers øverst til venstre.
  let kontekstStil: CSSProperties;
  // Telefon på højkant: værktøjerne i bunden (og ingen i siderne), så pennens farver står lige over dem.
  const penNede = vaerktoej === 'pen' && FLAGS.pen && reserve.bund > 0 && reserve.venstre === 0;
  // Værktøjets hjælp står over pennens farver, når de er i bunden: én eller to rækker af knapper.
  const penRaekker = PEN_LINJE_B > reserve.b - 16 ? 2 : 1;
  const hjaelpBund = reserve.bund + 12 + (penNede ? penRaekker * 44 + (penRaekker - 1) * 4 + 6 + 8 : 0);
  if (vaerktoej === 'pen' && FLAGS.pen) {
    kontekstStil =
      penNede
        ? { bottom: reserve.bund + 8, left: '50%', transform: 'translateX(-50%)', width: 'max-content', maxWidth: 'calc(100% - 1rem)' }
        : { top: reserve.top + 8, left: reserve.venstre + 8, maxWidth: `calc(100% - ${reserve.venstre + reserve.hoejre + 16}px)` };
  } else if (valgtEl?.type === 'seddel') {
    const p = verdenTilSkaerm(kamera, valgtEl);
    const top = p.y;
    const bund = p.y + valgtEl.h * kamera.zoom;
    const min = reserve.top + 8;
    const max = reserve.h - reserve.bund - 8 - KONTEKST.h;
    const over = top - KONTEKST.luft - KONTEKST.h;
    const under = bund + KONTEKST.luftUnder;
    // Er der hverken plads over eller under (en seddel, der fylder hele højden), står linjen
    // øverst; så dækker den det mindst mulige af sedlen.
    const y = over >= min ? over : under <= max ? under : Math.max(min, Math.min(max, over));
    const x = Math.max(reserve.venstre + 8, Math.min(reserve.b - reserve.hoejre - 8 - KONTEKST.b, p.x));
    kontekstStil = { top: y, left: Math.max(8, x) };
  } else kontekstStil = {};

  return (
    // Layoutet (fire former efter skærmens størrelse) står i index.css under .tavle.
    <section ref={tavleRef} data-testid="tavle" aria-label={s.tavle} className="tavle">
      {/* Status, deltagere og deling på én række: status brydes inde i sin pille, og på telefon er
          linkfeltet skjult (Kopiér link er nok, og feltet kommer frem, hvis kopieringen fejler).
          På brede skærme opløses rækken, og værktøjslinjen står mellem de to halvdele. */}
      <div className="tavle-top" data-overlay="">
        <div className="tavle-status">
          <Status status={rum.status} tekst={s.status[rum.status]} />
          {FLAGS.markoerer && (
            <span data-testid="deltagere" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md px-2 text-sm text-muted" title={s.deltagere(rum.antal)}>
              <IkonPerson />
              <span aria-hidden="true" className="tabular-nums text-ink">
                {rum.antal}
              </span>
              <span className="sr-only">{s.deltagere(rum.antal)}</span>
            </span>
          )}
        </div>
        <div className="tavle-del">
          {!rum.id ? (
            <button
              type="button"
              data-testid="opret-tavle"
              onClick={() => void del()}
              disabled={deler === 'ja'}
              className="min-h-11 rounded-md bg-ink px-4 text-sm font-medium text-paper hover:opacity-90 disabled:opacity-60"
            >
              {deler === 'ja' ? s.deler : s.del}
            </button>
          ) : (
            <>
              <label htmlFor={`${uid}-link`} className="sr-only">
                {s.link}
              </label>
              {/* 16 px på touch, så iOS ikke zoomer ind, når feltet får fokus. */}
              <input
                id={`${uid}-link`}
                data-testid="tavle-link"
                data-vis={visLink ? 'true' : 'false'}
                readOnly
                value={rum.link ?? ''}
                onFocus={(e) => e.currentTarget.select()}
                className="tavle-link-felt min-h-11 rounded-md border border-line bg-field px-3 text-sm text-ink beroering:text-base"
              />
              <button
                type="button"
                onClick={() => {
                  // Uden udklipsholder (fx uden https) markeres linket, så det kan kopieres i hånden.
                  const markerLink = () => {
                    setKopieret(0);
                    setVisLink(true);
                    requestAnimationFrame(() => document.getElementById(`${uid}-link`)?.focus());
                  };
                  const udklip = navigator.clipboard;
                  if (!udklip) return markerLink();
                  udklip.writeText(rum.link ?? '').then(() => setKopieret(Date.now()), markerLink);
                }}
                className="min-h-11 min-w-[6.75rem] shrink-0 whitespace-nowrap rounded-md border border-line px-3 text-sm text-ink hover:bg-surface"
              >
                {kopieret > 0 ? s.kopieret : s.kopier}
              </button>
              <span role="status" className="sr-only">
                {kopieret > 0 ? s.linkKopieret : ''}
              </span>
            </>
          )}
        </div>
      </div>
      {/* Beskeder får deres egen række; uden beskeder fylder den intet (:empty). */}
      <div className="tavle-besked">
        {deler === 'fejl' && !rum.id && (
          <p role="alert" className="rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink">
            {s.delFejl}
          </p>
        )}
        {fuld && (
          <p role="alert" data-testid="tavle-fuld" className="rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink">
            {s.fuld}
          </p>
        )}
        {eksportFejl && (
          <p role="alert" className="rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink">
            {s.eksportFejl}
          </p>
        )}
      </div>

      {/* Grupperne brydes som helhed. På telefon svæver de over fladen (se .tavle-linje i index.css). */}
      {/* Ét Tab-stop; piletaster, Home og End flytter mellem knapperne (WAI-ARIA toolbar). */}
      <div ref={linjeRef} role="toolbar" aria-label={s.vaerktoejer} onKeyDown={linjeTast} onFocus={linjeFokuseret} className="tavle-linje">
        <Gruppe navn="vaerktoej">
          <Knap id="vaerktoej-vaelg" label={s.vaelg} aktiv={vaerktoej === 'vaelg'} onClick={() => vaelgVaerktoej('vaelg')}>
            <IkonVaelg />
          </Knap>
          <Knap id="vaerktoej-seddel" label={s.seddel} aktiv={vaerktoej === 'seddel'} onClick={() => vaelgVaerktoej('seddel')}>
            <IkonSeddel />
          </Knap>
          <Knap id="vaerktoej-pil" label={s.pil} aktiv={vaerktoej === 'pil'} onClick={() => vaelgVaerktoej('pil')}>
            <IkonPil />
          </Knap>
          {FLAGS.rammer && (
            <Knap id="vaerktoej-ramme" label={s.ramme} aktiv={vaerktoej === 'ramme'} onClick={() => vaelgVaerktoej('ramme')}>
              <IkonRamme />
            </Knap>
          )}
          {FLAGS.pen && (
            <Knap id="vaerktoej-pen" label={s.pen} aktiv={vaerktoej === 'pen'} onClick={() => vaelgVaerktoej('pen')}>
              <IkonPen />
            </Knap>
          )}
        </Gruppe>
        {/* Slet og historik i én bakke. */}
        <Gruppe navn="historik">
          <Knap id="slet" label={s.slet} disabled={!valgtEl} onClick={() => valgt && sletElement(valgt)}>
            <IkonSlet />
          </Knap>
          {FLAGS.fortryd && (
            <>
              <Knap id="fortryd" label={s.fortryd} disabled={!historik.current.kanFortryde} onClick={fortryd}>
                <IkonFortryd />
              </Knap>
              <Knap id="gentag" label={s.gentag} disabled={!historik.current.kanGentage} onClick={gentag}>
                <IkonGentag />
              </Knap>
            </>
          )}
        </Gruppe>
        <Gruppe navn="zoom">
          <Knap id="zoom-ud" label={s.zoomUd} onClick={() => zoomKnap(1 / ZOOM_TRIN)}>
            <IkonMinus />
          </Knap>
          <button
            type="button"
            data-testid="zoom"
            onClick={zoom100}
            title={s.nulstilZoom}
            aria-label={`${s.zoom} ${Math.round(kamera.zoom * 100)} %. ${s.nulstilZoom}`}
            className="tavle-zoomtal min-h-11 rounded-[10px] px-1 text-sm font-medium tabular-nums text-ink transition-colors hover:bg-paper focus-visible:outline-offset-[-3px]"
          >
            {Math.round(kamera.zoom * 100)} %
          </button>
          <Knap id="zoom-ind" label={s.zoomInd} onClick={() => zoomKnap(ZOOM_TRIN)}>
            <IkonPlus />
          </Knap>
          <Knap id="zoom-tilpas" label={s.zoomTilpas} disabled={alle.length === 0} onClick={zoomTilIndhold}>
            <IkonTilpas />
          </Knap>
        </Gruppe>
        <Gruppe navn="eksport">
          <Knap id="hent-png" label={s.hentPng} onClick={() => void eksporter('png')}>
            <IkonHent tekst="PNG" />
          </Knap>
          {FLAGS.pdf && (
            <Knap id="hent-pdf" label={s.hentPdf} onClick={() => void eksporter('pdf')}>
              <IkonHent tekst="PDF" />
            </Knap>
          )}
        </Gruppe>
      </div>

      <div
        ref={fladeRef}
        data-testid="flade"
        aria-label={s.flade}
        aria-describedby={`${uid}-hjaelp`}
        role="application"
        onPointerDown={paaNed}
        onPointerMove={paaFlyt}
        onPointerUp={(e) => paaOp(e)}
        onPointerCancel={(e) => paaOp(e, true)}
        // Mistes pointer-capture (fx ved skift af vindue), afsluttes gestussen, så den ikke hænger.
        onLostPointerCapture={(e) => paaOp(e, true)}
        onContextMenu={(e) => e.preventDefault()}
        // isolate: fladens egne lag (sedler, hjælp, kontekstlinje) bliver under de svævende værktøjer.
        className={`tavle-flade relative isolate touch-none select-none overflow-hidden rounded-lg border border-line ${cursor}`}
        style={{
          backgroundColor: FLADE,
          backgroundImage: 'radial-gradient(circle, rgba(100,116,139,0.28) 1px, transparent 1.2px)',
          backgroundSize: `${gitter}px ${gitter}px`,
          backgroundPosition: `${-kamera.x * kamera.zoom}px ${-kamera.y * kamera.zoom}px`,
        }}
      >
        <p id={`${uid}-hjaelp`} className="sr-only">
          {s.hjaelp}
        </p>
        {/* Én fælles hjælpetekst til alle sedler, så den ikke indgår i sedlernes eget tekstindhold. */}
        <p id={`${uid}-seddelhjaelp`} className="sr-only">
          {s.seddelHjaelp}
        </p>
        <p id={`${uid}-rammehjaelp`} className="sr-only">
          {s.rammeHjaelp}
        </p>
        <p role="status" className="sr-only">
          {besked}
        </p>
        {/* Rammer bag alt andet. Kun titlen fanger klik, så man kan panorere inde i en ramme. */}
        <div className="pointer-events-none absolute left-0 top-0 origin-top-left" style={verdenStil}>
          {rammer.map(([id, r]) => (
            <RammeVisning
              key={id}
              id={id}
              r={r}
              valgt={valgt === id}
              redigerer={redigering?.id === id}
              s={s}
              zoom={kamera.zoom}
              haandtag={valgt === id && vaerktoej === 'vaelg' && redigering?.id !== id}
              hjaelpId={`${uid}-rammehjaelp`}
              onTitel={(titel) => saet(id, { ...r, titel })}
              onFaerdig={afslutRedigering}
              onVaelg={() => setValgt(id)}
              onRediger={() => {
                setValgt(id);
                setRedigering({ id, foer: r });
              }}
              onFlyt={(dx, dy) => flytMedTastatur(id, dx, dy)}
              onSkaler={(db, dh) => skalerMedTastatur(id, db, dh)}
            />
          ))}
        </div>

        <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <g transform={svgTransform}>
            {streger.map(([id, st2]) => (
              <g key={id} data-testid="streg" data-el={id} data-valgt={valgt === id ? 'true' : 'false'}>
                <path d={stregSti(st2.punkter)} fill="none" stroke="transparent" strokeWidth={Math.max(st2.tykkelse, 14 / kamera.zoom)} strokeLinecap="round" strokeLinejoin="round" pointerEvents="stroke" />
                {valgt === id && (
                  <path d={stregSti(st2.punkter)} fill="none" stroke={VALGT} strokeOpacity={0.35} strokeWidth={st2.tykkelse + 8 / kamera.zoom} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
                )}
                <path d={stregSti(st2.punkter)} fill="none" stroke={STREG_FARVE[st2.farve]} strokeWidth={st2.tykkelse} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
              </g>
            ))}
            {pile.map(([id, p]) => {
              const a = elementBoks(elementer[p.fra]);
              const b = elementBoks(elementer[p.til]);
              if (!a || !b) return null;
              const { fra, til } = pilEnder(a, b);
              const [h0, h1, h2] = pilHoved(fra, til);
              const farve = valgt === id ? VALGT : PIL_FARVE;
              return (
                <g key={id} data-testid="pil" data-el={id} data-fra={p.fra} data-til={p.til} data-valgt={valgt === id ? 'true' : 'false'}>
                  <line x1={fra.x} y1={fra.y} x2={til.x} y2={til.y} stroke="transparent" strokeWidth={14 / kamera.zoom} pointerEvents="stroke" />
                  <line x1={fra.x} y1={fra.y} x2={til.x} y2={til.y} stroke={farve} strokeWidth={2.5} pointerEvents="none" />
                  <polygon points={`${h0.x},${h0.y} ${h1.x},${h1.y} ${h2.x},${h2.y}`} fill={farve} pointerEvents="none" />
                </g>
              );
            })}
            {forhaandPil && forhaand?.pil && (
              <line
                x1={forhaandPil.x + forhaandPil.b / 2}
                y1={forhaandPil.y + forhaandPil.h / 2}
                x2={forhaand.pil.til.x}
                y2={forhaand.pil.til.y}
                stroke={VALGT}
                strokeWidth={2 / kamera.zoom}
                strokeDasharray={`${6 / kamera.zoom} ${4 / kamera.zoom}`}
                pointerEvents="none"
              />
            )}
            {forhaand?.ramme && (
              <rect
                {...(() => {
                  const r = rektangel(forhaand.ramme.a, forhaand.ramme.b);
                  return { x: r.x, y: r.y, width: r.b, height: r.h };
                })()}
                fill="rgba(37,99,235,0.06)"
                stroke={VALGT}
                strokeWidth={1.5 / kamera.zoom}
                strokeDasharray={`${6 / kamera.zoom} ${4 / kamera.zoom}`}
                pointerEvents="none"
              />
            )}
          </g>
        </svg>

        <div className="absolute left-0 top-0 origin-top-left" style={verdenStil}>
          {sedler.map(([id, sd]) => (
            <SeddelVisning
              key={id}
              id={id}
              sd={sd}
              valgt={valgt === id}
              redigerer={redigering?.id === id}
              s={s}
              hjaelpId={`${uid}-seddelhjaelp`}
              zoom={kamera.zoom}
              vaelgVaerktoej={vaerktoej === 'vaelg'}
              onTekst={(tekst, h) => saet(id, { ...sd, tekst, h: Math.max(sd.h, Math.min(4_000, h)) })}
              onFaerdig={afslutRedigering}
              onVaelg={() => setValgt(id)}
              onRediger={() => {
                setValgt(id);
                setRedigering({ id, foer: sd });
              }}
              onFlyt={(dx, dy) => flytMedTastatur(id, dx, dy)}
              onSkaler={(db, dh) => skalerMedTastatur(id, db, dh)}
            />
          ))}
        </div>

        {markoerer.map(([cid, m]) => {
          const p = verdenTilSkaerm(kamera, m);
          return (
            <svg
              key={cid}
              data-testid="markoer"
              // Antallet af deltagere læses op ved siden af; markørerne er kun visuelle.
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 22 22"
              className="pointer-events-none absolute left-0 top-0 z-[5]"
              style={{ transform: `translate(${p.x}px, ${p.y}px)`, color: deltagerFarve(cid) }}
            >
              <path d="M2 2l16 7-7 2-2 7z" fill="currentColor" stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
          );
        })}

        {/* Første oplevelse: en blød pladsholder-seddel midt på en tom tavle. Den fanger ingen klik
            (pointer-events: none), så fladen under den virker som ellers, og den forsvinder med det
            første element eller så snart et andet værktøj vælges. */}
        {tom && vaerktoej === 'vaelg' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center p-4"
            style={{ paddingTop: reserve.top + 12, paddingBottom: reserve.bund + 12, paddingLeft: reserve.venstre + 12, paddingRight: reserve.hoejre + 12 }}
          >
            <div className="tavle-tom w-[min(22rem,100%)] -rotate-[0.6deg] rounded-sm border-2 border-dashed border-[#c9a227] bg-[#fef9e3]/85 px-5 py-4 text-[#1e293b]">
              <p className="text-lg font-semibold">{s.tomTitel}</p>
              <ul className="mt-2 space-y-2 text-[0.9375rem] leading-snug">
                {s.tomTrin.map((t) => (
                  <li key={t.tast} className="flex items-start gap-2.5">
                    {/* Tastegenvejen med mus og tastatur; på touch værktøjets ikon i stedet. */}
                    <kbd className="mt-px inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded border border-[#94a3b8] border-b-2 bg-white font-sans text-xs font-semibold beroering:hidden">
                      {t.tast}
                    </kbd>
                    <span className="hidden size-6 shrink-0 items-center justify-center rounded border border-[#94a3b8] bg-white [&_svg]:size-4 beroering:inline-flex">
                      {t.tast === 'N' ? <IkonSeddel /> : <IkonPil />}
                    </span>
                    <span className="beroering:hidden">{t.tekst}</span>
                    <span className="hidden beroering:inline">{t.touch}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-[#475569] beroering:hidden">{s.tomFlytMus}</p>
              <p className="mt-3 hidden text-sm text-[#475569] beroering:block">{s.tomFlytTouch}</p>
            </div>
          </div>
        )}

        {/* Hvad det valgte værktøj gør, nederst på fladen over de svævende værktøjer (uden at fange klik). */}
        <div aria-live="polite" className="pointer-events-none absolute inset-x-0 z-10 flex justify-center px-3" style={{ bottom: hjaelpBund }}>
          {vaerktoej !== 'vaelg' && !redigering && (
            <p key={vaerktoej} className="tavle-hint max-w-full rounded-full bg-[#1e293b] px-4 py-2 text-center text-sm font-medium text-white shadow-md">
              <span className="beroering:hidden">{s.vaerktoejHjaelp[vaerktoej]}</span>
              <span className="hidden beroering:inline">{s.vaerktoejHjaelpTouch[vaerktoej]}</span>
            </p>
          )}
        </div>

        {/* Kontekstlinje: farver for den valgte seddel står ved sedlen (over den, ellers under), så den
            aldrig dækker det, man arbejder på. Pennens farver står i et hjørne fri af værktøjerne. */}
        {((vaerktoej === 'pen' && FLAGS.pen) || valgtEl?.type === 'seddel') && (
          <div
            data-kontrol=""
            data-testid="kontekst"
            className="absolute z-10 flex flex-wrap justify-center gap-1 rounded-xl [&_:focus-visible]:outline-[#1e293b] [&_:focus-visible]:outline-offset-[-3px] border border-[#cbd5e1] bg-white/95 p-0.5 shadow-md"
            style={kontekstStil}
          >
            {vaerktoej === 'pen' && FLAGS.pen ? (
              <>
                <div role="group" aria-label={s.penFarve} className="flex gap-1">
                  {STREG_FARVER.map((f) => (
                    <FarveKnap key={f} label={s.stregFarver[f]} farve={STREG_FARVE[f]} aktiv={penFarve === f} onClick={() => setPenFarve(f)} />
                  ))}
                </div>
                <div role="group" aria-label={s.tykkelse(penTykkelse)} className="flex gap-1">
                  {TYKKELSER.map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-label={s.tykkelse(t)}
                      title={s.tykkelse(t)}
                      aria-pressed={penTykkelse === t}
                      onClick={() => setPenTykkelse(t)}
                      className="inline-flex size-11 items-center justify-center rounded-[10px] text-[#1e293b] hover:bg-[#f1f5f9] aria-pressed:bg-[#e2e8f0] aria-pressed:ring-2 aria-pressed:ring-[#1e293b]"
                    >
                      <span className="block w-6 rounded-full bg-current" style={{ height: t }} />
                    </button>
                  ))}
                </div>
              </>
            ) : valgtEl?.type === 'seddel' && valgt ? (
              <div role="group" aria-label={s.seddelFarve} className="flex gap-1">
                {SEDDEL_FARVER.map((f) => (
                  <FarveKnap
                    key={f}
                    label={s.seddelFarver[f]}
                    farve={SEDDEL_FYLD[f]}
                    aktiv={valgtEl.farve === f}
                    onClick={() => {
                      const ny: Seddel = { ...valgtEl, farve: f as SeddelFarve };
                      if (saet(valgt, ny)) gemHistorik([{ id: valgt, foer: valgtEl, efter: ny }]);
                    }}
                  />
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}

function Status({ status, tekst }: { status: RumStatus; tekst: string }) {
  const prik: Record<RumStatus, string> = {
    lokal: 'bg-muted',
    forbinder: 'bg-lamp animate-pulse',
    forbundet: 'bg-[#16a34a]',
    afbrudt: 'bg-[#dc2626]',
    fuldt: 'bg-[#dc2626]',
  };
  return (
    <p
      data-testid="forbindelse"
      data-status={status}
      aria-live="polite"
      className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-md border border-line bg-surface px-3 py-1 text-sm leading-tight font-medium text-ink"
    >
      <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${prik[status]}`} />
      {tekst}
    </p>
  );
}

/** En bakke med knapper, der hører sammen (værktøjer, slet, historik, zoom, eksport). */
function Gruppe({ navn, children }: { navn: 'vaerktoej' | 'historik' | 'zoom' | 'eksport'; children: ReactNode }) {
  return (
    <div data-overlay="" className={`tavle-gruppe tavle-gruppe-${navn} rounded-xl border border-line bg-surface p-0.5`}>
      {children}
    </div>
  );
}

function Knap(props: { id: string; label: string; aktiv?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      data-testid={props.id}
      aria-label={props.label}
      title={props.label}
      {...(props.aktiv !== undefined ? { 'aria-pressed': props.aktiv } : {})}
      disabled={props.disabled ?? false}
      onClick={props.onClick}
      className="inline-flex size-11 items-center justify-center rounded-[10px] text-ink transition-colors duration-150 hover:bg-paper active:bg-paper/60 disabled:opacity-35 disabled:hover:bg-transparent aria-pressed:bg-ink aria-pressed:text-paper aria-pressed:hover:bg-ink focus-visible:outline-offset-[-3px] aria-pressed:focus-visible:outline-paper"
    >
      {props.children}
    </button>
  );
}

function FarveKnap({ label, farve, aktiv, onClick }: { label: string; farve: string; aktiv: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={aktiv}
      onClick={onClick}
      className="inline-flex size-11 items-center justify-center rounded-[10px] hover:bg-[#f1f5f9] aria-pressed:bg-[#e2e8f0] aria-pressed:ring-2 aria-pressed:ring-[#1e293b]"
    >
      <span className="block size-6 rounded-full border border-black/25" style={{ backgroundColor: farve }} />
    </button>
  );
}

/**
 * Tastaturet på en fokuseret seddel eller ramme: Enter/F2 retter, piletaster flytter (Shift: 5 gange
 * så langt), og Shift+Alt+piletaster ændrer størrelsen fra nederste højre hjørne, som håndtaget.
 * Delete og Backspace sletter via den globale genvej.
 */
function elementTast(
  e: ReactKeyboardEvent<HTMLElement>,
  h: { onRediger: () => void; onFlyt: (dx: number, dy: number) => void; onSkaler: (db: number, dh: number) => void },
): void {
  if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Enter' || e.key === 'F2') {
    e.preventDefault();
    h.onRediger();
    return;
  }
  const skaler = e.shiftKey && e.altKey;
  const trin = skaler ? SEDDEL_TRIN : e.shiftKey ? SEDDEL_TRIN * 5 : SEDDEL_TRIN;
  const retning: Record<string, [number, number]> = { ArrowLeft: [-trin, 0], ArrowRight: [trin, 0], ArrowUp: [0, -trin], ArrowDown: [0, trin] };
  const d = retning[e.key];
  if (!d) return;
  e.preventDefault();
  if (skaler) h.onSkaler(d[0], d[1]);
  else h.onFlyt(d[0], d[1]);
}

/**
 * Fokus på et tekstfelt, når redigeringen begynder, uden at browseren ruller siden for at vise det
 * (fladen har allerede flyttet elementet op, se redigeringId i Tool). Erstatter autoFocus.
 */
function useFokusUdenRul<T extends HTMLElement>(aktiv: boolean) {
  const ref = useRef<T | null>(null);
  useLayoutEffect(() => {
    if (aktiv) ref.current?.focus({ preventScroll: true });
  }, [aktiv]);
  return ref;
}

function SeddelVisning(props: {
  id: string;
  sd: Seddel;
  valgt: boolean;
  redigerer: boolean;
  s: Tekster;
  onTekst: (t: string, hoejde: number) => void;
  onFaerdig: (tastatur?: boolean) => void;
  onVaelg: () => void;
  onRediger: () => void;
  onFlyt: (dx: number, dy: number) => void;
  onSkaler: (db: number, dh: number) => void;
  hjaelpId: string;
  zoom: number;
  vaelgVaerktoej: boolean;
}) {
  const { id, sd, valgt, redigerer, s, hjaelpId } = props;
  const felt = useFokusUdenRul<HTMLTextAreaElement>(redigerer);
  return (
    <div
      data-testid="seddel"
      data-id={id}
      data-el={id}
      data-valgt={valgt ? 'true' : 'false'}
      // Sedlen kan nås og bruges med tastaturet: Tab for at vælge, Enter for at rette,
      // piletaster for at flytte og Delete (global genvej) for at slette.
      {...(redigerer
        ? {}
        : {
            tabIndex: 0,
            role: 'button',
            // Navnet er sedlens egen tekst (fra indholdet); en tom seddel får et navn her.
            ...(sd.tekst.trim() ? {} : { 'aria-label': s.seddelKnap('') }),
            'aria-describedby': hjaelpId,
            'aria-pressed': valgt,
          })}
      data-fokus={id}
      onFocus={redigerer ? undefined : props.onVaelg}
      onKeyDown={redigerer ? undefined : (e) => elementTast(e, props)}
      className={`seddel absolute flex flex-col rounded-[3px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] focus-visible:outline-solid ${props.vaelgVaerktoej && !redigerer ? 'cursor-grab active:cursor-grabbing' : ''} ${valgt ? 'outline-2 outline-offset-[3px] outline-[#2563eb] outline-solid' : ''}`}
      style={{ left: sd.x, top: sd.y, width: sd.b, height: sd.h, backgroundColor: SEDDEL_FYLD[sd.farve], color: BLAEK }}
      title={redigerer ? undefined : s.redigerTip}
    >
      {valgt && props.vaelgVaerktoej && !redigerer && <Haandtag id={id} zoom={props.zoom} label={s.skaler} />}
      {redigerer ? (
        <textarea
          ref={felt}
          data-testid="seddel-tekst"
          aria-label={s.seddelTekst}
          maxLength={2000}
          value={sd.tekst}
          onChange={(e) => {
            // Sedlen vokser med teksten, så intet bliver skjult. scrollHeight er i sedlens
            // egne enheder (zoom er en transform og påvirker ikke layoutet).
            const felt = e.currentTarget;
            props.onTekst(felt.value, felt.scrollHeight);
          }}
          onFocus={(e) => {
            const n = e.currentTarget.value.length;
            e.currentTarget.setSelectionRange(n, n);
          }}
          onBlur={() => props.onFaerdig()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              props.onFaerdig(true);
            }
          }}
          className="h-full w-full resize-none select-text bg-transparent p-3 text-base leading-snug outline-none"
          style={{ color: BLAEK }}
        />
      ) : (
        <p className="h-full overflow-hidden p-3 text-base leading-snug break-words whitespace-pre-wrap">
          {sd.tekst}
        </p>
      )}
    </div>
  );
}

/**
 * Håndtaget i det valgte elements nederste højre hjørne: træk for at ændre størrelsen.
 * Det har samme størrelse på skærmen uanset zoom, og trykfladen er 28 px med mus og 44 px på touch (synligt 12 px).
 * Gestussen håndteres af fladen (data-haandtag), så mus, pen og finger virker ens.
 */
function Haandtag({ id, zoom, label }: { id: string; zoom: number; label: string }) {
  return (
    <div
      data-testid="haandtag"
      data-haandtag={id}
      aria-hidden="true"
      title={label}
      className="pointer-events-auto absolute bottom-0 right-0 z-[1] flex size-7 cursor-nwse-resize items-center justify-center beroering:size-11"
      style={{ transform: `translate(50%, 50%) scale(${1 / zoom})` }}
    >
      <span className="block size-3 rounded-[3px] border-2 border-[#2563eb] bg-white shadow-sm" />
    </div>
  );
}

function RammeVisning(props: {
  id: string;
  r: Ramme;
  valgt: boolean;
  redigerer: boolean;
  s: Tekster;
  zoom: number;
  haandtag: boolean;
  hjaelpId: string;
  onTitel: (t: string) => void;
  onFaerdig: (tastatur?: boolean) => void;
  onVaelg: () => void;
  onRediger: () => void;
  onFlyt: (dx: number, dy: number) => void;
  onSkaler: (db: number, dh: number) => void;
}) {
  const { id, r, valgt, redigerer, s } = props;
  const felt = useFokusUdenRul<HTMLInputElement>(redigerer);
  return (
    <div
      data-testid="ramme"
      data-id={id}
      data-valgt={valgt ? 'true' : 'false'}
      className={`absolute rounded-md border-2 ${valgt ? 'border-[#2563eb]' : 'border-[#64748b]'}`}
      style={{ left: r.x, top: r.y, width: r.b, height: r.h, backgroundColor: 'rgba(148,163,184,0.12)' }}
    >
      {props.haandtag && <Haandtag id={id} zoom={props.zoom} label={s.skaler} />}
      {/* Titellinjen er rammens greb: den kan nås med Tab og bruges med tastaturet som en seddel. */}
      <div
        data-el={id}
        data-fokus={id}
        {...(redigerer
          ? {}
          : {
              tabIndex: 0,
              role: 'button',
              'aria-label': s.rammeKnap(r.titel),
              'aria-describedby': props.hjaelpId,
              'aria-pressed': valgt,
            })}
        onFocus={redigerer ? undefined : props.onVaelg}
        onKeyDown={redigerer ? undefined : (e) => elementTast(e, props)}
        className="pointer-events-auto flex items-center rounded-t-[4px] px-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] focus-visible:outline-solid"
        style={{ height: RAMME_TITEL_H, color: BLAEK }}
      >
        {redigerer ? (
          <input
            ref={felt}
            data-testid="ramme-titel-felt"
            aria-label={s.rammeTitel}
            maxLength={200}
            value={r.titel}
            onChange={(e) => props.onTitel(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={() => props.onFaerdig()}
            onKeyDown={(e) => {
              if (e.key === 'Escape' || e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                props.onFaerdig(true);
              }
            }}
            className="w-full min-w-0 rounded-sm bg-white/70 px-1 text-lg font-semibold outline-none"
            style={{ color: BLAEK }}
          />
        ) : (
          <span data-testid="ramme-titel" className="truncate text-lg font-semibold">
            {r.titel}
          </span>
        )}
      </div>
    </div>
  );
}
