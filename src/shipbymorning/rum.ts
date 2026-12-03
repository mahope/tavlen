// Rammens klient til et realtidsrum (klasse B, docs/klasse-b.md). Builderne bruger useRum()
// og ændrer ikke filen. Local-first: uden rum (eller uden forbindelse) virker værktøjet
// lokalt i browseren; når et rum er åbent, deles ændringer med de andre i rummet.
// Rum-id'et står i URL'ens fragment (#rum=<id>), så det aldrig sendes i en Referer.
// Ændringer går gennem en udbakke (worker/ramme/udbakke.ts): de samles til én besked pr.
// element, droseles under rummets rate limit og gemmes, mens forbindelsen er væk.
import { useCallback, useEffect, useRef, useState } from 'react';
import { RUM_ID, type Element, type KlientBesked, type ServerBesked } from '../../worker/ramme/protokol';
import { Udbakke } from '../../worker/ramme/udbakke';

export type RumStatus = 'lokal' | 'forbinder' | 'forbundet' | 'afbrudt' | 'fuldt';

export interface Markoer {
  x: number;
  y: number;
  /** Tidspunkt (ms) for seneste bevægelse; gamle markører kan skjules. */
  set: number;
}

export interface Rum<E extends Element> {
  /** Rummets id, eller null når værktøjet kører lokalt. */
  id: string | null;
  status: RumStatus;
  /** Antal forbundne i rummet (inklusive dig). 1 når lokal. */
  antal: number;
  elementer: Record<string, E>;
  /** Andres markører, nøglet på forbindelses-id. */
  markoerer: Record<string, Markoer>;
  /**
   * Må kaldes ved hver pointermove: rammen sender kun seneste værdi pr. element og
   * drosler selv. Ændringer uden forbindelse sendes, når forbindelsen kommer igen.
   */
  saet(id: string, el: E): void;
  slet(id: string): void;
  /** Sendes højst 20 gange i sekundet (færre, når mange ændringer venter). */
  sendMarkoer(x: number, y: number): void;
  /** Opretter et nyt delt rum med det, der ligger lokalt, og lægger id'et i URL'en. */
  del(): Promise<string>;
  /** Link, andre kan åbne for at komme ind i rummet. */
  link: string | null;
}

