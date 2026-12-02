// Lager en iCalendar-fil (RFC 5545) som kalenderapper kan abonnere på.
import { addDays } from "./dates.js";
import { KATEGORIER } from "./kategorier.js";

const VTIMEZONE_OSLO = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Oslo",
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];

function escapeText(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// Linjer skal brytes etter 75 oktetter; fortsettelseslinjer starter med mellomrom.
const encoder = new TextEncoder();
const byteLength = (s) => encoder.encode(s).length;

function fold(line) {
  if (byteLength(line) <= 75) return line;
  const parts = [];
  let current = "";
  let currentLen = 0;
  for (const ch of line) {
    const len = byteLength(ch);
    const limit = parts.length === 0 ? 75 : 74;
    if (currentLen + len > limit) {
      parts.push(current);
      current = "";
      currentLen = 0;
    }
    current += ch;
    currentLen += len;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const compactDate = (iso) => iso.replace(/-/g, "");
const compactTime = (hhmm) => hhmm.replace(":", "") + "00";

function utcStamp(date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function buildIcs(kalender, { host }) {
  const stamp = utcStamp(new Date(kalender.publisertTid ?? kalender.oppdatert));
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Dele-kalender//Barnehageplan//NB",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(kalender.navn)}`,
    "X-WR-TIMEZONE:Europe/Oslo",
    // Be kalenderappene se etter oppdateringer jevnlig
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  if (kalender.beskrivelse) lines.push(`X-WR-CALDESC:${escapeText(kalender.beskrivelse)}`);
  lines.push(...VTIMEZONE_OSLO);

  for (const e of kalender.hendelser) {
    if (!e.medIKalender || !e.start) continue;
    const tittel = e.usikker ? `${e.tittel} (dato ikke bekreftet)` : e.tittel;
    const beskrivelse = [
      e.beskrivelse,
      e.gruppe ? `Gjelder: ${e.gruppe}` : "",
      e.usikker ? "Datoen er foreløpig og kan bli endret." : "",
    ]
      .filter(Boolean)
      .join("\n");

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${e.id}@${host}`);
    lines.push(`DTSTAMP:${stamp}`);
    if (e.starttid) {
      lines.push(`DTSTART;TZID=Europe/Oslo:${compactDate(e.start)}T${compactTime(e.starttid)}`);
      const sluttTid = e.sluttid ?? e.starttid;
      const sluttDato = e.sluttid && e.sluttid < e.starttid ? addDays(e.start, 1) : e.slutt ?? e.start;
      lines.push(`DTEND;TZID=Europe/Oslo:${compactDate(sluttDato)}T${compactTime(sluttTid)}`);
    } else {
      // Heldagshendelser: DTEND er dagen etter siste dag
      lines.push(`DTSTART;VALUE=DATE:${compactDate(e.start)}`);
      lines.push(`DTEND;VALUE=DATE:${compactDate(addDays(e.slutt ?? e.start, 1))}`);
      lines.push("TRANSP:TRANSPARENT");
    }
    lines.push(`SUMMARY:${escapeText(tittel)}`);
    if (beskrivelse) lines.push(`DESCRIPTION:${escapeText(beskrivelse)}`);
    lines.push(`CATEGORIES:${escapeText(KATEGORIER[e.kategori] ?? "Annet")}`);
    if (e.usikker) lines.push("STATUS:TENTATIVE");
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
