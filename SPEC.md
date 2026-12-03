# SPEC: Tavlen, en fælles whiteboard i browseren

Klasse B, risikoklasse B. Stak: Vite, React 19, TypeScript strict, Tailwind v4 og Cloudflare Worker med Durable Object-klassen `Rum` (rammen). Opgaven, research.md og README.md er grundlaget.

En uendelig whiteboard med sedler, pile, rammer og frihåndstegning. Lokalt virker alt i browseren; med "Del tavle" oprettes et rum, og alle med linket arbejder i samme tavle i realtid. Tavlen kan hentes som PNG (T0) og PDF (T1). Ingen konti; rummet slettes af rammen efter 30 dage uden aktivitet.

## 1. Faste rammer (forbud)

- Ingen konti, login eller cookies. Ingen analytics, ingen persondata; deltagere har ingen navne, kun en farve.
- Ingen upload af billeder eller filer.
- Workeren laver ingen udgående netværkskald; frontenden henter ingen eksterne ressourcer (ingen CDN, ingen webfonte udefra). Kun systemfonte.
- Brugerindhold (sedlers tekst, rammers titel) vises kun som tekst med React: aldrig `dangerouslySetInnerHTML`, `innerHTML` eller lignende.
- Al trafik til rummet går gennem `useRum()` (`saet`, `slet`, `sendMarkoer`, `del`) fra `src/shipbymorning/rum.ts`. Aldrig direkte på en WebSocket.
- Låste filer: `wrangler.jsonc`, `worker/index.ts`, `worker/ramme/**`, `src/shipbymorning/**`, `tests/acceptance/**`.

## 2. Kontrakter, som acceptancetestene bygger på

Builderen må vælge alt andet frit, men disse navne og betydninger er faste.

### 2.1 Elementer (`worker/app.ts`, `validerElement`)

Et rum er et map `id → element` (id matcher `ELEMENT_ID` fra protokollen). `validerElement` accepterer præcis disse fire typer med præcis disse felter (ukendte eller manglende felter afvises). Alle tal skal være endelige (`Number.isFinite`).

| type | felter | regler |
| --- | --- | --- |
| `seddel` | `type, x, y, b, h, tekst, farve` | `x`, `y`: \|v\| ≤ 1 000 000 (øverste venstre hjørne i verdenskoordinater). `b`, `h`: 40 til 4 000. `tekst`: streng, højst 2 000 tegn (tom er tilladt). `farve`: `gul`, `roed`, `groen`, `blaa` eller `lilla`. |
| `pil` | `type, fra, til` | `fra`, `til`: element-id'er (matcher `ELEMENT_ID`), og `fra !== til`. Pilen gemmer ingen koordinater; den tegnes ud fra elementernes aktuelle position. |
| `ramme` | `type, x, y, b, h, titel` | `x`, `y` som seddel. `b`, `h`: 40 til 20 000. `titel`: streng, højst 200 tegn. |
| `streg` | `type, punkter, farve, tykkelse` | `punkter`: flad liste `[x0, y0, x1, y1, …]` af tal med \|v\| ≤ 1 000 000, lige længde, mindst 2 og højst 4 000 tal. `farve`: `sort`, `roed`, `blaa` eller `groen`. `tykkelse`: 2, 4 eller 8. |

