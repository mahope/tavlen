# Tavlen

En uendelig whiteboard i browseren med sedler, pile, rammer, frihåndstegning og zoom. Opret en tavle, del linket, og alle med linket arbejder i samme tavle på samme tid. Ingen konti, ingen cookies, ingen analytics.

English: see [README.en.md](README.en.md).

## Funktioner

- Sedler med tekst: opret, flyt (mus eller finger), ret (dobbeltklik), skift størrelse (træk i håndtaget i hjørnet eller Shift+Alt+piletaster) og slet.
- En tom tavle viser en kort hjælp, der forsvinder med det første element, og det valgte værktøj fortæller nederst på tavlen, hvad det gør.
- Pile mellem sedler, som følger med, når en seddel flyttes.
- Rammer med overskrift, der samler sedler i en gruppe (størrelsen kan også ændres med håndtaget).
- Frihåndstegning med pen i flere farver og tykkelser.
- Panorér og zoom (10 %–400 %) med mus, touchpad og to fingre. "Vis hele tavlen" (Shift+1) passer alt ind på skærmen.
- Realtid: ændringer vises hos de andre inden for et sekund; markører med farve pr. deltager og antal deltagere.
- Virker lokalt uden forbindelse; status viser tydeligt, om tavlen er forbundet.
- Eksport af hele tavlen som PNG og PDF, med samme papir-look på sedlerne som på skærmen.
- Fortryd/gentag (Ctrl+Z / Ctrl+Shift+Z) for egne ændringer.
- Tastaturgenveje: `V` vælg, `N` seddel, `A` pil, `F` ramme, `P` pen, `+`/`-` zoom, `0` 100 %, `Shift+1` vis hele tavlen, `Delete` slet, `Esc` fravælg.
- Alt kan bruges med tastaturet: værktøjslinjen er ét Tab-stop med piletaster, Home og End. Sedler og rammer nås med Tab; `Enter` retter, piletaster flytter (`Shift` for større skridt), og `Shift+Alt`+piletaster ændrer størrelsen. En ramme flytter sine sedler med.

## Sådan deler du

Tryk "Del tavle". Der oprettes et rum med et tilfældigt id (64 hex-tegn), og linket har formen `/#rum=<id>`. Id'et står i URL'ens fragment, så det ikke sendes som Referer. Alle, der har linket, kan se og redigere tavlen. Et rum slettes automatisk efter 30 dage uden aktivitet.

## Kom i gang

Kræver Node 24 eller nyere og pnpm.

```sh
pnpm install --frozen-lockfile
pnpm dev            # kun frontenden (lokal tavle)
pnpm dev:worker     # frontend og Worker sammen (realtid) via wrangler dev
pnpm build          # typecheck og build til dist/
pnpm test           # Vitest (enhed og accept)
pnpm e2e            # Playwright mod vite preview
pnpm e2e:worker     # Playwright med to browsere mod wrangler dev
pnpm test:worker    # WebSocket-test mod wrangler dev
```

Ingen kommandoer kræver en Cloudflare-konto.

## Opbygning

- `src/tool/`: værktøjet (React, TypeScript strict, Tailwind v4). `geometri.ts` er ren geometri, `eksport.ts` og `pdf.ts` laver PNG og PDF i browseren, `flags.ts` er feature-flag.
- `src/shipbymorning/rum.ts`: `useRum()`, som al trafik til rummet går igennem.
- `worker/`: Cloudflare Worker med Durable Object-klassen `Rum` (WebSocket Hibernation, SQLite-lager). `worker/app.ts` validerer elementer (seddel, pil, ramme, streg).
- Grænser pr. rum: 64 KiB pr. besked, 20 forbindelser, 60 beskeder i sekundet pr. forbindelse, 5.000 elementer, 8 MiB.

## Privatliv og sikkerhed

Ingen konti, login eller cookies. Ingen persondata; deltagere har ingen navne, kun en farve. Ingen upload af filer. Workeren laver ingen udgående netværkskald, og frontenden henter ingen eksterne ressourcer (kun systemfonte). Brugerindhold vises altid som tekst, aldrig som HTML.

Misbrug kan meldes til misbrug@shipbymorning.app.

## Ikke-mål

Versionshistorik, kommentarer, skabeloner og integrationer med andre værktøjer.

## Licens

Apache-2.0, se [LICENSE](LICENSE).
