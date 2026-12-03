// Kørselstest af et klasse B-værktøj (docs/klasse-b.md): starter `wrangler dev` lokalt i
// projektmappen og taler med Workeren som to (og flere) browsere. Ingen netværk ud over
// localhost. Bruges af worker-gaten og kopieres til skabelon-b/scripts/worker-test.mjs
// (gates/tests/worker.test.mjs holder de to filer ens).
//
//   node workertest.mjs <projektmappe> [--max-forbindelser 20] [--max-bytes 65536] [--rate 60]
//
// Skriver én JSON-linje {"ok":bool,"tjek":[{"navn","ok","detalje"}]} på stdout. Exit 0/1.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

const RUM_ID = /^[0-9a-f]{64}$/;

function friPort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

const vent = (ms) => new Promise((r) => setTimeout(r, ms));

/** Starter wrangler dev og venter, til Workeren svarer. Returnerer { url, stop }. */
export async function startWranglerDev(dir, { timeoutMs = 90_000, wrangler } = {}) {
  const port = await friPort();
  const persist = await mkdtemp(path.join(tmpdir(), 'sbm-worker-state-'));
  const bin = wrangler ?? path.join(dir, 'node_modules', '.bin', 'wrangler');
  const env = {
    PATH: process.env.PATH ?? '/usr/bin:/bin',
    HOME: process.env.HOME ?? tmpdir(),
    WRANGLER_SEND_METRICS: 'false',
    CI: '1',
    NO_COLOR: '1',
  };
  const child = spawn(
    bin,
    ['dev', '--ip', '127.0.0.1', '--port', String(port), '--persist-to', persist, '--show-interactive-dev-session=false', '--log-level', 'warn'],
    { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true },
  );
  let log = '';
  child.stdout.on('data', (d) => (log = (log + d).slice(-8000)));
  child.stderr.on('data', (d) => (log = (log + d).slice(-8000)));
  let doed = false;
  child.on('exit', () => (doed = true));
  const stop = async () => {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      /* allerede væk */
    }
    for (let i = 0; i < 20 && !doed; i++) await vent(100);
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      /* væk */
    }
    await rm(persist, { recursive: true, force: true });
  };
  const url = `http://127.0.0.1:${port}`;
  const slut = Date.now() + timeoutMs;
  while (Date.now() < slut) {
    if (doed) {
      await stop();
      throw new Error(`wrangler dev stoppede: ${log.slice(-600)}`);
    }
    try {
      const res = await fetch(`${url}/`, { signal: AbortSignal.timeout(2000) });
      await res.arrayBuffer();
      return { url, stop, log: () => log };
    } catch {
      await vent(300);
    }
  }
  await stop();
  throw new Error(`wrangler dev svarede ikke inden for ${timeoutMs} ms: ${log.slice(-600)}`);
}

/** En WebSocket-klient, der samler beskeder og kan vente på en bestemt. */
function klient(url, opts) {
  const ws = new WebSocket(url, opts);
  const beskeder = [];
  const ventere = [];
  let lukket = null;
  let aaben = false;
  const tjek = () => {
    for (const v of [...ventere]) {
      const fundet = v.pred ? beskeder.find(v.pred) : null;
      if (fundet || (v.luk && lukket)) {
        ventere.splice(ventere.indexOf(v), 1);
        v.resolve(fundet ?? lukket);
      }
    }
  };
  ws.addEventListener('open', () => (aaben = true));
  ws.addEventListener('message', (e) => {
    try {
      beskeder.push(JSON.parse(String(e.data)));
    } catch {
      beskeder.push({ raa: String(e.data) });
    }
    tjek();
  });
  ws.addEventListener('close', (e) => {
    lukket = { code: e.code, reason: e.reason };
    tjek();
  });
  ws.addEventListener('error', () => {
    lukket ??= { code: 1006, reason: 'error' };
    tjek();
  });
  const venterPaa = (pred, ms = 5000, luk = false) =>
    new Promise((resolve) => {
      const v = { pred, luk, resolve };
      ventere.push(v);
      tjek();
      setTimeout(() => {
        const i = ventere.indexOf(v);
        if (i >= 0) {
          ventere.splice(i, 1);
          resolve(null);
        }
      }, ms);
    });
  return {
    ws,
    beskeder,
    get lukket() {
      return lukket;
    },
    get aaben() {
      return aaben;
    },
    besked: (pred, ms) => venterPaa(pred, ms),
    lukning: (ms = 5000) => venterPaa(null, ms, true),
    send: (o) => ws.send(typeof o === 'string' ? o : JSON.stringify(o)),
    luk: () => {
      try {
        ws.close(1000);
      } catch {
        /* lukket */
      }
    },
  };
}

