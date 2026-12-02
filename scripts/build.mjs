// Bygger den statiske nettsiden til dist/ (for GitHub Pages).
// - Pakker JavaScript for sidene med esbuild
// - Kopierer HTML/CSS
// - Lager publiserte kalendere (JSON + .ics) fra fixtures/, slik at foreldre kan abonnere på dem
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { normalizeEvent, sortEvents } from "../src/normalize.js";
import { buildIcs } from "../src/ics.js";

const OUT = "dist";
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "kalendere"), { recursive: true });

await build({
  entryPoints: ["src/pages/index.js", "src/pages/rediger.js", "src/pages/kalender.js"],
  outdir: path.join(OUT, "assets"),
  bundle: true,
  splitting: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  minify: true,
  logLevel: "info",
});

fs.cpSync("site", OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, ".nojekyll"), "");
// pdf.js trenger en egen «worker»-fil ved siden av koden
fs.copyFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", path.join(OUT, "assets", "pdf.worker.min.mjs"));
// Eksempelplanen, så «Prøv med eksempelplanen» leser en ekte PDF
fs.mkdirSync(path.join(OUT, "eksempel"), { recursive: true });
fs.copyFileSync("fixtures/merkedager-2026-27.pdf", path.join(OUT, "eksempel", "merkedager-2026-27.pdf"));

// Kalendere som publiseres sammen med nettsiden
const PUBLISERTE = [
  {
    slug: "merkedager-2026-27",
    fixture: "fixtures/merkedager-2026-27.json",
    navn: "Merkedager i barnehageåret 2026–2027",
    beskrivelse: "Planleggingsdager, ferier, foreldremøter og andre viktige datoer for hele barnehagen.",
  },
];

// Stabile ID-er, så kalenderappene oppdaterer hendelser i stedet for å lage duplikater ved ny bygging
function stabilId(slug, raw) {
  const h = createHash("sha1").update(`${slug}|${raw.tittel}|${raw.kildetekst}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

const host = process.env.PAGES_HOST ?? "dele-kalender.github.io";
for (const p of PUBLISERTE) {
  const raw = JSON.parse(fs.readFileSync(p.fixture, "utf8"));
  const hendelser = sortEvents(raw.hendelser.map((r) => ({ ...normalizeEvent(r), id: stabilId(p.slug, r) })));
  const kalender = {
    navn: p.navn,
    beskrivelse: p.beskrivelse,
    publisertTid: new Date().toISOString(),
    hendelser: hendelser
      .filter((e) => e.medIKalender)
      .map(({ id, tittel, beskrivelse, start, slutt, starttid, sluttid, kategori, gruppe, usikker }) => ({
        id, tittel, beskrivelse, start, slutt, starttid, sluttid, kategori, gruppe, usikker, medIKalender: true,
      })),
  };
  fs.writeFileSync(path.join(OUT, "kalendere", `${p.slug}.json`), JSON.stringify(kalender, null, 2));
  fs.writeFileSync(path.join(OUT, "kalendere", `${p.slug}.ics`), buildIcs(kalender, { host }));
  console.log(`Publisert kalender: kalendere/${p.slug}.ics (${kalender.hendelser.length} hendelser)`);
}
