import { $, esc, showError, downloadFile, filnavn, EKSEMPEL_SLUG } from "../ui.js";
import { store } from "../store.js";
import { KATEGORIER } from "../kategorier.js";
import { sortEvents } from "../normalize.js";
import { buildIcs } from "../ics.js";
import { parseISODate } from "../dates.js";

const params = new URLSearchParams(location.search);
const lokalId = params.get("lokal");
const slug = params.get("k") ?? (lokalId ? null : EKSEMPEL_SLUG);
let visTidligere = false;
let kalender = null;

const MÅNED = new Intl.DateTimeFormat("nb-NO", { month: "long", year: "numeric", timeZone: "UTC" });
const UKEDAG = new Intl.DateTimeFormat("nb-NO", { weekday: "short", timeZone: "UTC" });
const KORT = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", timeZone: "UTC" });
const idag = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD i lokal tid

async function hent() {
  if (lokalId) {
    const k = store.get(lokalId);
    if (!k) throw new Error("Fant ikke kalenderen i denne nettleseren.");
    return k;
  }
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("Ugyldig kalenderadresse.");
  const res = await fetch(`kalendere/${slug}.json`);
  if (!res.ok) throw new Error("Kalenderen finnes ikke.");
  return res.json();
}

function oppsettAbonnement() {
  const https = new URL(`kalendere/${slug}.ics`, location.href).href;
  const webcal = https.replace(/^https?:/, "webcal:");
  $("#url").value = https;
  $("#webcal").href = webcal;
  $("#google").href = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  $("#outlook").href = `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=${encodeURIComponent(kalender.navn)}`;
  $("#copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(https);
    } catch {
      $("#url").select();
      document.execCommand("copy");
    }
    $("#copy").textContent = "Kopiert!";
    setTimeout(() => ($("#copy").textContent = "Kopier"), 2000);
  });
}

function oppsettLokal() {
  $("#abonner").classList.add("hidden");
  $("#lokal").classList.remove("hidden");
  $("#tilbake").href = `rediger.html?id=${lokalId}`;
  $("#download").addEventListener("click", () =>
    downloadFile(filnavn(kalender.navn), buildIcs(kalender, { host: location.hostname || "dele-kalender" }), "text/calendar"),
  );
}

function tidspunkt(e) {
  const deler = [];
  if (e.slutt && e.slutt !== e.start) deler.push(`${KORT.format(parseISODate(e.start))} – ${KORT.format(parseISODate(e.slutt))}`);
  if (e.starttid) deler.push(`kl. ${e.starttid}${e.sluttid ? `–${e.sluttid}` : ""}`);
  return deler.join(" · ");
}

function render() {
  const alle = sortEvents(kalender.hendelser.filter((e) => e.medIKalender !== false && e.start));
  const tidligere = alle.filter((e) => (e.slutt ?? e.start) < idag);
  const synlige = visTidligere ? alle : alle.filter((e) => (e.slutt ?? e.start) >= idag);

  $("#tidligereWrap").classList.toggle("hidden", tidligere.length === 0);
  $("#visTidligere").textContent = visTidligere ? "Skjul tidligere hendelser" : `Vis tidligere hendelser (${tidligere.length})`;

  const grupper = new Map();
  for (const e of synlige) {
    const key = e.start.slice(0, 7);
    if (!grupper.has(key)) grupper.set(key, []);
    grupper.get(key).push(e);
  }

  $("#list").innerHTML = synlige.length
    ? [...grupper.entries()]
        .map(
          ([key, events]) => `
      <section class="month">
        <h3>${MÅNED.format(parseISODate(key + "-01"))}</h3>
        ${events
          .map((e) => {
            const d = parseISODate(e.start);
            const meta = [
              tidspunkt(e),
              KATEGORIER[e.kategori],
              e.gruppe ? `Gjelder: ${e.gruppe}` : "",
              e.usikker ? "⚠️ Dato ikke bekreftet" : "",
            ].filter(Boolean);
            return `
          <div class="ev${(e.slutt ?? e.start) < idag ? " past" : ""}">
            <div class="date"><div class="d">${d.getUTCDate()}</div><div class="w">${UKEDAG.format(d)}</div></div>
            <div class="body" style="border-color: var(--k-${e.kategori})">
              <div class="title">${esc(e.tittel)}</div>
              <div class="meta">${meta.map(esc).join(" · ")}</div>
              ${e.beskrivelse ? `<div>${esc(e.beskrivelse)}</div>` : ""}
            </div>
          </div>`;
          })
          .join("")}
      </section>`,
        )
        .join("")
    : '<p class="hint">Ingen kommende hendelser.</p>';
}

try {
  kalender = await hent();
  document.title = `${kalender.navn} – Barnehagekalender`;
  $("#navn").textContent = kalender.navn;
  $("#beskrivelse").textContent = kalender.beskrivelse ?? "";
  $("#legend").innerHTML = Object.entries(KATEGORIER)
    .filter(([k]) => kalender.hendelser.some((e) => e.kategori === k))
    .map(([k, v]) => `<span style="--c: var(--k-${k})">${esc(v)}</span>`)
    .join("");
  if (kalender.publisertTid) {
    $("#oppdatert").textContent = `Sist oppdatert ${new Date(kalender.publisertTid).toLocaleDateString("nb-NO", { day: "numeric", month: "long", year: "numeric" })}.`;
  }
  lokalId ? oppsettLokal() : oppsettAbonnement();
  $("#visTidligere").addEventListener("click", () => {
    visTidligere = !visTidligere;
    render();
  });
  render();
  $("#app").classList.remove("hidden");
} catch (err) {
  showError($("#error"), err.message);
}
