// Datohjelpere. Alle datoer håndteres som 'YYYY-MM-DD'-strenger i lokal (norsk) tid.

export function parseISODate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? "");
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  // Avvis ugyldige datoer som 2027-02-30
  if (d.getUTCMonth() !== +m[2] - 1) return null;
  return d;
}

export function toISODate(d) {
  return d.toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  const d = parseISODate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISODate(d);
}

/** Mandag i ISO-uke `week` i år `year`. */
export function isoWeekMonday(year, week) {
  // 4. januar ligger alltid i uke 1
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const dayOfWeek = (jan4.getUTCDay() + 6) % 7; // 0 = mandag
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - dayOfWeek + (week - 1) * 7);
  return toISODate(monday);
}

const UKEDAGER = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
const MÅNEDER = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];

export function weekdayName(iso) {
  return UKEDAGER[parseISODate(iso).getUTCDay()];
}

export function isWeekend(iso) {
  const day = parseISODate(iso).getUTCDay();
  return day === 0 || day === 6;
}

/** «fredag 5. februar 2027» */
export function formatLong(iso) {
  const d = parseISODate(iso);
  return `${UKEDAGER[d.getUTCDay()]} ${d.getUTCDate()}. ${MÅNEDER[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
