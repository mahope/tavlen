// Rammens Durable Object: ét realtidsrum. WebSocket Hibernation API og SQLite-backed
// storage (virker på gratisplanen). Grænserne står i graenser.ts, protokollen i protokol.ts.
// Builderne ændrer ikke denne fil; værktøjets regler står i worker/app.ts.
import { DurableObject } from 'cloudflare:workers';
import { validerElement } from '../app';
import {
  FORNY_ALARM_EFTER_MS,
  INAKTIV_MS,
  MAX_BESKED_BYTES,
  MAX_ELEMENTER_PR_RUM,
  MAX_FORBINDELSER_PR_RUM,
  MAX_RUM_BYTES,
  RATE_MAX_BESKEDER,
  RATE_VINDUE_MS,
} from './graenser';
import { laesKlientBesked, RateLimit, utf8Bytes, type Element, type ServerBesked } from './protokol';

interface Vedhaeftet {
  /** Forbindelsens tilfældige id (vises til de andre som `fra`). */
  id: string;
}

export interface Env {
  RUM: DurableObjectNamespace<Rum>;
  ASSETS: Fetcher;
}

function tilfaeldigtId(): string {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export class Rum extends DurableObject<Env> {
  private readonly sql: SqlStorage;
  /** Rate limit pr. forbindelse. Går tabt ved dvale, hvilket er i orden: dvale betyder stilhed. */
  private readonly raten = new WeakMap<WebSocket, RateLimit>();
  private sidstFornyet = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.tabeller();
  }

  /** Opretter tabellerne; også efter oprydningen, hvis instansen stadig er i hukommelsen. */
  private tabeller(): void {
    this.sql.exec('create table if not exists el (id text primary key, data text not null)');
    this.sql.exec('create table if not exists meta (k text primary key, v integer not null)');
  }

  private aabne(): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN);
  }

  private send(ws: WebSocket, b: ServerBesked): void {
    try {
      ws.send(JSON.stringify(b));
    } catch {
      // Forbindelsen er ved at lukke; den ryddes op i webSocketClose.
    }
  }

  private udsend(b: ServerBesked, undtagen?: WebSocket): void {
    const tekst = JSON.stringify(b);
    for (const ws of this.aabne()) {
      if (ws === undtagen) continue;
      try {
        ws.send(tekst);
      } catch {
        // som ovenfor
      }
    }
  }

  /** Skubber sletningen 30 dage frem. Skriver højst én gang i timen. */
  private async forny(): Promise<void> {
    const nu = Date.now();
    if (nu - this.sidstFornyet < FORNY_ALARM_EFTER_MS) return;
    this.sidstFornyet = nu;
    this.sql.exec('insert into meta (k, v) values (?, ?) on conflict (k) do update set v = excluded.v', 'sidst', nu);
    await this.ctx.storage.setAlarm(nu + INAKTIV_MS);
  }

  override async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('Forventede WebSocket', { status: 426 });
    const par = new WebSocketPair();
    const [klient, server] = [par[0], par[1]];
    if (this.aabne().length >= MAX_FORBINDELSER_PR_RUM) {
      // Ikke i dvale-sættet: forbindelsen får besked og lukkes straks.
      server.accept();
      server.send(JSON.stringify({ t: 'fejl', kode: 'fuldt' } satisfies ServerBesked));
      server.close(1013, 'fuldt');
      return new Response(null, { status: 101, webSocket: klient });
    }
    this.ctx.acceptWebSocket(server);
    const mig: Vedhaeftet = { id: tilfaeldigtId() };
    server.serializeAttachment(mig);
    // Uden prototype, så et element-id som __proto__ bliver en almindelig nøgle.
    const elementer = Object.create(null) as Record<string, Element>;
    for (const r of this.sql.exec<{ id: string; data: string }>('select id, data from el')) elementer[r.id] = JSON.parse(r.data) as Element;
    const antal = this.aabne().length;
    this.send(server, { t: 'snapshot', du: mig.id, antal, elementer });
    this.udsend({ t: 'tilstede', antal }, server);
    await this.forny();
    return new Response(null, { status: 101, webSocket: klient });
  }

  override async webSocketMessage(ws: WebSocket, besked: string | ArrayBuffer): Promise<void> {
    if (typeof besked !== 'string') {
      this.send(ws, { t: 'fejl', kode: 'ugyldig' });
      ws.close(1003, 'kun tekst');
      return;
    }
    if (utf8Bytes(besked) > MAX_BESKED_BYTES) {
      this.send(ws, { t: 'fejl', kode: 'for_stor' });
      ws.close(1009, 'for stor');
      return;
    }
    let rate = this.raten.get(ws);
    if (!rate) {
      rate = new RateLimit(RATE_MAX_BESKEDER, RATE_VINDUE_MS);
      this.raten.set(ws, rate);
    }
    if (!rate.tael(Date.now())) {
      this.send(ws, { t: 'fejl', kode: 'for_mange' });
      ws.close(1008, 'for mange beskeder');
      return;
    }
    const b = laesKlientBesked(besked);
    if (!b) {
      this.send(ws, { t: 'fejl', kode: 'ugyldig' });
      return;
    }
    const fra = (ws.deserializeAttachment() as Vedhaeftet | null)?.id ?? 'ukendt';
    if (b.t === 'markoer') {
      this.udsend({ t: 'markoer', fra, x: b.x, y: b.y }, ws);
      return;
    }
    if (b.t === 'slet') {
      this.sql.exec('delete from el where id = ?', b.id);
      this.udsend({ t: 'slet', id: b.id, fra }, ws);
      await this.forny();
      return;
    }
    // saet
    if (!validerElement(b.el)) {
      this.send(ws, { t: 'fejl', kode: 'afvist' });
      return;
    }
    const data = JSON.stringify(b.el);
    const nu = this.sql.exec<{ n: number; bytes: number; findes: number }>(
      'select count(*) as n, coalesce(sum(length(cast(data as blob))), 0) as bytes, coalesce(sum(id = ?), 0) as findes from el',
      b.id,
    ).one();
    const gammel = nu.findes
      ? (this.sql.exec<{ l: number }>('select length(cast(data as blob)) as l from el where id = ?', b.id).one().l ?? 0)
      : 0;
    if ((!nu.findes && nu.n >= MAX_ELEMENTER_PR_RUM) || nu.bytes - gammel + utf8Bytes(data) > MAX_RUM_BYTES) {
      this.send(ws, { t: 'fejl', kode: 'fuldt_rum' });
      return;
    }
    this.sql.exec('insert into el (id, data) values (?, ?) on conflict (id) do update set data = excluded.data', b.id, data);
    this.udsend({ t: 'saet', id: b.id, el: b.el, fra }, ws);
    await this.forny();
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'farvel');
    } catch {
      // allerede lukket
    }
    this.udsend({ t: 'tilstede', antal: this.aabne().filter((w) => w !== ws).length });
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1011);
  }

  /** Oprydning: efter INAKTIV_DAGE uden beskeder slettes alt i rummet, også alarmen. */
  override async alarm(): Promise<void> {
    const r = this.sql.exec<{ v: number }>("select v from meta where k = 'sidst'").toArray()[0];
    const sidst = r?.v ?? 0;
    const nu = Date.now();
    if (nu - sidst >= INAKTIV_MS && this.aabne().length === 0) {
      await this.ctx.storage.deleteAll();
      this.sidstFornyet = 0;
      this.tabeller();
      return;
    }
    await this.ctx.storage.setAlarm(Math.max(nu, sidst) + INAKTIV_MS);
  }
}
