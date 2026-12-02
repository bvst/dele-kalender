import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { hentTekstbiter } from "../src/parser/pdftekst.js";
import { tolkPlan } from "../src/parser/plan.js";
import { normalizeEvent } from "../src/normalize.js";

const fasit = JSON.parse(fs.readFileSync("fixtures/merkedager-2026-27.json", "utf8")).hendelser.map(normalizeEvent);

test("merkedager 2026–27: alle hendelser får samme datoer som den kontrollerte fasiten", async () => {
  const biter = await hentTekstbiter(pdfjs, new Uint8Array(fs.readFileSync("fixtures/merkedager-2026-27.pdf")));
  const plan = tolkPlan(biter);
  assert.equal(plan.barnehageår, 2026);
  assert.equal(plan.kalendernavnForslag, "Merkedager i barnehageåret 2026-2027");

  const hendelser = plan.hendelser.map(normalizeEvent);
  assert.equal(hendelser.length, fasit.length);
  const nøkkel = (e) => [e.start, e.slutt, e.starttid, e.sluttid].join(" ");
  assert.deepEqual(hendelser.map(nøkkel).sort(), fasit.map(nøkkel).sort());

  // Kategorier for noen viktige typer
  const finn = (t) => hendelser.find((e) => e.tittel.startsWith(t));
  assert.equal(finn("Påskeferie").kategori, "stengt");
  assert.equal(finn("Planleggingsdag (stengt)").kategori, "stengt");
  assert.equal(finn("Kristi himmelfarts").kategori, "fridag");
  assert.equal(finn("Vinterferie for skolen").kategori, "skoleferie");
  assert.equal(finn("Foreldremøte for hele").kategori, "foreldre");
  assert.equal(finn("SU-møte").kategori, "mote");

  // Uklare datoer skal merkes for kontroll
  for (const t of ["Tilvenning", "Barnehagedagen", "Vinteraktivitetsdag", "Fotografering", "Lucia", "Barnas julebord"]) {
    assert.ok(finn(t).merknad, `«${t}» skulle vært merket`);
  }
});

test("liste uten tabell", () => {
  let y = 800;
  const linje = (str) => ({ str, x: 50, y: (y -= 20), side: 1, høyde: 11 });
  const biter = [
    linje("Avdeling Furuskauen – høsten 2026"),
    linje("Oktober"),
    linje("12.10 Tur til skogen"),
    linje("Foreldrekaffe – 15.10 kl. 14.30-15.30"),
    linje("Uke 43: Høstferieuke"),
    linje("Vi gleder oss!"),
  ];
  const plan = tolkPlan(biter, { idag: new Date("2026-09-01") });
  const h = plan.hendelser.map(normalizeEvent);
  assert.deepEqual(
    h.map((e) => [e.tittel, e.start, e.starttid]),
    [
      ["Tur til skogen", "2026-10-12", null],
      ["Foreldrekaffe", "2026-10-15", "14:30"],
      ["Høstferieuke", "2026-10-19", null],
    ],
  );
});