/** Rum-id fra URL'ens fragment, eller null. */
export function rumIdFraHash(hash: string): string | null {
  const m = /(?:^#|&)rum=([0-9a-f]{64})(?:&|$)/.exec(hash);
  return m && RUM_ID.test(m[1] ?? '') ? (m[1] ?? null) : null;
}

/** WebSocket-adressen til et rum på samme vært. */
export function rumUrl(id: string, loc: Pick<Location, 'protocol' | 'host'> = location): string {
  return `${loc.protocol === 'https:' ? 'wss:' : 'ws:'}//${loc.host}/api/rum/${id}/ws`;
}

/** Beder Workeren om et nyt rum. */
export async function opretRum(): Promise<string> {
  const res = await fetch('/api/rum', { method: 'POST' });
  if (!res.ok) throw new Error(`rum kunne ikke oprettes (${res.status})`);
  const krop = (await res.json()) as { id?: unknown };
  if (typeof krop.id !== 'string' || !RUM_ID.test(krop.id)) throw new Error('ugyldigt rum-id');
  return krop.id;
}

const MARKOER_INTERVAL_MS = 50;
const MAX_VENT_MS = 15_000;

export function useRum<E extends Element>(): Rum<E> {
  const [id, setId] = useState<string | null>(() => (typeof location === 'undefined' ? null : rumIdFraHash(location.hash)));
  const [status, setStatus] = useState<RumStatus>(id ? 'forbinder' : 'lokal');
  const [antal, setAntal] = useState(1);
  const [elementer, setElementer] = useState<Record<string, E>>({});
  const [markoerer, setMarkoerer] = useState<Record<string, Markoer>>({});
  const ws = useRef<WebSocket | null>(null);
  const elementerRef = useRef(elementer);
  elementerRef.current = elementer;
  const idRef = useRef(id);
  idRef.current = id;
  const sidstMarkoer = useRef(0);
  /** Ændringer, der endnu ikke er sendt (også dem fra tiden uden forbindelse). */
  const udbakke = useRef(new Udbakke<E>());
  /** Rummet, del() lige har oprettet; dets udbakke må ikke tømmes ved skiftet. */
  const nytRum = useRef<string | null>(null);
  /** Sand fra første snapshot, til forbindelsen lukker. */
  const forbundet = useRef(false);
  const toemTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** Sender det, loftet tillader nu, og planlægger resten. */
  const toem = useCallback(() => {
    if (toemTimer.current) return;
    const s = ws.current;
    if (!s || s.readyState !== WebSocket.OPEN || !forbundet.current) return;
    const { beskeder, ventMs } = udbakke.current.tag(Date.now());
    const ikkeSendt: KlientBesked[] = [];
    for (const b of beskeder) {
      if (s.readyState === WebSocket.OPEN) s.send(JSON.stringify(b));
      else ikkeSendt.push(b);
    }
    if (ikkeSendt.length) udbakke.current.tilbage(ikkeSendt);
    if (ventMs !== null)
      toemTimer.current = setTimeout(() => {
        toemTimer.current = undefined;
        toem();
      }, ventMs);
  }, []);

  useEffect(() => {
    const paaHash = () => setId(rumIdFraHash(location.hash));
    addEventListener('hashchange', paaHash);
    return () => removeEventListener('hashchange', paaHash);
  }, []);

  useEffect(() => {
    // Ventende ændringer hører til det rum, de blev lavet i (undtagen ved del()).
    if (id !== nytRum.current) udbakke.current = new Udbakke<E>();
    nytRum.current = null;
    if (!id) {
      setStatus('lokal');
      setAntal(1);
      return;
    }
    let lukket = false;
    let forsoeg = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const forbind = () => {
      setStatus('forbinder');
      forbundet.current = false;
      const sok = new WebSocket(rumUrl(id));
      ws.current = sok;
      sok.onmessage = (e) => {
        if (typeof e.data !== 'string') return;
        let b: ServerBesked;
        try {
          b = JSON.parse(e.data) as ServerBesked;
        } catch {
          return;
        }
        if (b.t === 'snapshot') {
          forsoeg = 0;
          setStatus('forbundet');
          setAntal(b.antal);
          // Rummets tilstand med de lokale ændringer, der ikke er sendt endnu, ovenpå.
          setElementer(udbakke.current.flet(b.elementer as Record<string, E>));
          forbundet.current = true;
          toem();
        } else if (b.t === 'saet') {
          // En lokal ændring, der venter, vinder: den sendes lige om lidt.
          if (!udbakke.current.har(b.id)) setElementer((m) => ({ ...m, [b.id]: b.el as E }));
        } else if (b.t === 'slet') {
          if (!udbakke.current.har(b.id))
            setElementer((m) => {
              const { [b.id]: _, ...rest } = m;
              return rest;
            });
        } else if (b.t === 'tilstede') setAntal(b.antal);
        else if (b.t === 'markoer') setMarkoerer((m) => ({ ...m, [b.fra]: { x: b.x, y: b.y, set: Date.now() } }));
        else if (b.t === 'fejl' && b.kode === 'fuldt') {
          lukket = true;
          setStatus('fuldt');
        }
      };
      sok.onclose = () => {
        if (ws.current === sok) {
          ws.current = null;
          forbundet.current = false;
        }
        if (lukket) return;
        setStatus('afbrudt');
        forsoeg++;
        timer = setTimeout(forbind, Math.min(MAX_VENT_MS, 500 * 2 ** forsoeg));
      };
    };
    forbind();
    return () => {
      lukket = true;
      if (timer) clearTimeout(timer);
      if (toemTimer.current) clearTimeout(toemTimer.current);
      toemTimer.current = undefined;
      forbundet.current = false;
      ws.current?.close(1000, 'farvel');
      ws.current = null;
    };
  }, [id, toem]);

  const saet = useCallback(
    (eid: string, el: E) => {
      setElementer((m) => ({ ...m, [eid]: el }));
      if (!idRef.current) return;
      udbakke.current.saet(eid, el);
      toem();
    },
    [toem],
  );
  const slet = useCallback(
    (eid: string) => {
      setElementer((m) => {
        const { [eid]: _, ...rest } = m;
        return rest;
      });
      if (!idRef.current) return;
      udbakke.current.slet(eid);
      toem();
    },
    [toem],
  );
  const sendMarkoer = useCallback((x: number, y: number) => {
    const nu = Date.now();
    if (nu - sidstMarkoer.current < MARKOER_INTERVAL_MS) return;
    const s = ws.current;
    if (!s || s.readyState !== WebSocket.OPEN || !forbundet.current) return;
    if (!udbakke.current.markoer(nu)) return;
    sidstMarkoer.current = nu;
    s.send(JSON.stringify({ t: 'markoer', x, y }));
  }, []);
  const del = useCallback(async () => {
    const nyt = await opretRum();
    // Det lokale indhold følger med ind i det nye rum: det lægges i en ny udbakke og
    // sendes drosselt efter første snapshot.
    const ud = new Udbakke<E>();
    for (const [eid, el] of Object.entries(elementerRef.current)) ud.saet(eid, el);
    udbakke.current = ud;
    nytRum.current = nyt;
    location.hash = `rum=${nyt}`;
    return nyt;
  }, []);

  const link = id && typeof location !== 'undefined' ? `${location.origin}${location.pathname}#rum=${id}` : null;
  return { id, status, antal, elementer, markoerer, saet, slet, sendMarkoer, del, link };
}
