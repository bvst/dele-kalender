// Tolker norske datouttrykk slik de står i barnehageplaner, f.eks.
// «04.01», «24.12-04.01.27», «Uke 38», «Stengt i uke 28-29 i 2026», «24. og 25.»,
// «4+5/5», «7.oktober (17.15-19.45)», «Onsdag 14.04», «19.05??», «Dato kommer».
//
// Resultatet har samme form som rå hendelser i normalize.js (datoType, startdato, uke, …).

import { parseISODate, weekdayName } from "../dates.js";

export const MÅNEDER = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];
const MÅNED_RE = "(jan(?:uar)?|feb(?:ruar)?|mars?|apr(?:il)?|mai|juni?|juli?|aug(?:ust)?|sep(?:t(?:ember)?)?|okt(?:ober)?|nov(?:ember)?|des(?:ember)?)\\.?";
const UKEDAGER = ["mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag", "søndag"];

/** «Mars», «mars 2027», «OKT» → 3 / 3 / 10. Returnerer null hvis teksten ikke er et månedsnavn. */
export function månedFraTekst(tekst) {
  const m = new RegExp(`^\\s*${MÅNED_RE}(?:\\s+(\\d{4}))?\\s*$`, "i").exec(tekst ?? "");
  if (!m) return null;
  return { måned: månedsnummer(m[1]), år: m[2] ? +m[2] : null };
}

function månedsnummer(navn) {
  const n = navn.toLowerCase().replace(".", "");
  return MÅNEDER.findIndex((full) => full.startsWith(n.slice(0, 3))) + 1;
}

const pad = (n) => String(n).padStart(2, "0");

function fulltÅr(yy) {
  if (!yy) return null;
  return yy.length === 2 ? 2000 + +yy : +yy;
}

function isoDato(år, måned, dag) {
  const iso = `${år}-${pad(måned)}-${pad(dag)}`;
  return parseISODate(iso) ? iso : null;
}