/** Kører alle tjek mod en kørende Worker på `url`. */
export async function koerTjek(url, { maxForbindelser = 20, maxBytes = 65_536, rate = 60 } = {}) {
  const tjek = [];
  const noter = (navn, ok, detalje = '') => tjek.push({ navn, ok: !!ok, detalje: String(detalje).slice(0, 200) });
  const wsBase = url.replace(/^http/, 'ws');
  const cookies = [];
  const hent = async (sti, init) => {
    const res = await fetch(`${url}${sti}`, { ...init, signal: AbortSignal.timeout(10_000) });
    if (res.headers.get('set-cookie')) cookies.push(sti);
    return res;
  };
  const aabne = [];
  const ny = (id, opts) => {
    const k = klient(`${wsBase}/api/rum/${id}/ws`, opts);
    aabne.push(k);
    return k;
  };
  try {
    const forside = await hent('/');
    noter('forside', forside.status === 200 && /<html/i.test(await forside.text()), forside.status);

    const r1 = await hent('/api/rum', { method: 'POST' });
    const r2 = await hent('/api/rum', { method: 'POST' });
    const id1 = r1.status === 201 ? (await r1.json()).id : null;
    const id2 = r2.status === 201 ? (await r2.json()).id : null;
    noter('rum_id_tilfaeldigt', RUM_ID.test(id1 ?? '') && RUM_ID.test(id2 ?? '') && id1 !== id2, `${r1.status} ${r2.status}`);
    if (!id1 || !id2) throw new Error('intet rum');

    const get = await hent('/api/rum');
    noter('rum_kun_post', get.status === 405 || get.status === 404, get.status);

    // Et opdigtet id (rigtigt format, men ikke lavet af Workeren) må ikke åbne et rum.
    const falsk = ny('0'.repeat(63) + '1');
    const fl = await falsk.lukning(5000);
    noter('falsk_rum_afvist', fl && !falsk.beskeder.some((b) => b.t === 'snapshot'), fl ? fl.code : 'ingen lukning');

    // To klienter: snapshot, tilstedeværelse og en ændring fra A til B.
    const a = ny(id1);
    const snapA = await a.besked((b) => b.t === 'snapshot');
    const b = ny(id1);
    const snapB = await b.besked((m) => m.t === 'snapshot');
    noter('snapshot', snapA && snapB && typeof snapA.du === 'string' && snapA.du !== snapB.du, '');
    const til = await a.besked((m) => m.t === 'tilstede' && m.antal === 2);
    noter('tilstede', til, til ? 'antal 2' : 'ingen besked');
    a.send({ t: 'markoer', x: 12, y: 34 });
    const mk = await b.besked((m) => m.t === 'markoer' && m.x === 12 && m.y === 34);
    noter('aendring_a_til_b', mk && mk.fra === snapA.du, mk ? 'markoer modtaget' : 'intet modtaget');
    const ekko = await a.besked((m) => m.t === 'markoer', 500);
    noter('ingen_ekko_til_afsender', !ekko, '');

    // Et element: enten godtager værktøjet det (og B får det), eller det afvises med en fejl.
    a.send({ t: 'saet', id: 'sbmgate', el: { sbm_gate: 'test' } });
    const svar = await Promise.race([b.besked((m) => m.t === 'saet' && m.id === 'sbmgate', 3000), a.besked((m) => m.t === 'fejl', 3000)]);
    noter('element_valideres_eller_deles', svar, svar ? svar.t : 'intet svar');
    if (svar?.t === 'saet') a.send({ t: 'slet', id: 'sbmgate' });
    a.send('ikke json');
    noter('ugyldig_besked_afvist', await a.besked((m) => m.t === 'fejl' && m.kode === 'ugyldig'), '');

    // For stor besked lukker forbindelsen.
    const c = ny(id1);
    await c.besked((m) => m.t === 'snapshot');
    c.send(JSON.stringify({ t: 'markoer', x: 1, y: 1, fyld: 'x'.repeat(maxBytes) }));
    const cl = await c.lukning(5000);
    noter('for_stor_lukkes', cl && cl.code === 1009, cl ? cl.code : 'ikke lukket');

    // Rate limit pr. forbindelse.
    const d = ny(id1);
    await d.besked((m) => m.t === 'snapshot');
    for (let i = 0; i < rate * 3; i++) d.send({ t: 'markoer', x: i, y: i });
    const dl = await d.lukning(5000);
    noter('rate_limit', dl && dl.code === 1008, dl ? dl.code : 'ikke lukket');

    // Fremmed Origin afvises (cross-site WebSocket hijacking).
    const o = ny(id1, { headers: { Origin: 'https://ondt.example' } });
    const ol = await o.lukning(5000);
    noter('fremmed_origin_afvist', ol && !o.beskeder.some((m) => m.t === 'snapshot'), ol ? ol.code : 'ikke lukket');

    for (const k of [a, b]) k.luk();
    // Højst maxForbindelser i et rum; den næste afvises.
    const fulde = [];
    for (let i = 0; i < maxForbindelser; i++) {
      const k = ny(id2);
      fulde.push(k);
    }
    const snaps = await Promise.all(fulde.map((k) => k.besked((m) => m.t === 'snapshot', 10_000)));
    const ekstra = ny(id2);
    const el = await ekstra.lukning(10_000);
    noter(
      'max_forbindelser',
      snaps.every(Boolean) && el && !ekstra.beskeder.some((m) => m.t === 'snapshot'),
      `${snaps.filter(Boolean).length}/${maxForbindelser} åbne, ekstra ${el ? el.code : 'ikke lukket'}`,
    );
    noter('ingen_cookies', cookies.length === 0, cookies.join(','));
  } catch (err) {
    noter('koersel', false, err?.message ?? err);
  } finally {
    for (const k of aabne) k.luk();
  }
  return { ok: tjek.length > 0 && tjek.every((t) => t.ok), tjek };
}

export async function koerWorkerTest(dir, opts = {}) {
  let dev;
  try {
    dev = await startWranglerDev(dir, opts);
  } catch (err) {
    return { ok: false, tjek: [{ navn: 'wrangler_dev', ok: false, detalje: String(err?.message ?? err).slice(0, 200) }] };
  }
  try {
    return await koerTjek(dev.url, opts);
  } finally {
    await dev.stop();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const args = process.argv.slice(2);
  const dir = path.resolve(args[0] ?? '.');
  const tal = (navn, std) => {
    const i = args.indexOf(navn);
    return i >= 0 ? Number(args[i + 1]) : std;
  };
  const res = await koerWorkerTest(dir, {
    maxForbindelser: tal('--max-forbindelser', 20),
    maxBytes: tal('--max-bytes', 65_536),
    rate: tal('--rate', 60),
  });
  process.stdout.write(JSON.stringify(res) + '\n');
  process.exit(res.ok ? 0 : 1);
}
