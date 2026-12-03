# Research: Tavlen

Kilde: research-filerne i `/in/research/` (én fil, 7 kilder). Indholdet er sammenfattet her; intet er hentet ud over det.

## Konklusion

- **Findes allerede: delvist.** Der findes modne open source-whiteboards (Excalidraw) og eksempler på samarbejde over Durable Objects (Drawy, y-durableobjects), men intet, der opfylder kravene samlet: ingen konti, ingen eksterne ressourcer, automatisk sletning efter 30 dage og Cloudflare Worker + Durable Object som eneste backend.
- **Stak: `vite-react-ts-tailwind`** — Vite, React 19, TypeScript strict, Tailwind v4, Cloudflare Worker med ét Durable Object pr. tavle (klasse B).

## Kilder

| Kilde | Licens | Relevans |
|---|---|---|
| [Excalidraw](https://github.com/excalidraw/excalidraw) | MIT | Inspiration til UI, sedler/pile og PNG-eksport. For stor som afhængighed og trækker eksterne fonte/ressourcer ind, hvilket er forbudt. |
| [Excalidraw vs tldraw (2026)](https://instapods.com/apps/excalidraw/vs/tldraw/) | ukendt | tldraw SDK er source-available og kræver licensnøgle i produktion siden 4.0 (sept. 2025). Uegnet som afhængighed; kun inspiration. |
| [Yjs](https://github.com/yjs/yjs) | MIT | CRDT med offline-først. Giver konfliktfri samtidighed, men tilføjer vægt. |
| [cloudflare/partykit (PartyServer, y-partyserver)](https://github.com/cloudflare/partykit) | ISC | Hjælpebibliotek til WebSocket-rum på Durable Objects. Alternativ til at skrive DO med WebSocket Hibernation selv. |
| [y-durableobjects](https://github.com/napolab/y-durableobjects) | MIT | Viser mønsteret: ét rum pr. Durable Object med persistens og WebSocket-sync. |
| [Drawy](https://pratyay360.github.io/drawy/) | ukendt | Excalidraw + PartyServer + Yjs på DO. Bekræfter arkitekturen, men bruger Postgres og konti, som ikke passer til kravene. |
| [Digst/Datatilsynet: cookies og lignende teknologier (maj 2025)](https://digst.dk/media/oy1btb02/brug-af-cookies-og-lignende-teknologier-vejledning.pdf) | ukendt | Reglerne er teknologineutrale og dækker også localStorage/IndexedDB. Teknisk nødvendig lagring til en tjeneste, brugeren selv har bedt om, kræver ikke samtykke. |

## Anbefalinger til byggeriet

### Arkitektur
- **Ét Durable Object pr. tavle**, adresseret med `idFromName(rumId)`. Rum-id genereres tilfældigt i klienten eller Workeren (`crypto.randomUUID()` eller 128 bit base32) og ligger kun i linket (T0-1).
- **WebSocket Hibernation API** direkte i DO'en, så rum uden trafik ikke koster. PartyServer er en mulighed, men egen implementering er lille og holder afhængighederne nede.
- **Datamodel:** et map `id → element` (seddel, pil, ramme, streg) med Last-Write-Wins pr. element (versionsnummer + klient-id som tie-breaker) og tombstones for sletning. Det rækker til sedler, pile og rammer og er meget lettere end Yjs. Vælg Yjs kun hvis samtidig tekstredigering i samme seddel skal flettes tegn for tegn — det kræves ikke af kriterierne.
- **Pile** gemmer `fra`/`til` som element-id'er, ikke koordinater, og tegnes ud fra sedlernes aktuelle position, så de følger med (T0-3).
- **Rammer** gemmer ikke børn; medlemskab afgøres geometrisk (seddel inden for rammen), og flytning af rammen flytter de sedler, der ligger i den (T1-2).
- **Frihåndsstreger** sendes som færdige punktlister (evt. forenklet) ved `pointerup`, ikke punkt for punkt (T1-1).

### Realtid og offline (T0-5, T0-6, T1-4)
- Klienten sender operationer straks; DO'en broadcaster til alle andre forbindelser. Det holder sig let under 1 sekund.
- Lokal kopi i IndexedDB/localStorage pr. rum-id plus kø af ikke-afsendte operationer; ved genforbindelse sendes køen, og serveren svarer med fuld tilstand/diff. LWW gør sammenfletningen triviel.
- Tydelig forbindelsesindikator (forbundet / forbinder / offline) og eksponentiel backoff ved genforbindelse.
- Markører sendes som flygtige beskeder (throttlet til ~20/s) og gemmes ikke. Farve udledes af et tilfældigt forbindelses-id; ingen navne vises. Antal deltagere = antal åbne sockets.

### Lagring og sletning
- Elementer i DO-storage (SQLite-backed DO anbefales). Sæt en **alarm** ved hver ændring til `nu + 30 dage`; når alarmen udløses uden ny aktivitet, kaldes `deleteAll()`.
- Begræns beskedstørrelse, antal elementer og tekstlængde i Workeren for at undgå misbrug.

### Visning og input (T0-2, T0-4, T2-2)
- Én SVG- eller canvas-flade med kamera (`x`, `y`, `zoom`). Pointer Events dækker mus, pen og fingre; to-finger pinch og wheel/ctrl+wheel til touchpad-zoom.
- Brugertekst renderes som tekstnoder (React-children / SVG `<text>`), aldrig `innerHTML` eller `dangerouslySetInnerHTML`.
- Fortryd/gentag (T2-1) som lokal stak af inverse operationer for egne ændringer, sendt som almindelige operationer.

### Eksport (T0-7, T1-3)
- PNG: tegn alle elementer i en offscreen `<canvas>` ud fra bounding box og brug `toBlob`. Kun systemfonte, så intet eksternt hentes.
- PDF: generér en simpel PDF i klienten med PNG'en indlejret (minimal egen PDF-writer eller et lille MIT-bibliotek uden netværkskald, bundlet lokalt).

## Krav fra forbud og jura
- Ingen cookies, konti, analytics eller tredjepartsressourcer; alle fonte og assets bundles.
- Lokal lagring er teknisk nødvendig for den tjeneste, brugeren har bedt om, og kræver derfor ikke samtykke ifølge Digst/Datatilsynet — forudsat at der ikke gemmes andre id'er end rum-id'et og ingen sporing.
- Ingen persondata: ingen navne, ingen IP-logning i applikationen. Så falder GDPR-byrden stort set bort.
- Workeren laver ingen udgående `fetch`.

## Risici
- Store tavler med mange frihåndsstreger: begræns punkter pr. streg og forenkl (fx Ramer–Douglas–Peucker).
- Delte links er den eneste adgangskontrol — rum-id'et skal være langt og tilfældigt.
- Licenser: Excalidraw (MIT) må bruges som inspiration; tldraw må ikke indgå som afhængighed.
