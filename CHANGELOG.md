# Changelog

Formatet følger [Keep a Changelog](https://keepachangelog.com/da/1.1.0/).

## [Ikke udgivet]

### Rettet

- Accepttesten "T0-4: panorering flytter indholdet dx, dy pixels uden grænse" forventede det forkerte fortegn efter 1.000 panoreringer med (-5000, 5000). SPEC.md 2.2 siger, at `panorer(k, dx, dy)` flytter indholdet dx, dy skærm-pixels, og testens egen første del kræver det samme (+30/-70 giver +30/-70). Den forventede værdi er nu `-5 000 000` i x og `+5 000 000` i y. Kun fortegnet i testen er rettet; `panorer` er uændret.

## [0.1.0] – 2026-12-03

### Tilføjet

- Uendelig tavle med sedler, pile, rammer og frihåndstegning (pen i flere farver og tykkelser).
- Panorér og zoom (10 %–400 %) med mus, touchpad og to fingre.
- Deling via link med tilfældigt rum-id (`#rum=<id>`) og realtidssamarbejde over Cloudflare Worker og Durable Object.
- Markører med farve pr. deltager og antal deltagere.
- Lokal drift uden forbindelse med tydelig forbindelsesstatus.
- Eksport som PNG og PDF.
- Fortryd/gentag og tastaturgenveje.
- Automatisk sletning af rum efter 30 dage uden aktivitet.
