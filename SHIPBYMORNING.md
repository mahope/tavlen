# Ship by Morning: Tavlen

- Nat: 2026-12-03
- Klasse: B (frontend og Cloudflare Worker med Durable Object `Rum`), risikoklasse B
- Stak: Vite, React 19, TypeScript strict, Tailwind v4
- Repo: https://github.com/mahope/tavlen
- Rapport: https://shipbymorning.com/arkiv/nat-2026-12-03-d
- Misbrug: misbrug@shipbymorning.app
- AI-indhold i værktøjet: nej

## Kriterier

T0 (opret og del, sedler, pile, panorér/zoom, realtid, lokal drift, PNG) og T1 (pen, rammer, PDF, markører) samt T2 (fortryd/gentag, genveje) er implementeret; alle feature-flag i `src/tool/flags.ts` er `true`. Kriterierne står i `SPEC.md`.

## Forbud, overholdt efter koden

Ingen konti/cookies/analytics/persondata, ingen upload, ingen udgående netværkskald fra Workeren, ingen eksterne ressourcer, brugerindhold kun som tekst.

## Ikke verificeret af pakkeren

Pakkeren har ikke kørt tests eller build; status for gates står i rapporten.

## Ikke-mål

Versionshistorik, kommentarer, skabeloner, integrationer.
