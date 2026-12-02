import { $, esc, showError, EKSEMPEL_SLUG } from "../ui.js";
import { store } from "../store.js";
import { normalizeEvent, sortEvents } from "../normalize.js";
import { BrukerFeil } from "../errors.js";

const fileInput = $("#pdf");
const drop = $("#drop");
const errorEl = $("#error");

$("#eksempelLenke").href = `kalender.html?k=${EKSEMPEL_SLUG}`;

// Barnehageår: «Automatisk» eller et valgt år
const iÅr = new Date().getFullYear();
$("#aar").innerHTML =
  '<option value="">Finn automatisk</option>' +
  [iÅr - 1, iÅr, iÅr + 1].map((å) => `<option value="${å}">${å}–${å + 1}</option>`).join("");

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

function opprett(plan, kildefil) {
  const kalender = store.create({
    navn: $("#navn").value.trim() || plan.kalendernavnForslag || "Barnehagekalender",
    kildefil,
    hendelser: sortEvents(plan.hendelser.map(normalizeEvent)),
  });
  location.href = `rediger.html?id=${kalender.id}`;
}

async function les(hentData, kildefil) {
  showError(errorEl, "");
  busy(true);
  try {
    // pdf.js lastes først når den trengs, så siden åpner raskt
    const { lesPlanFraPdf } = await import("../parser/les-pdf.js");
    const valgtÅr = $("#aar").value;
    const plan = await lesPlanFraPdf(await hentData(), { barnehageår: valgtÅr ? +valgtÅr : undefined });
    opprett(plan, kildefil);
  } catch (err) {
    console.error(err);
    showError(errorEl, err instanceof BrukerFeil ? err.message : "Noe gikk galt under lesingen av PDF-en. Prøv igjen.");
    busy(false);
  }
}

$("#form").addEventListener("submit", (e) => {
  e.preventDefault();
  const file = fileInput.files[0];
  if (!file) return showError(errorEl, "Velg en PDF-fil først.");
  les(async () => new Uint8Array(await file.arrayBuffer()), file.name);
});

$("#demo").addEventListener("click", () =>
  les(async () => {
    const res = await fetch("eksempel/merkedager-2026-27.pdf");
    if (!res.ok) throw new BrukerFeil("Fant ikke eksempelplanen.");
    return new Uint8Array(await res.arrayBuffer());
  }, "Merkedager_26-27.pdf (eksempel)"),
);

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
