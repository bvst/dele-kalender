// Leser en PDF i nettleseren og tolker den som en barnehageplan. Ingen data sendes noe sted.
import * as pdfjs from "pdfjs-dist";
import { hentTekstbiter } from "./pdftekst.js";
import { tolkPlan } from "./plan.js";
import { BrukerFeil } from "../errors.js";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("./pdf.worker.min.mjs", import.meta.url).href;

export async function lesPlanFraPdf(data, { barnehageår } = {}) {
  let biter;
  try {
    biter = await hentTekstbiter(pdfjs, data);
  } catch (err) {
    if (err?.name === "PasswordException") throw new BrukerFeil("PDF-en er passordbeskyttet. Lagre den uten passord og prøv igjen.");
    throw new BrukerFeil("Klarte ikke å åpne PDF-en. Sjekk at filen ikke er skadet.");
  }
  if (biter.length === 0) {
    throw new BrukerFeil("Fant ingen tekst i PDF-en. Den er kanskje skannet som bilde – prøv å lagre planen som PDF direkte fra Word eller lignende.");
  }
  const plan = tolkPlan(biter, { barnehageår });
  if (plan.hendelser.length === 0) {
    throw new BrukerFeil("Fant ingen datoer i planen. Prototypen forstår tabeller med kolonnene «Måned», «Aktivitet» og «Dato», og lister som «12.12 Lucia».");
  }
  return plan;
}
