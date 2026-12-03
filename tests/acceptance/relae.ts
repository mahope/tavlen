// Et lille rum i testen: mocker rummets WebSocket med Playwrights routeWebSocket og sender
// beskeder videre mellem siderne efter rammens protokol (worker/ramme/protokol.ts).
// Kun @playwright/test importeres, så filen virker fra en kopi af tests/acceptance alene.
import type { BrowserContext, WebSocketRoute } from '@playwright/test';

export const RUM_ID = 'c0ffee'.repeat(10) + 'beef';
export const RUM_WS = /\/api\/rum\/[0-9a-f]{64}\/ws(\?.*)?$/;

type Besked = { t: string; id?: string; el?: Record<string, unknown>; x?: number; y?: number };

export class Relae {
  elementer: Record<string, Record<string, unknown>> = {};
  /** Alle beskeder, rummet har modtaget fra klienterne. */
  modtaget: Besked[] = [];
  /** Når sand, lukkes nye forbindelser med det samme (som en Worker, der ikke svarer). */
  afvis = false;
  private forbindelser = new Map<WebSocketRoute, string>();
  private naeste = 0;

  async installer(context: BrowserContext): Promise<void> {
    await context.routeWebSocket(RUM_WS, (ws) => this.ny(ws));
  }

  get antal(): number {
    return this.forbindelser.size;
  }

  private send(ws: WebSocketRoute, b: unknown) {
    try {
      ws.send(JSON.stringify(b));
    } catch {
      // Forbindelsen er lukket.
    }
  }

  private tilAndre(fra: WebSocketRoute | null, b: unknown) {
    for (const ws of this.forbindelser.keys()) if (ws !== fra) this.send(ws, b);
  }

  private ny(ws: WebSocketRoute) {
    if (this.afvis) {
      void ws.close({ code: 1011, reason: 'nede' });
      return;
    }
    const du = `k${++this.naeste}`;
    this.forbindelser.set(ws, du);
    this.send(ws, { t: 'snapshot', du, antal: this.forbindelser.size, elementer: this.elementer });
    this.tilAndre(ws, { t: 'tilstede', antal: this.forbindelser.size });
    ws.onMessage((raa) => {
      let b: Besked;
      try {
        b = JSON.parse(typeof raa === 'string' ? raa : raa.toString()) as Besked;
      } catch {
        return;
      }
      this.modtaget.push(b);
      if (b.t === 'saet' && b.id && b.el) {
        this.elementer[b.id] = b.el;
        this.tilAndre(ws, { t: 'saet', id: b.id, el: b.el, fra: du });
      } else if (b.t === 'slet' && b.id) {
        delete this.elementer[b.id];
        this.tilAndre(ws, { t: 'slet', id: b.id, fra: du });
      } else if (b.t === 'markoer') {
        this.tilAndre(ws, { t: 'markoer', fra: du, x: b.x, y: b.y });
      }
    });
    ws.onClose(() => {
      if (this.forbindelser.delete(ws)) this.tilAndre(null, { t: 'tilstede', antal: this.forbindelser.size });
    });
  }

  /** Lukker alle forbindelser fra rummets side (som et netværksudfald). */
  async afbrydAlle(): Promise<void> {
    const alle = [...this.forbindelser.keys()];
    this.forbindelser.clear();
    await Promise.all(alle.map((ws) => ws.close({ code: 1012, reason: 'genstart' }).catch(() => undefined)));
  }
}
