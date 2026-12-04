# Changelog

Formatet følger [Keep a Changelog](https://keepachangelog.com/da/1.1.0/).

## [Ikke udgivet]

### Tilføjet

- Håndtag i den valgte seddels eller rammes nederste højre hjørne: træk for at ændre størrelsen (mus, pen og finger). Kan fortrydes.
- En tom tavle viser en kort hjælp som en stiplet pladsholder-seddel. Den fanger ingen klik og forsvinder med det første element eller med et andet værktøj.
- Det valgte værktøj (seddel, pil, ramme, pen) fortæller nederst på tavlen, hvad man gør med det.

### Ændret

- Værktøjslinjen er samlet i grupper (værktøjer, slet, fortryd/gentag, zoom, eksport). På en mobil fylder den to rækker i stedet for tre.
- PNG/PDF-teksten på eksportknapperne er nu 12 px i stedet for 9,6 px.
- Farve- og tykkelseslinjen oven på tavlen er altid lys, ligesom tavlen. I mørk tilstand var den sorte pen før næsten usynlig.
- Fokusringen i værktøjslinjen ligger inden i knappen, så den ikke dækker nabo-knapperne.
- Sedlerne har en svag limkant og en blødere skygge, viser en greb-markør i Vælg og toner ind, når de oprettes. Ingen animation ved `prefers-reduced-motion: reduce`.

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
