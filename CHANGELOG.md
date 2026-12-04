# Changelog

Formatet følger [Keep a Changelog](https://keepachangelog.com/da/1.1.0/).

## [Ikke udgivet]

### Tilføjet

- Håndtag i den valgte seddels eller rammes nederste højre hjørne: træk for at ændre størrelsen (mus, pen og finger). Kan fortrydes.
- En tom tavle viser en kort hjælp som en stiplet pladsholder-seddel. Den fanger ingen klik og forsvinder med det første element eller med et andet værktøj.
- Det valgte værktøj (seddel, pil, ramme, pen) fortæller nederst på tavlen, hvad man gør med det.
- "Vis hele tavlen": en knap i zoom-gruppen og genvejen `Shift+1` passer hele tavlen (`tavlensGraenser`) ind på skærmen med zoom klemt til 10 %–400 %. Knappen er inaktiv på en tom tavle.
- Størrelse fra tastaturet: `Shift+Alt`+piletaster ændrer en fokuseret seddels eller rammes størrelse med 10 enheder ad gangen. Kan fortrydes, og den nye størrelse læses op.
- Rammer kan nås med Tab (titellinjen) og bruges med tastaturet som sedler: `Enter` retter titlen, piletaster flytter rammen med dens sedler, `Delete` sletter.

### Ændret

- Værktøjslinjen er samlet i grupper (værktøjer, slet, fortryd/gentag, zoom, eksport). På en mobil fylder den to rækker i stedet for tre.
- PNG/PDF-teksten på eksportknapperne er nu 12 px i stedet for 9,6 px.
- Farve- og tykkelseslinjen oven på tavlen er altid lys, ligesom tavlen. I mørk tilstand var den sorte pen før næsten usynlig.
- Fokusringen i værktøjslinjen ligger inden i knappen, så den ikke dækker nabo-knapperne.
- Sedlerne har en svag limkant og en blødere skygge, viser en greb-markør i Vælg og toner ind, når de oprettes. Ingen animation ved `prefers-reduced-motion: reduce`.
- PNG- og PDF-eksportens sedler har samme papir-look som skærmen (afrundede hjørner, blød skygge, limkant).
- Værktøjslinjen er ét Tab-stop (roving tabindex): piletaster, Home og End flytter mellem knapperne. Slet ligger i samme gruppe som fortryd og gentag, så linjen stadig fylder to rækker på mobil.
- "Kopiér" hedder nu "Kopiér link" og går tilbage fra "Kopieret" efter 2 sekunder. Skærmlæsere får "Linket er kopieret." Uden udklipsholder får linkfeltet fokus, så linket kan kopieres i hånden.
- På mobil står status, deltagere og "Kopiér link" på én række, når tavlen er delt. Linkfeltet vises fra 640 px (eller når kopieringen fejler).

### Rettet

- Hjælpen "Tavlen er tom" blinkede et øjeblik, når man åbnede et delt link, før rummets indhold var hentet. Den vises nu kun, når tavlens indhold er kendt (status lokal eller forbundet).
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
