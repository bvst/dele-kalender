# Barnehagekalender (prototype)

Ansatte laster opp en plan som PDF (årsplan, merkedager eller avdelingsplan). Planen gjøres om til hendelser med vanlige regler, uten AI. Ansatte kontrollerer og retter hendelsene, og publiserer en kalender som foreldre kan abonnere på (iPhone, Google, Outlook). PDF-en leses i nettleseren og sendes ikke noe sted.

## Slik fungerer det

1. **Last opp** – [pdf.js](https://mozilla.github.io/pdf.js/) (Mozilla) henter teksten og hvor den står på siden. Koden finner tabellen (kolonnene *Måned*, *Aktivitet* og *Dato*, også når de står flere ganger ved siden av hverandre) og kobler hver aktivitet med datoen på samme linje. Planer som er lister («12.12 Lucia», med månedsoverskrifter) forstås også.
2. **Tolk datoer** – norske datouttrykk tolkes med faste regler, f.eks. `04.01`, `24.12-04.01.27`, `Uke 38`, `uke 28-29 i 2026`, `24. og 25.`, `4+5/5`, `7.oktober`, `Onsdag 14.04`, `(kl 17.15-19.45)` og `(17-18)`. Barnehageåret leses fra planen («2026-2027»): august–desember hører til første år, januar–juli til det andre.
3. **Kontroller** – hendelser med uklare datoer blir merket gult: «Dato kommer», «uke 9/10», «19.05??», datoer på lørdag eller søndag, og ukedager som ikke stemmer med datoen.
4. **Publiser** – kalenderen blir en `.ics`-fil som foreldre abonnerer på med `webcal://`. Hendelsene har faste ID-er, så endringer oppdateres hos foreldrene i stedet for å lage duplikater.

## Prototypen på GitHub Pages

GitHub Pages serverer bare statiske filer. Derfor gjelder dette for demoen:

- **Eksempelkalenderen** (`fixtures/merkedager-2026-27.json`, hentet fra *Merkedager 2026–27*) blir bygget til `kalendere/merkedager-2026-27.ics`. Den er en ekte kalender som foreldre kan abonnere på.
- **Egne PDF-er** leses i nettleseren. Ingenting lastes opp.
- **Kalendere de ansatte lager** lagres i nettleseren (localStorage) og kan lastes ned som `.ics`. De har ingen abonnementsadresse.

### Publisere

1. Gå til **Settings → Pages** i repoet og velg **Source: GitHub Actions**.
2. Flett inn på `main`. Arbeidsflyten `.github/workflows/pages.yml` bygger og publiserer siden. Den kan også startes for hånd under **Actions**.

Siden havner på `https://<bruker>.github.io/dele-kalender/`.

### Kjøre lokalt

```bash
npm install
npm start          # bygger til dist/ og starter http://localhost:8080
npm test           # tester datotolkingen og eksempelplanen
```

## Begrensninger

- Skannede PDF-er (bilder uten tekst) kan ikke leses. Planen må være lagret som PDF fra Word, Pages eller lignende.
- Ukeplaner som rutenett (mandag–fredag som kolonner) støttes ikke ennå.
- Kontrollsiden er ment å fange opp resten, så ansatte bør alltid se gjennom hendelsene før de publiserer.

## Før ekte bruk

Prototypen trenger en liten server (eller serverløs funksjon) for å:

- lagre kalenderne og servere `.ics`-adressene, så nye kalendere og endringer kan publiseres uten ny bygging
- kreve innlogging for ansatte

## Struktur

| Mappe | Innhold |
|---|---|
| `src/parser/plan.js` | Finner tabell eller liste i PDF-teksten og lager hendelser |
| `src/parser/datotekst.js` | Tolker norske datouttrykk |
| `src/parser/les-pdf.js` | Leser PDF i nettleseren med pdf.js |
| `test/` | Tester, bl.a. at alle 36 hendelsene i eksempelplanen blir riktige |
| `scripts/lag-eksempel-pdf.cjs` | Lager eksempel-PDF-en (uten logo) som testene og demoen bruker |
| `src/normalize.js` | Gjør om uker/perioder til datoer og legger på advarsler |
| `src/ics.js` | Lager iCalendar-fil (Europe/Oslo, heldags- og klokkeslett-hendelser) |
| `src/pages/` | Kode for sidene: opplasting, kontroll, foreldreside |
| `site/` | HTML og CSS |
| `scripts/build.mjs` | Bygger `dist/` og de publiserte kalenderne |
