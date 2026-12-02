import { $, esc, showError, downloadFile, filnavn } from "../ui.js";
import { store } from "../store.js";
import { KATEGORIER } from "../kategorier.js";
import { sortEvents, validateEditedEvent } from "../normalize.js";
import { buildIcs } from "../ics.js";
import { formatLong } from "../dates.js";

const id = new URLSearchParams(location.search).get("id");
const kalender = id && store.get(id);
let hendelser = kalender ? structuredClone(kalender.hendelser) : [];
let filter = "alle";
let dirty = false;

const errorEl = $("#error");
const savedEl = $("#saved");

const trengerSjekk = (e) => e.usikker || Boolean(e.merknad) || !e.start;

if (!kalender) {
  $("#notFound").classList.remove("hidden");
} else {
  $("#app").classList.remove("hidden");
  $("#navn").value = kalender.navn;
  $("#beskrivelse").value = kalender.beskrivelse;
  $("#kilde").textContent = kalender.kildefil
    ? `Hentet fra ${kalender.kildefil}. Gå gjennom hendelsene, spesielt de som er merket gult, før du publiserer.`
    : "";
  render();
}

function markDirty() {
  dirty = true;
  savedEl.classList.add("hidden");
}

function kategoriOptions(valgt) {
  return Object.entries(KATEGORIER)
    .map(([k, v]) => `<option value="${k}"${k === valgt ? " selected" : ""}>${esc(v)}</option>`)
    .join("");
}

function eventHtml(e, i) {
  const flag = trengerSjekk(e);
  const datoTekst = e.start ? formatLong(e.start) + (e.slutt && e.slutt !== e.start ? ` – ${formatLong(e.slutt)}` : "") : "";
  return `
  <article class="event${flag ? " flag" : ""}${e.medIKalender ? "" : " off"}" data-i="${i}">
    ${e.merknad ? `<div class="note">⚠️ ${esc(e.merknad)} <button type="button" class="link" data-action="ok">Merk som sjekket</button></div>` : ""}
    <div class="grid">
      <div><label>Tittel</label><input type="text" data-f="tittel" value="${esc(e.tittel)}"></div>
      <div><label>Kategori</label><select data-f="kategori">${kategoriOptions(e.kategori)}</select></div>
      <div><label>Gjelder <span class="hint">(avdeling)</span></label><input type="text" data-f="gruppe" value="${esc(e.gruppe)}" placeholder="Hele barnehagen"></div>
    </div>
    <div class="grid2" style="margin-top:10px">
      <div><label>Fra dato</label><input type="date" data-f="start" value="${e.start ?? ""}"></div>
      <div><label>Til dato</label><input type="date" data-f="slutt" value="${e.slutt ?? ""}"></div>
      <div><label>Fra kl. <span class="hint">(valgfritt)</span></label><input type="time" data-f="starttid" value="${e.starttid ?? ""}"></div>
      <div><label>Til kl.</label><input type="time" data-f="sluttid" value="${e.sluttid ?? ""}"></div>
    </div>
    <div style="margin-top:10px"><label>Beskrivelse</label><textarea data-f="beskrivelse" rows="1">${esc(e.beskrivelse)}</textarea></div>
    <div class="checks">
      <label><input type="checkbox" data-f="medIKalender"${e.medIKalender ? " checked" : ""}> Ta med i kalenderen</label>
      <label><input type="checkbox" data-f="usikker"${e.usikker ? " checked" : ""}> Dato ikke bekreftet</label>
      <button type="button" class="link" data-action="remove">Fjern</button>
    </div>
    ${datoTekst ? `<div class="src">📅 ${esc(datoTekst)}</div>` : ""}
    ${e.kilde ? `<div class="src">I planen: «${esc(e.kilde)}»</div>` : ""}
  </article>`;
}

function render() {
  const visible = hendelser
    .map((e, i) => [e, i])
    .filter(([e]) => (filter === "sjekk" ? trengerSjekk(e) : filter === "av" ? !e.medIKalender : true));

  $("#events").innerHTML = visible.length
    ? visible.map(([e, i]) => eventHtml(e, i)).join("")
    : '<p class="hint">Ingen hendelser her.</p>';

  const antallSjekk = hendelser.filter(trengerSjekk).length;
  const summary = $("#summary");
  summary.classList.toggle("hidden", antallSjekk === 0);
  summary.textContent = `${antallSjekk} av ${hendelser.length} hendelser bør sjekkes (merket gult). Rett opp datoene, eller fjern haken for «Ta med i kalenderen».`;

  document.querySelectorAll("[data-filter]").forEach((b) => {
    b.classList.toggle("secondary", b.dataset.filter !== filter);
  });
}