function tid(t, m) {
  const h = +t;
  const min = m ? +m : 0;
  if (h > 23 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

/**
 * @param {string} tekst  Datoteksten fra planen
 * @param {object} ctx
 * @param {number|null} ctx.måned        Måneden raden står under i planen (1–12), hvis kjent
 * @param {(måned:number)=>number} ctx.årFor  Hvilket år en måned hører til (barnehageåret)
 */
export function tolkDatotekst(tekst, { måned = null, årFor }) {
  const resultat = {
    datoType: "ukjent",
    startdato: null,
    sluttdato: null,
    uke: null,
    ukeSlutt: null,
    aar: null,
    starttid: null,
    sluttid: null,
    usikker: false,
    merknad: "",
    stengt: false,
  };
  const original = (tekst ?? "").replace(/\s+/g, " ").trim();
  let t = original;
  if (!t) return resultat;

  resultat.stengt = /stengt/i.test(t);
  if (/\?/.test(t)) {
    resultat.usikker = true;
    resultat.merknad = `Datoen er markert som usikker i planen («${original}»).`;
  }

  // 1) Klokkeslett. Må fjernes først, ellers kan «17.15-19.45» bli tolket som datoer.
  const tidsmønstre = [
    // (kl 17.15-19.45) / kl. 17:15–19:45 / 17.15-19.45 når minuttene ikke kan være en måned
    /(\(\s*)?(kl\.?\s*)?(?<![\d.])(\d{1,2})[.:](\d{2})\s*[-–]\s*(\d{1,2})[.:](\d{2})(?![.\d])\s*\)?/i,
    // (17-18) / kl 17-18
    /(\(\s*)(kl\.?\s*)?(\d{1,2})\s*[-–]\s*(\d{1,2})\s*\)|(kl\.?\s*)(\d{1,2})\s*[-–]\s*(\d{1,2})\b/i,
    // kl 17 / kl. 17.30
    /kl\.?\s*(\d{1,2})(?:[.:](\d{2}))?/i,
  ];
  let m = tidsmønstre[0].exec(t);
  if (m && (m[1] || m[2] || +m[4] > 12 || +m[6] > 12)) {
    const fra = tid(m[3], m[4]);
    const til = tid(m[5], m[6]);
    if (fra) {
      resultat.starttid = fra;
      resultat.sluttid = til;
      t = t.replace(m[0], " ");
    }
  } else if ((m = tidsmønstre[1].exec(t))) {
    const fra = tid(m[3] ?? m[6]);
    const til = tid(m[4] ?? m[7]);
    if (fra) {
      resultat.starttid = fra;
      resultat.sluttid = til;
      t = t.replace(m[0], " ");
    }
  } else if ((m = tidsmønstre[2].exec(t))) {
    const fra = tid(m[1], m[2]);
    if (fra) {
      resultat.starttid = fra;
      t = t.replace(m[0], " ");
    }
  }
  // Rester etter et klokkeslett som ble delt over to linjer, f.eks. «(kl 17.15-»
  t = t.replace(/\(\s*(kl\.?)?\s*\)?/gi, " ").replace(/\)/g, " ");

  // 2) Eksplisitt årstall: «i 2026»
  let fastÅr = null;
  m = /\b(?:i\s+)?(20\d{2})\b(?![.\d])/.exec(t);
  if (m) {
    fastÅr = +m[1];
    t = t.replace(m[0], " ");
  }
  const år = (mnd) => fastÅr ?? årFor(mnd);

  // Ukedag i teksten («Onsdag 14.04») brukes til kontroll
  const ukedag = UKEDAGER.find((d) => new RegExp(`\\b${d}\\b`, "i").test(t));

  const ferdig = () => {
    if (ukedag && resultat.startdato && resultat.startdato === (resultat.sluttdato ?? resultat.startdato)) {
      const faktisk = weekdayName(resultat.startdato);
      if (faktisk !== ukedag) {
        resultat.usikker = true;
        resultat.merknad = `Planen sier ${ukedag}, men datoen er en ${faktisk}.`;
      }
    }
    return resultat;
  };

  // 3) Uker: «Uke 38», «uke 28-29», «Uke 9/10»
  m = /\buke\s*(\d{1,2})(?:\s*([-–\/]|og)\s*(\d{1,2}))?/i.exec(t);
  if (m) {
    const uke = +m[1];
    resultat.datoType = "uke";
    resultat.uke = uke;
    if (m[3] && (m[2] === "-" || m[2] === "–")) resultat.ukeSlutt = +m[3];
    if (m[3] && (m[2] === "/" || m[2] === "og")) {
      resultat.usikker = true;
      resultat.merknad = `Planen sier «uke ${m[1]}${m[2]}${m[3]}» – uke ${m[1]} er valgt.`;
    }
    // Uten måned: uke 32 eller senere hører til høsten, ellers våren
    const mnd = måned ?? (uke >= 32 ? 8 : 1);
    resultat.aar = år(mnd);
    return ferdig();
  }

  // 4) Periode med to fulle datoer: «24.12-04.01.27», «24.03.27-29.03.27»
  m = /(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?\s*[-–]\s*(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?/.exec(t);
  if (m) {
    const start = isoDato(fulltÅr(m[3]) ?? år(+m[2]), +m[2], +m[1]);
    const slutt = isoDato(fulltÅr(m[6]) ?? år(+m[5]), +m[5], +m[4]);
    if (start && slutt) {
      Object.assign(resultat, { datoType: "periode", startdato: start, sluttdato: slutt });
      return ferdig();
    }
  }

  // 5) Flere dager i samme måned: «4+5/5», «4. og 5.5», «4-6.5»
  m = /(\d{1,2})\.?\s*(?:\+|og|&|[-–])\s*(\d{1,2})\s*[\/.]\s*(\d{1,2})(?:\.(\d{2,4}))?(?!\d)/i.exec(t);
  if (m) {
    const mnd = +m[3];
    const start = isoDato(fulltÅr(m[4]) ?? år(mnd), mnd, +m[1]);
    const slutt = isoDato(fulltÅr(m[4]) ?? år(mnd), mnd, +m[2]);
    if (start && slutt) {
      Object.assign(resultat, { datoType: "periode", startdato: start, sluttdato: slutt });
      return ferdig();
    }
  }

  // 6) Én dato: «04.01», «5.12», «19.05??», «14.04.27»
  m = /(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?(?!\d)/.exec(t);
  if (m) {
    const dato = isoDato(fulltÅr(m[3]) ?? år(+m[2]), +m[2], +m[1]);
    if (dato) {
      Object.assign(resultat, { datoType: "dato", startdato: dato });
      return ferdig();
    }
  }

  // 7) Dag med månedsnavn: «7.oktober», «7. okt», «7-9. mars»
  m = new RegExp(`(\\d{1,2})\\.?(?:\\s*[-–]\\s*(\\d{1,2})\\.?)?\\s*${MÅNED_RE}`, "i").exec(t);
  if (m) {
    const mnd = månedsnummer(m[3]);
    const start = isoDato(år(mnd), mnd, +m[1]);
    const slutt = m[2] ? isoDato(år(mnd), mnd, +m[2]) : null;
    if (start) {
      Object.assign(resultat, { datoType: slutt ? "periode" : "dato", startdato: start, sluttdato: slutt });
      return ferdig();
    }
  }

  // 8) Bare dager, måned fra raden i planen: «24. og 25.», «12.», «3-5»
  if (måned) {
    m = /(?:^|\D)(\d{1,2})\.?\s*(?:(?:\+|og|&|[-–])\s*(\d{1,2})\.?)?\s*$/i.exec(t.trim());
    if (m) {
      const start = isoDato(år(måned), måned, +m[1]);
      const slutt = m[2] ? isoDato(år(måned), måned, +m[2]) : null;
      if (start) {
        Object.assign(resultat, { datoType: slutt ? "periode" : "dato", startdato: start, sluttdato: slutt });
        return ferdig();
      }
    }
  }

  // Fant ingen dato
  resultat.usikker = true;
  resultat.merknad = /kommer|bestemmes|tba|senere/i.test(original)
    ? `Planen sier «${original}».`
    : `Forstod ikke datoen «${original}».`;
  return resultat;
}