Workeren accepterer alle fire typer uanset feature-flag (flagene styrer kun UI'et). En pil, hvis `fra` eller `til` ikke findes, tegnes ikke (og gør ikke noget galt).

### 2.2 Geometri (`src/tool/geometri.ts`)

Ren TypeScript uden React og DOM, eksporterer:

```ts
export interface Punkt { x: number; y: number }
export interface Boks { x: number; y: number; b: number; h: number }
/** Skærm = (verden − {x, y}) · zoom, målt i CSS-pixels fra fladens øverste venstre hjørne. */
export interface Kamera { x: number; y: number; zoom: number }
export const MIN_ZOOM: number; // 0.1
export const MAX_ZOOM: number; // 4
export function verdenTilSkaerm(k: Kamera, p: Punkt): Punkt;
export function skaermTilVerden(k: Kamera, p: Punkt): Punkt;
/** Zoomer med faktor omkring et skærmpunkt; verdenspunktet under det står stille. Zoom klemmes til [MIN_ZOOM, MAX_ZOOM]. */
export function zoomOmkring(k: Kamera, faktor: number, skaermPunkt: Punkt): Kamera;
/** Flytter indholdet dx, dy skærm-pixels. */
export function panorer(k: Kamera, dx: number, dy: number): Kamera;
/** To fingre: verdenspunktet under midtpunktet før ender under midtpunktet efter; zoom ganges med afstand(efter)/afstand(foer) (klemt). */
export function knib(k: Kamera, foer: [Punkt, Punkt], efter: [Punkt, Punkt]): Kamera;
/** Pilens endepunkter: fra-enden ligger på eller i fra-boksen, til-enden på eller i til-boksen (helst på kanten mod den anden boks). */
export function pilEnder(fra: Boks, til: Boks): { fra: Punkt; til: Punkt };
/** Den mindste boks, der rummer alle sedler, rammer og streger (pile ignoreres). null for en tom tavle. */
export function tavlensGraenser(elementer: Record<string, Element>): Boks | null;
```

`Element` er typen fra `worker/ramme/protokol.ts`. `tavlensGraenser` bruges af PNG- og PDF-eksporten, så hele tavlen kommer med, også det, der ikke er på skærmen.

### 2.3 UI og test-id'er

Sedler, rammer og deres tekst renderes i DOM'en (ikke kun på et canvas), så teksten er rigtig tekst. Pile og streger må være SVG. Alt nedenfor bruger `data-testid`.

| test-id | hvad |
| --- | --- |
| `tavle` | Beholderen med værktøjslinje, status og flade. Hele beholderen skal være højst så høj som viewporten (fx `h-[min(85dvh,800px)]`), så den kan ses på én gang i 390×844 og 1440×900. |
| `flade` | Den uendelige flade. Mindst 400 px høj. Modtager Pointer Events og `wheel` (lytteren sidder på `flade` eller en forfader og er ikke passiv). Kontroller må gerne ligge oven på fladens kanter, men området mellem 25 % og 80 % af fladens bredde og højde skal være frit. |
| `forbindelse` | Status, altid synlig, med `data-status` = `RumStatus` fra rammen (`lokal`, `forbinder`, `forbundet`, `afbrudt`, `fuldt`) og en læsbar tekst, fx "Kun i din browser", "Forbinder …", "Forbundet", "Ingen forbindelse, prøver igen …". `aria-live="polite"`. |
| `opret-tavle` | Knappen "Del tavle" (en: "Share board"). Vises, når tavlen ikke er i et rum. Kalder `rum.del()`. Fejler det, vises en `role="alert"`, og indholdet bliver. |
| `tavle-link` | Skrivebeskyttet `<input>` med linket (`…/#rum=<64 hex>`), når tavlen er i et rum, plus en kopiér-knap. |
| `vaerktoej-vaelg`, `vaerktoej-seddel`, `vaerktoej-pil` | Værktøjsknapper (T0). Aktivt værktøj har `aria-pressed="true"`. |
| `vaerktoej-ramme`, `vaerktoej-pen` | Værktøjsknapper (T1, bag flag). |
| `zoom-ind`, `zoom-ud` | Knapper, der zoomer omkring fladens midte. |
| `zoom` | Viser zoom i procent, fx "100 %". Starter på 100 %. |
| `slet` | Sletter det valgte element. Synlig/aktiv, når noget er valgt (til touch). |
| `hent-png` | Henter hele tavlen som PNG (filnavn slutter på `.png`). |
| `hent-pdf` | Henter hele tavlen som PDF (T1, bag flag). |
| `deltagere` | Antal deltagere (T1, bag flag). |
| `seddel` | Hver seddel, med `data-id` = element-id og `data-valgt="true"`, når den er valgt. Teksten står som tekst inde i elementet. |
| `seddel-tekst` | `<textarea>` inde i en seddel, mens den redigeres. |
| `pil` | Hver pil (fx SVG `<g>`, `<line>` eller `<path>`), med `data-fra` og `data-til`. Dens bounding box spænder over pilens endepunkter. |
| `ramme`, `ramme-titel`, `streg`, `markoer` | T1-elementer. |

Kontroller (værktøjslinje, zoom, status) ligger over elementerne (z-index), så en stor seddel ved høj zoom aldrig dækker dem. Pile og streger fanger kun klik på selve stregen (`pointer-events` kun på stroke), så et klik midt på en seddel altid rammer sedlen.

Alle knapper med test-id skal kunne nås uden at åbne en menu, i både 390×844 og 1440×900. Knapper har en tilgængelig tekst på dansk og engelsk (Frame's `useLang()`), mindst 44×44 px.

### 2.4 Interaktion

- **Vælg (standard):** klik på et element vælger det. Træk i en seddel flytter den (følger musen 1:1 i skærm-pixels). Træk på tom flade panorerer. `Delete` eller `Backspace` (når der ikke redigeres tekst) eller knappen `slet` sletter det valgte. Sletning af en seddel sletter også pile, der peger på den.
- **Seddel:** klik på fladen opretter en seddel på 160×120 (verdensenheder), centreret om klikpunktet, farve `gul`, og åbner `seddel-tekst` med fokus. Teksten gemmes med `saet` ved hver ændring. `Escape` eller klik udenfor afslutter redigeringen. Bagefter skiftes tilbage til Vælg. Dobbeltklik på en seddel åbner redigeringen igen.
- **Pil:** tryk ned på en seddel (eller ramme), træk til en anden, slip: der oprettes en pil `fra → til`. Slip på tom flade eller samme element opretter intet. Bagefter Vælg.
- **Panorér og zoom:** `wheel` uden Ctrl/Meta panorerer `deltaX`, `deltaY` pixels (indholdet flytter sig modsat, som en rulning). `wheel` med `ctrlKey` (touchpad-knib i Chrome, Safari og Firefox) eller `metaKey` zoomer omkring markøren: `deltaY < 0` zoomer ind, fx med faktoren `Math.exp(-deltaY / 100)`; \|deltaY\| = 50 skal ændre zoom mindst 5 %. `zoom-ind`/`zoom-ud` ganger/dividerer zoom med mellem 1,1 og 1,5 pr. tryk. To fingre (Pointer Events med `pointerType: 'touch'`) panorerer og zoomer med `knib`. Fladen har `touch-action: none` og forhindrer browserens egen zoom/rulning på fladen.
- **Pointer Events** bruges til mus, pen og fingre, så sedler kan flyttes med fingeren.

### 2.5 Local-first og forbindelse

- Uden `#rum=` i URL'en er status `lokal`, og alt virker i browseren.
- Med `#rum=<id>` forbinder `useRum()`. Ændringer uden forbindelse vises med det samme lokalt og sendes, når forbindelsen kommer igen (rammens udbakke). Status skifter synligt mellem `forbinder`, `forbundet` og `afbrudt`.
- Værktøjet bruger ikke cookies. Det skriver ikke til `localStorage`/`sessionStorage` ved indlæsning.

### 2.6 Feature-flag (`src/tool/flags.ts`)

```ts
export const FLAGS = {
  pen: true,        // T1-1 frihåndstegning
  rammer: true,     // T1-2 rammer
  pdf: true,        // T1-3 PDF-eksport
  markoerer: true,  // T1-4 andres markører og antal deltagere
  fortryd: true,    // T2-1 fortryd/gentag
  genveje: true,    // T2-2 tastaturgenveje
} as const;
```

Et flag, der er `false`, skjuler funktionens UI helt (knapper, genveje, rendering af egne markører). Elementer af en skjult type, der kommer fra rummet, tegnes stadig, men kan ikke oprettes. Et flag sættes til `false`, hvis funktionen ikke bliver færdig og testet; T0 har ingen flag.

## 3. Kriterier

### T0-1 Opret en ny tavle med én knap og få et delbart link med et tilfældigt rum-id

- **Given** en lokal tavle (status `lokal`) med eller uden sedler, **When** brugeren trykker `opret-tavle`, **Then** laves præcis ét `POST /api/rum`, URL'en får `#rum=<id>` (64 hex-tegn fra Workerens `newUniqueId()`), og `tavle-link` viser det fulde link.
- **Given** tavlen havde sedler lokalt, **When** rummet er oprettet, **Then** sedlerne følger med ind i rummet (sendes via `useRum().del()`), og en anden browser, der åbner linket, ser dem.
- **Given** Workeren ikke svarer, **When** brugeren trykker `opret-tavle`, **Then** vises en fejl med `role="alert"`, og tavlen virker videre lokalt.

### T0-2 Tilføj en seddel med tekst, flyt den med musen eller fingeren, og ret eller slet den

- **Given** værktøjet Seddel, **When** brugeren klikker på fladen og skriver, **Then** står der en seddel med teksten (som tekst, også hvis den ligner HTML).
- **Given** en seddel, **When** den trækkes med mus eller finger, **Then** følger den pointeren og bliver liggende, hvor den slippes.
- **Given** en seddel, **When** brugeren dobbeltklikker og ændrer teksten, **Then** vises den nye tekst.
- **Given** en valgt seddel, **When** brugeren trykker `Delete` eller `slet`, **Then** forsvinder sedlen (og pile til den).
- **Given** et element, der ikke følger skemaet i 2.1, **When** det sendes til rummet, **Then** afviser `validerElement` det.

### T0-3 Tegn en pil mellem to sedler, så pilen følger med, når en seddel flyttes

- **Given** to sedler og værktøjet Pil, **When** brugeren trækker fra den ene til den anden, **Then** findes en `pil` med `data-fra`/`data-til` = sedlernes id'er.
- **Given** en pil mellem to sedler, **When** den ene seddel flyttes (lokalt eller af en anden deltager), **Then** tegnes pilen fra sedlens nye position (`pilEnder`).
- **Given** en pil, **When** den ene seddel slettes, **Then** forsvinder pilen også.

### T0-4 Panorér og zoom på en uendelig flade med mus, touchpad og to fingre

- **Given** fladen, **When** brugeren trækker på tom flade, ruller (`wheel`) eller bruger to fingre, **Then** flytter indholdet sig tilsvarende, uden grænser for, hvor langt man kan komme.
- **Given** fladen, **When** brugeren bruger Ctrl+wheel/touchpad-knib, knib med to fingre eller `zoom-ind`/`zoom-ud`, **Then** ændres zoom (vist i `zoom`) inden for 10 %–400 %, og punktet under markøren/midtpunktet står stille.

### T0-5 To browsere med samme link ser hinandens ændringer inden for et sekund

- **Given** to browsere med samme `#rum=`-link og status `forbundet`, **When** den ene opretter, retter, flytter eller sletter en seddel eller pil, **Then** ser den anden ændringen inden for 1 sekund.
- **Given** en klient sender et gyldigt element, **When** rummet læser beskeden (`laesKlientBesked`) og validerer (`validerElement`), **Then** godtages det; ugyldige afvises.

### T0-6 Tavlen virker lokalt uden forbindelse og viser tydeligt, om den er forbundet

- **Given** ingen backend, **When** siden åbnes, **Then** viser `forbindelse` status `lokal` med en tydelig tekst, og sedler og pile kan oprettes, flyttes og slettes.
- **Given** et rum-link, men ingen forbindelse, **When** siden åbnes eller forbindelsen ryger, **Then** viser `forbindelse` `forbinder` eller `afbrudt` (ikke `forbundet`), og brugeren kan arbejde videre.
- **Given** ændringer lavet uden forbindelse, **When** forbindelsen kommer igen, **Then** sendes de til rummet, og de andre ser dem.

### T0-7 Hent hele tavlen som PNG-billede

- **Given** en tavle med elementer, også uden for skærmen, **When** brugeren trykker `hent-png`, **Then** hentes en gyldig PNG (filnavn `*.png`), der viser hele tavlen (`tavlensGraenser` plus en margin), lavet i browseren med et `<canvas>` uden netværkskald. Billedet tegnes i skala 1 (1 px pr. verdensenhed, gerne `devicePixelRatio` gange mere) og skaleres kun ned, hvis den længste side ellers bliver over 8 192 px.

### T1-1 Frihåndstegning med pen i et par farver og tykkelser (flag `pen`)

- **Given** værktøjet Pen (`vaerktoej-pen`), **When** brugeren trækker på fladen, **Then** tegnes en `streg` (sendes med `saet` under tegningen; den seneste værdi kommer frem), med valgt farve (sort, rød, blå, grøn) og tykkelse (2, 4, 8).
- **Given** en streg, **When** den vælges og slettes, **Then** forsvinder den.

### T1-2 Rammer, der kan samle sedler i en gruppe med en overskrift (flag `rammer`)

- **Given** værktøjet Ramme, **When** brugeren trækker et rektangel, **Then** oprettes en `ramme` med en redigerbar titel (`ramme-titel`, vist som tekst).
- **Given** en ramme med sedler, hvis midtpunkt ligger i rammen, **When** rammen flyttes, **Then** flytter sedlerne med. Rammer tegnes bag sedler.

### T1-3 Hent hele tavlen som PDF (flag `pdf`)

- **Given** en tavle med elementer, **When** brugeren trykker `hent-pdf`, **Then** hentes en gyldig PDF (begynder med `%PDF-`, filnavn `*.pdf`) med hele tavlen på én side, lavet i browseren uden netværkskald.

### T1-4 Se de andres markører med en farve pr. deltager og antal deltagere (flag `markoerer`)

- **Given** et forbundet rum, **When** en anden deltager bevæger markøren over fladen, **Then** vises en `markoer` i en farve, der afledes af forbindelses-id'et (samme deltager har samme farve), uden navn. Markøren sendes med `sendMarkoer` i verdenskoordinater og skjules efter 5 sekunders stilhed.
- **Given** et forbundet rum, **When** nogen kommer eller går, **Then** viser `deltagere` det aktuelle antal (`rum.antal`).

### T2-1 Fortryd og gentag for egne ændringer (flag `fortryd`)

Ctrl/Cmd+Z og Ctrl/Cmd+Shift+Z (og knapper) fortryder og gentager egne ændringer (oprettelse, flytning, tekst, sletning) ved at sende den tidligere værdi med `saet`/`slet`. Andres ændringer fortrydes ikke.

### T2-2 Tastaturgenveje (flag `genveje`)

`V` vælg, `N` seddel, `A` pil, `F` ramme, `P` pen, `+`/`-` zoom, `0` 100 %. Genveje virker ikke, mens der skrives i et tekstfelt.

## 4. Ikke-mål

Versionshistorik, kommentarer, skabeloner og integrationer med andre værktøjer.

## 5. Acceptancetests

`tests/acceptance/`:

- Vitest (`*.test.ts`, node-miljø): `t0-1-rum-id.test.ts`, `t0-2-seddel.test.ts`, `t0-3-pil.test.ts`, `t0-4-kamera.test.ts`, `t0-5-realtid.test.ts`, `t0-6-offline.test.ts`, `t0-7-graenser.test.ts`. De importerer `worker/app.ts`, `worker/ramme/*.ts`, `src/shipbymorning/rum.ts` og `src/tool/geometri.ts`.
- Playwright (`*.spec.ts`): `tavlen.spec.ts` mod statisk `dist/` uden backend. `POST /api/rum` og rummets WebSocket mockes i testen (`page.route`, `context.routeWebSocket` med et lille relæ i `relae.ts`), så T0-1, T0-5 og T0-6 kan testes med to sider uden Worker.

Hver test er navngivet med kriteriets id.