$("#events").addEventListener("input", (ev) => {
  const card = ev.target.closest("[data-i]");
  const f = ev.target.dataset.f;
  if (!card || !f) return;
  const e = hendelser[+card.dataset.i];
  e[f] = ev.target.type === "checkbox" ? ev.target.checked : ev.target.value || (f === "tittel" || f === "beskrivelse" || f === "gruppe" ? "" : null);
  if (f === "start" && e.start && (!e.slutt || e.slutt < e.start)) {
    e.slutt = e.start;
    card.querySelector('[data-f="slutt"]').value = e.start;
  }
  if (f === "start" && e.start && !e.medIKalender) {
    e.medIKalender = true;
    card.querySelector('[data-f="medIKalender"]').checked = true;
  }
  if (ev.target.type === "checkbox") card.classList.toggle("off", !e.medIKalender);
  markDirty();
});

$("#events").addEventListener("click", (ev) => {
  const action = ev.target.dataset.action;
  const card = ev.target.closest("[data-i]");
  if (!action || !card) return;
  const i = +card.dataset.i;
  if (action === "remove") hendelser.splice(i, 1);
  if (action === "ok") hendelser[i].merknad = "";
  markDirty();
  render();
});

document.querySelectorAll("[data-filter]").forEach((b) =>
  b.addEventListener("click", () => {
    filter = b.dataset.filter;
    render();
  }),
);

$("#add").addEventListener("click", () => {
  hendelser.push({
    id: crypto.randomUUID(), tittel: "Ny hendelse", beskrivelse: "", start: null, slutt: null,
    starttid: null, sluttid: null, kategori: "aktivitet", gruppe: "", usikker: false,
    medIKalender: false, merknad: "", kilde: "",
  });
  filter = "alle";
  markDirty();
  render();
  const cards = document.querySelectorAll(".event");
  cards[cards.length - 1]?.scrollIntoView({ behavior: "smooth", block: "center" });
});

$("#navn").addEventListener("input", markDirty);
$("#beskrivelse").addEventListener("input", markDirty);

function lagre(changes = {}) {
  showError(errorEl, "");
  try {
    const navn = $("#navn").value.trim();
    if (!navn) throw new Error("Kalenderen må ha et navn.");
    const gyldige = sortEvents(hendelser.map(validateEditedEvent));
    const oppdatert = store.update(id, {
      navn,
      beskrivelse: $("#beskrivelse").value.trim(),
      hendelser: gyldige,
      ...changes,
    });
    hendelser = structuredClone(oppdatert.hendelser);
    dirty = false;
    render();
    return oppdatert;
  } catch (err) {
    showError(errorEl, err.message);
    return null;
  }
}

$("#save").addEventListener("click", () => {
  if (lagre()) {
    savedEl.textContent = "Utkastet er lagret.";
    savedEl.classList.remove("hidden");
  }
});

$("#publish").addEventListener("click", () => {
  const usikreMed = hendelser.filter((e) => e.medIKalender && trengerSjekk(e)).length;
  if (usikreMed && !confirm(`${usikreMed} hendelser er fortsatt merket gult. Vil du publisere likevel?`)) return;
  const k = lagre({ publisert: true, publisertTid: new Date().toISOString() });
  if (k) location.href = `kalender.html?lokal=${k.id}`;
});

$("#download").addEventListener("click", () => {
  const k = lagre();
  if (k) downloadFile(filnavn(k.navn), buildIcs(k, { host: location.hostname || "dele-kalender" }), "text/calendar");
});

$("#delete").addEventListener("click", () => {
  if (!confirm("Vil du slette kalenderen? Dette kan ikke angres.")) return;
  dirty = false;
  store.remove(id);
  location.href = "./";
});

window.addEventListener("beforeunload", (e) => {
  if (dirty) e.preventDefault();
});
