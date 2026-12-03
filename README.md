# Ship by Mornings værktøjsskabelon, klasse B

Klasse B er et værktøj med en lille backend: en Cloudflare Worker med en Durable Object-klasse til realtidsrum over WebSocket, så flere kan arbejde i det samme på én gang. Frontenden er den samme som i klasse A (Vite, React 19, TypeScript strict og Tailwind v4) og bliver serveret som Workers static assets. Kontrakten står i fabrikkens `docs/klasse-b.md`.

I fabrikken er denne mappe et overlay: F0 kopierer `skabelon/` og lægger `skabelon-b/` ovenpå, når opgaven er klasse B og `nat.yaml` har `klasse_b.aktiv: true`. Nattens repo har derfor både rammen fra klasse A og filerne herfra.

## Hvad builderne må ændre

- `src/tool/**`: selve værktøjet. Eksporten `Tool` skal blive. `useRum()` fra `src/shipbymorning/rum.ts` giver rummets elementer, status, antal forbundne, andres markører og deling.
- `worker/app.ts`: hvilke elementer et rum må indeholde (`validerElement`). Tjek hvert felt: type, længde og interval, og afvis ukendte felter.
- Egne tests i `src/**/*.test.ts`, `worker/**/*.test.ts` og `tests/unit/**`.

Rammen ændres ikke: alt fra klasse A-skabelonen plus `worker/index.ts`, `worker/ramme/**`, `wrangler.jsonc`, `src/shipbymorning/rum.ts` og `scripts/worker-test.mjs`. Patch-tjekket afviser ændringer, og worker-gaten dumper, hvis grænserne er løsnet.

## Rammen i Workeren

- `POST /api/rum` laver et nyt rum. Id'et kommer fra `newUniqueId()` (64 hex-tegn) og kan ikke gættes; et id, Workeren ikke selv har lavet, afvises.
- `GET /api/rum/<id>/ws` åbner en WebSocket til rummet (kun fra samme vært). Alt andet går til de statiske filer.
- Durable Object-klassen `Rum` bruger WebSocket Hibernation API og SQLite-backed storage, så den virker på Cloudflares gratisplan.
- Grænser (`worker/ramme/graenser.ts`): højst 64 KiB pr. besked, 20 forbindelser pr. rum, 60 beskeder i sekundet pr. forbindelse, 5.000 elementer og 8 MiB pr. rum. Data slettes af en alarm efter 30 dage uden beskeder.
- Ingen login, ingen cookies, ingen analytics, ingen persondata og ingen udgående `fetch` fra Workeren. Delt indhold vises med React som tekst, aldrig som rå HTML.

## Local-first

Værktøjet skal virke uden forbindelse: uden rum (eller hvis Workeren ikke svarer) ligger alt i browseren. Når man trykker "Del med andre", oprettes et rum, det lokale indhold følger med, og linket (`/#rum=<id>`) kan sendes videre. Id'et står i URL'ens fragment, så det ikke sendes i en Referer. Gatens e2e-tests kører mod statisk `dist/` uden Worker; realtid testes i Vitest på de rene funktioner og af worker-gaten mod `wrangler dev`. Ændringer til rummet går gennem rammens udbakke (`worker/ramme/udbakke.ts`): én besked pr. element, droslet under rummets rate limit, og ændringer lavet uden forbindelse flettes ind, når forbindelsen kommer igen.

## Kommandoer

```sh
pnpm install --frozen-lockfile
pnpm dev            # kun frontenden (Vite)
pnpm dev:worker     # build og wrangler dev: frontend og Worker sammen
pnpm build          # typecheck af frontend og Worker, og build til dist/
pnpm test           # Vitest
pnpm e2e            # Playwright mod vite preview (uden Worker)
pnpm e2e:worker     # Playwright med to browsere mod wrangler dev (specs i e2e-worker/, ikke tests/)
pnpm worker:dryrun  # wrangler deploy --dry-run, bundtet i .shipbymorning/worker/
pnpm test:worker    # build og to WebSocket-klienter mod wrangler dev (samme test som worker-gaten)
```

Ingen af kommandoerne kræver en Cloudflare-konto. Udgivelsen laver orchestratoren med sin egen Wrangler-konfiguration.

## Udvikling af selve skabelonen

```sh
skabelon-b/scripts/saml.sh /tmp/vaerktoej   # skabelon/ og skabelon-b/ samlet, som F0 gør
skabelon-b/scripts/ci.sh                    # det, CI-jobbet skabelon-b kører
```

Afhængighederne ud over klasse A er `wrangler` og `@cloudflare/workers-types` (devDependencies). Lockfilen her er den samlede skabelons; ret den ved at samle, køre `pnpm install` og kopiere `pnpm-lock.yaml` tilbage.
