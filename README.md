# Barnehagekalender (prototype)

Ansatte laster opp en plan som PDF (årsplan, merkedager eller avdelingsplan). Claude leser planen og gjør den om til hendelser. Ansatte kontrollerer og retter hendelsene, og publiserer en kalender som foreldre kan abonnere på (iPhone, Google, Outlook).

## Slik fungerer det

1. **Last opp** – PDF-en sendes til Claude (`claude-opus-5-5`), som returnerer strukturerte hendelser.
2. **Kontroller** – hendelser med uklare datoer blir merket gult: «Dato kommer», «uke 9/10», «19.05??», datoer som faller på lørdag/søndag osv. Ukenumre regnes om til mandag–fredag i koden, ikke av modellen.
3. **Publiser** – kalenderen blir en `.ics`-fil som foreldre abonnerer på med `webcal://`. Hendelsene har faste ID-er, så endringer oppdateres hos foreldrene i stedet for å lage duplikater.

## Prototypen på GitHub Pages

GitHub Pages serverer bare statiske filer. Derfor gjelder dette for demoen:

- **Eksempelkalenderen** (`fixtures/merkedager-2026-27.json`, hentet fra *Merkedager 2026–27*) blir bygget til `kalendere/merkedager-2026-27.ics`. Den er en ekte kalender som foreldre kan abonnere på.
- **Egne PDF-er** leses rett fra nettleseren med den ansattes egen Claude-API-nøkkel. Nøkkelen ligger bare i fanen (sessionStorage).
- **Kalendere de ansatte lager** lagres i nettleseren (localStorage) og kan lastes ned som `.ics`. De har ingen abonnementsadresse.

### Publisere

1. Gå til **Settings → Pages** i repoet og velg **Source: GitHub Actions**.
2. Flett inn på `main`. Arbeidsflyten `.github/workflows/pages.yml` bygger og publiserer siden. Den kan også startes for hånd under **Actions**.

Siden havner på `https://<bruker>.github.io/dele-kalender/`.

### Kjøre lokalt

```bash
npm install
npm start          # bygger til dist/ og starter http://localhost:8080
```

## Før ekte bruk

Prototypen trenger en liten server (eller serverløs funksjon) for å:

- holde API-nøkkelen hemmelig, så ansatte ikke må lime inn sin egen
- lagre kalenderne og servere `.ics`-adressene, så nye kalendere og endringer kan publiseres uten ny bygging
- kreve innlogging for ansatte

## Struktur

| Mappe | Innhold |
|---|---|
| `src/extract.js` | Leser PDF med Claude (strukturert utdata) |
| `src/normalize.js` | Gjør om uker/perioder til datoer og legger på advarsler |
| `src/ics.js` | Lager iCalendar-fil (Europe/Oslo, heldags- og klokkeslett-hendelser) |
| `src/pages/` | Kode for sidene: opplasting, kontroll, foreldreside |
| `site/` | HTML og CSS |
| `scripts/build.mjs` | Bygger `dist/` og de publiserte kalenderne |
