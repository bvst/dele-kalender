import { $, esc, fileToBase64, showError, EKSEMPEL_SLUG } from "../ui.js";
import { store, apiKeyStore } from "../store.js";
import { normalizeEvent, sortEvents } from "../normalize.js";
import { ExtractionError } from "../errors.js";
import eksempel from "../../fixtures/merkedager-2026-27.json";

const fileInput = $("#pdf");
const drop = $("#drop");
const errorEl = $("#error");

$("#eksempelLenke").href = `kalender.html?k=${EKSEMPEL_SLUG}`;
$("#apikey").value = apiKeyStore.get();

function setFile(file) {
  if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
    showError(errorEl, "Filen må være en PDF.");
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    showError(errorEl, "Filen er for stor (maks 20 MB).");
    return;
  }
  const dt = new DataTransfer();
  dt.items.add(file);
  fileInput.files = dt.files;
  $("#dropText").textContent = "📄 " + file.name;
  showError(errorEl, "");
}

drop.addEventListener("click", () => fileInput.click());
drop.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fileInput.click();
  }
});
fileInput.addEventListener("change", () => fileInput.files[0] && setFile(fileInput.files[0]));
drop.addEventListener("dragover", (e) => {
  e.preventDefault();
  drop.classList.add("over");
});
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  drop.classList.remove("over");
  if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
});

function busy(on) {
  $("#submit").disabled = $("#demo").disabled = on;
  $("#working").classList.toggle("hidden", !on);
}

function opprett(resultat, kildefil) {
  const kalender = store.create({
    navn: $("#navn").value.trim() || resultat.kalendernavnForslag || "Barnehagekalender",
    kildefil,
    hendelser: sortEvents(resultat.hendelser.map(normalizeEvent)),
  });
  location.href = `rediger.html?id=${kalender.id}`;
}

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  showError(errorEl, "");
  const file = fileInput.files[0];
  if (!file) return showError(errorEl, "Velg en PDF-fil først.");
  const apiKey = $("#apikey").value.trim();
  if (!apiKey) return showError(errorEl, "Lim inn en API-nøkkel for å lese egne PDF-er – eller trykk «Prøv med eksempelplanen».");
  apiKeyStore.set(apiKey);

  busy(true);
  try {
    // Lastes først når den trengs, så siden åpner raskt
    const { extractEventsFromPdf } = await import("../extract.js");
    const resultat = await extractEventsFromPdf(await fileToBase64(file), { apiKey, hint: $("#hint").value.trim() });
    opprett(resultat, file.name);
  } catch (err) {
    console.error(err);
    showError(errorEl, err instanceof ExtractionError ? err.message : "Noe gikk galt under lesingen. Prøv igjen.");
    busy(false);
  }
});

$("#demo").addEventListener("click", () => opprett(eksempel, "Merkedager_26-27.pdf (eksempel)"));

const list = store.list();
$("#list").innerHTML = list.length
  ? list
      .map((k) => {
        const antall = k.hendelser.filter((e) => e.medIKalender).length;
        const sjekk = k.hendelser.filter((e) => e.usikker || e.merknad).length;
        return `
    <li>
      <div>
        <a href="rediger.html?id=${k.id}"><strong>${esc(k.navn)}</strong></a><br>
        <span class="hint">${antall} hendelser · endret ${new Date(k.oppdatert).toLocaleDateString("nb-NO")}</span>
      </div>
      <div>
        ${k.publisert ? '<span class="badge on">Publisert</span>' : '<span class="badge">Utkast</span>'}
        ${sjekk ? `<span class="badge warn">${sjekk} å sjekke</span>` : ""}
        ${k.publisert ? `<a class="btn secondary" href="kalender.html?lokal=${k.id}">Foreldresiden</a>` : ""}
      </div>
    </li>`;
      })
      .join("")
  : '<li class="hint">Ingen kalendere ennå. Last opp en plan, eller prøv eksempelplanen.</li>';
