// Gjør om rå hendelser (fra Claude eller eksempeldata) til hendelser med faste datoer,
// og legger til advarsler som de ansatte bør se på før publisering.
import { addDays, isoWeekMonday, isWeekend, parseISODate, weekdayName } from "./dates.js";
import { KATEGORI_NØKLER } from "./kategorier.js";

const TID = /^([01]\d|2[0-3]):[0-5]\d$/;

export function normalizeEvent(raw) {
  const merknader = [];
  if (raw.merknad) merknader.push(raw.merknad.trim());

  let start = null;
  let slutt = null;

  if (raw.datoType === "uke" && raw.uke && raw.aar) {
    const sisteUke = raw.ukeSlutt && raw.ukeSlutt >= raw.uke ? raw.ukeSlutt : raw.uke;
    start = isoWeekMonday(raw.aar, raw.uke);
    slutt = addDays(isoWeekMonday(raw.aar, sisteUke), 4); // mandag–fredag
  } else if (raw.datoType === "dato" || raw.datoType === "periode") {
    start = parseISODate(raw.startdato) ? raw.startdato : null;
    slutt = parseISODate(raw.sluttdato) ? raw.sluttdato : start;
    if (start && slutt < start) slutt = start;
  }

  if (!start) {
    merknader.push("Mangler dato – fyll inn før hendelsen kan tas med i kalenderen.");
  } else if (start === slutt && isWeekend(start)) {
    merknader.push(`Datoen er en ${weekdayName(start)} – sjekk at den stemmer.`);
  }

  const starttid = TID.test(raw.starttid ?? "") ? raw.starttid : null;
  const sluttid = starttid && TID.test(raw.sluttid ?? "") ? raw.sluttid : null;

  return {
    id: crypto.randomUUID(),
    tittel: (raw.tittel ?? "").trim() || "Uten tittel",
    beskrivelse: (raw.beskrivelse ?? "").trim(),
    start,
    slutt,
    starttid,
    sluttid,
    kategori: KATEGORI_NØKLER.includes(raw.kategori) ? raw.kategori : "annet",
    gruppe: (raw.gruppe ?? "").trim(),
    usikker: Boolean(raw.usikker) || !start,
    medIKalender: Boolean(start),
    merknad: merknader.join(" "),
    kilde: (raw.kildetekst ?? "").trim(),
  };
}

export function sortEvents(events) {
  return [...events].sort((a, b) => {
    if (!a.start) return 1;
    if (!b.start) return -1;
    return a.start.localeCompare(b.start) || (a.starttid ?? "").localeCompare(b.starttid ?? "");
  });
}

/**
 * Validerer en hendelse som er redigert av en ansatt. Kaster en feil med norsk tekst ved ugyldige data.
 */
export function validateEditedEvent(e) {
  const out = {
    id: typeof e.id === "string" && e.id ? e.id : crypto.randomUUID(),
    tittel: String(e.tittel ?? "").trim(),
    beskrivelse: String(e.beskrivelse ?? "").trim(),
    start: e.start || null,
    slutt: e.slutt || e.start || null,
    starttid: e.starttid || null,
    sluttid: e.sluttid || null,
    kategori: KATEGORI_NØKLER.includes(e.kategori) ? e.kategori : "annet",
    gruppe: String(e.gruppe ?? "").trim(),
    usikker: Boolean(e.usikker),
    medIKalender: Boolean(e.medIKalender),
    merknad: String(e.merknad ?? ""),
    kilde: String(e.kilde ?? ""),
  };
  if (!out.tittel) throw new Error("Alle hendelser må ha en tittel.");
  if (out.start && !parseISODate(out.start)) throw new Error(`Ugyldig dato for «${out.tittel}».`);
  if (out.slutt && !parseISODate(out.slutt)) throw new Error(`Ugyldig sluttdato for «${out.tittel}».`);
  if (out.start && out.slutt < out.start) throw new Error(`Sluttdato er før startdato for «${out.tittel}».`);
  if (out.starttid && !TID.test(out.starttid)) throw new Error(`Ugyldig klokkeslett for «${out.tittel}».`);
  if (out.sluttid && !TID.test(out.sluttid)) throw new Error(`Ugyldig klokkeslett for «${out.tittel}».`);
  if (!out.starttid) out.sluttid = null;
  if (out.medIKalender && !out.start) throw new Error(`«${out.tittel}» mangler dato og kan ikke tas med i kalenderen.`);
  return out;
}
