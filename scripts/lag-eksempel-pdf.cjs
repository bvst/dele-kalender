// Lager fixtures/merkedager-2026-27.pdf: en eksempelplan uten logo, med samme oppsett som
// en vanlig «Merkedager»-tabell (to kolonnegrupper side om side). Brukes av testene og demoen.
// Kjør: node scripts/lag-eksempel-pdf.cjs  (krever Playwright med Chromium)
const { chromium } = require("playwright");
const path = require("node:path");

const rader = [
  ["Juli", ["Sommerferie"], ["Stengt i uke", "28-29 i 2026"], "Januar", ["Planleggingsdag"], ["04.01"]],
  ["August", ["Tilvenning"], [], "Februar", ["Samefolkets dag markeres", "Vinterferie for skolen", "Utkledningsdag", "SU-møte"], ["05.02", "Uke 8", "19.02", "18.02 (kl 17.15-", "19.45)"]],
  ["September", ["Foreldremøter", "", "Planleggingsdag"], ["Uke 38", "", "24. og 25."], "Mars", ["Vinteraktivitetsdag", "Barnehagedagen", "Påskearrangement med foresatte", "Påskeferie"], ["Uke 9/10", "Dato kommer", "Uke 11", "Stengt 24.03.27-", "29.03.27"]],
  ["Oktober", ["Høstferie for skolen", "SU-møte", "", "FN-dagen markeres"], ["Uke 40", "7.oktober", "(17.15-19.45)", "23.10"], "April", ["Rusken", "Skolebarna på besøk", "Foreldremøte for hele barnehagen", "FUS-dagen"], ["07.04", "Uke 16", "Onsdag 14.04", "29.04"]],
  ["November", ["", "Juleallé åpning med foresatte"], ["", "26.11"], "Mai", ["Dugnad", "Fotografering", "Feiring av 17.mai i barnehagen", "Kristi himmelfarts dag (fri)", "Planleggingsdag (stengt)", "2.Pinsedag (fri)", "Aktivitetsuke for furuskauen"], ["4+5/5", "19.05??", "14.05", "06.05", "07.05", "17.05", "Uke 21"]],
  ["Desember", ["Lucia", "Nissefest", "Barnas julebord", "Juleferie"], ["12.12", "18.12", "5.12", "24.12-04.01.27"], "Juni", ["Felles aktivitetsdag", "Sommerfest for barn og foreldre", "Planleggingsdag(stengt)", "Su møte"], ["03.06", "02.06", "11.06", "16.06 (17-18)"]],
];

const celle = (linjer) => linjer.map((l) => l || "&nbsp;").join("<br>");
const html = `<!doctype html><html lang="nb"><head><meta charset="utf-8"><style>
  @page { size: A4 landscape; margin: 14mm; }
  body { font-family: "DejaVu Sans", Arial, sans-serif; font-size: 10pt; line-height: 1.45; }
  h1 { text-align: center; font-weight: normal; font-size: 22pt; margin: 0 0 12px; }
  table { border-collapse: collapse; width: 100%; }
  td, th { border: 1px solid #333; vertical-align: top; padding: 2px 5px; text-align: left; white-space: nowrap; }
  th, td.m { background: #9dc3e6; font-weight: bold; }
</style></head><body>
<h1>Merkedager i barnehageåret 2026-2027</h1>
<table><tr><th>Måned</th><th>Aktiviteter</th><th>Dato</th><th>Måned</th><th>Aktiviteter</th><th>Dato</th></tr>
${rader.map(([m1, a1, d1, m2, a2, d2]) => `<tr><td class="m">${m1}</td><td>${celle(a1)}</td><td>${celle(d1)}</td><td class="m">${m2}</td><td>${celle(a2)}</td><td>${celle(d2)}</td></tr>`).join("\n")}
</table></body></html>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html);
  const ut = path.join(__dirname, "..", "fixtures", "merkedager-2026-27.pdf");
  await page.pdf({ path: ut, preferCSSPageSize: true, printBackground: true });
  await browser.close();
  console.log("Skrev", ut);
})();
