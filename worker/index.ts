// Rammens Worker: routing. Builderne ændrer ikke denne fil.
//   POST /api/rum            nyt rum, svar {"id":"<64 hex>"}
//   GET  /api/rum/<id>/ws    WebSocket til rummet (samme vært)
//   alt andet                de statiske filer fra dist/ (SPA)
// Ingen cookies, ingen login, ingen udgående fetch. Rum-id'er kommer fra newUniqueId()
// og kan ikke gættes; et id, Workeren ikke selv har lavet, afvises af idFromString.
import { Rum, type Env } from './ramme/rum';
import { RUM_ID } from './ramme/protokol';

export { Rum };

const API_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

function svar(status: number, krop?: unknown): Response {
  if (krop === undefined) return new Response(null, { status, headers: API_HEADERS });
  return new Response(JSON.stringify(krop), { status, headers: { ...API_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } });
}

/** Kun samme vært må åbne et rum fra en browser (mod cross-site WebSocket hijacking). */
function sammeVaert(req: Request, url: URL): boolean {
  const origin = req.headers.get('Origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === url.host;
  } catch {
    return false;
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/rum') {
      if (req.method !== 'POST') return svar(405);
      if (!sammeVaert(req, url)) return svar(403);
      return svar(201, { id: env.RUM.newUniqueId().toString() });
    }
    const m = /^\/api\/rum\/([^/]+)\/ws$/.exec(url.pathname);
    if (m) {
      const raa = m[1] ?? '';
      if (!RUM_ID.test(raa)) return svar(404);
      let id: DurableObjectId;
      try {
        id = env.RUM.idFromString(raa);
      } catch {
        return svar(404);
      }
      if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return svar(426);
      if (!sammeVaert(req, url)) return svar(403);
      const stub = env.RUM.get(id);
      return stub.fetch(req);
    }
    if (url.pathname.startsWith('/api/')) return svar(404);
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
