import { test } from "node:test";
import assert from "node:assert/strict";
import { tolkDatotekst, månedFraTekst } from "../src/parser/datotekst.js";
import { finnBarnehageår } from "../src/parser/plan.js";

const årFor = (m) => (m >= 8 ? 2026 : 2027);
const tolk = (tekst, måned = null) => tolkDatotekst(tekst, { måned, årFor });

test("enkeltdato bruker barnehageåret", () => {
  assert.equal(tolk("04.01").startdato, "2027-01-04");
  assert.equal(tolk("5.12").startdato, "2026-12-05");
  assert.equal(tolk("14.04.28").startdato, "2028-04-14");
});

test("periode over nyttår", () => {
  const r = tolk("24.12-04.01.27");
  assert.deepEqual([r.datoType, r.startdato, r.sluttdato], ["periode", "2026-12-24", "2027-01-04"]);
});

test("periode delt over to linjer, med «stengt»", () => {
  const r = tolk("Stengt 24.03.27- 29.03.27");
  assert.deepEqual([r.startdato, r.sluttdato, r.stengt], ["2027-03-24", "2027-03-29", true]);
});

test("uker", () => {
  assert.deepEqual([tolk("Uke 38").uke, tolk("Uke 38").aar], [38, 2026]);
  const r = tolk("Stengt i uke 28-29 i 2026", 7);
  assert.deepEqual([r.uke, r.ukeSlutt, r.aar], [28, 29, 2026]);
  const alt = tolk("Uke 9/10", 3);
  assert.deepEqual([alt.uke, alt.ukeSlutt, alt.usikker, alt.aar], [9, null, true, 2027]);
});

test("dager uten måned bruker måneden i raden", () => {
  const r = tolk("24. og 25.", 9);
  assert.deepEqual([r.startdato, r.sluttdato], ["2026-09-24", "2026-09-25"]);
  const d = tolk("4+5/5");
  assert.deepEqual([d.startdato, d.sluttdato], ["2027-05-04", "2027-05-05"]);
});

test("klokkeslett blir ikke lest som dato", () => {
  const a = tolk("18.02 (kl 17.15- 19.45)");
  assert.deepEqual([a.startdato, a.starttid, a.sluttid], ["2027-02-18", "17:15", "19:45"]);
  const b = tolk("7.oktober (17.15-19.45)");
  assert.deepEqual([b.startdato, b.starttid, b.sluttid], ["2026-10-07", "17:15", "19:45"]);
  const c = tolk("16.06 (17-18)");
  assert.deepEqual([c.startdato, c.starttid, c.sluttid], ["2027-06-16", "17:00", "18:00"]);
  assert.equal(tolk("12.03 kl. 9.30").starttid, "09:30");
});

test("usikre og manglende datoer flagges", () => {
  assert.equal(tolk("19.05??").usikker, true);
  const r = tolk("Dato kommer", 3);
  assert.deepEqual([r.datoType, r.usikker], ["ukjent", true]);
  assert.match(tolk("snart", 3).merknad, /Forstod ikke/);
});

test("ukedag som ikke stemmer med datoen flagges", () => {
  assert.equal(tolk("Onsdag 14.04").usikker, false);
  assert.match(tolk("Tirsdag 14.04").merknad, /onsdag/);
});

test("ugyldig dato godtas ikke", () => {
  assert.equal(tolk("31.02").datoType, "ukjent");
});

test("månedsnavn og barnehageår", () => {
  assert.equal(månedFraTekst("September").måned, 9);
  assert.equal(månedFraTekst("okt").måned, 10);
  assert.equal(månedFraTekst("Lucia"), null);
  assert.equal(finnBarnehageår("Merkedager i barnehageåret 2026-2027"), 2026);
  assert.equal(finnBarnehageår("Årsplan 2025/26"), 2025);
});
