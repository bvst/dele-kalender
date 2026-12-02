// Gjør om tekstbiter fra en PDF (med posisjon) til rå hendelser.
// Virker uten AI: koden finner tabellen i planen (Måned / Aktivitet / Dato),
// kobler hver aktivitet med datoen på samme linje, og tolker datoene med faste regler.
//
// Støtter:
//  - tabeller med én eller flere kolonnegrupper side om side (f.eks. høst til venstre, vår til høyre)
//  - tabeller uten månedskolonne
//  - enkle lister uten tabell («12.12 Lucia», «Lucia – 12.12», med månedsoverskrifter)

import { tolkDatotekst, månedFraTekst } from "./datotekst.js";

/**
 * @typedef {{ str: string, x: number, y: number, side: number, høyde: number }} Tekstbit
 *   x/y i PDF-koordinater (y øker oppover), side fra 1.
 */

const KOLONNETYPER = [
  { type: "måned", re: /^(måned|mnd\.?|når)$/i },
  { type: "dato", re: /^(dato|datoer|dag|tid|tidspunkt|uke)$/i },
  { type: "aktivitet", re: /^(aktivitet(er)?|hva|hendelse(r)?|arrangement(er)?|tema|innhold|merkedag(er)?|beskrivelse)$/i },
];

function kolonnetype(str) {
  return KOLONNETYPER.find((k) => k.re.test(str.trim()))?.type ?? null;
}

/** Grupperer tekstbiter i linjer (samme side og omtrent samme y), ovenfra og ned. */
function tilLinjer(biter) {
  const sortert = [...biter]
    .filter((b) => b.str.trim())
    .sort((a, b) => a.side - b.side || b.y - a.y || a.x - b.x);
  const linjer = [];
  for (const bit of sortert) {
    const siste = linjer[linjer.length - 1];
    const toleranse = Math.max(2, (bit.høyde || 10) * 0.4);
    if (siste && siste.side === bit.side && Math.abs(siste.y - bit.y) <= toleranse) {
      siste.biter.push(bit);
    } else {
      linjer.push({ side: bit.side, y: bit.y, biter: [bit] });
    }
  }
  for (const l of linjer) l.biter.sort((a, b) => a.x - b.x);
  return linjer;
}

const linjetekst = (biter) => biter.map((b) => b.str.trim()).join(" ").replace(/\s+/g, " ").trim();

/** Finner barnehageåret, f.eks. «2026-2027» eller «2026/27» → 2026. */
export function finnBarnehageår(tekst, idag = new Date()) {
  const m = /\b(20\d{2})\s*[-–\/]\s*(?:20)?(\d{2})\b/.exec(tekst);
  if (m && (+m[2] === (+m[1] + 1) % 100)) return +m[1];
  // Ellers: barnehageåret som pågår (eller starter) nå
  return idag.getMonth() + 1 >= 6 ? idag.getFullYear() : idag.getFullYear() - 1;
}

function lagÅrFor(startår) {
  return (måned) => (måned >= 8 ? startår : startår + 1);
}

/** Leser kolonneoppsettet fra en overskriftslinje. Returnerer null hvis linjen ikke er en tabelloverskrift. */
function lesOverskrift(linje) {
  const celler = linje.biter.map((b) => ({ x: b.x, type: kolonnetype(b.str) }));
  if (celler.some((c) => !c.type)) return null;
  const typer = new Set(celler.map((c) => c.type));
  if (!typer.has("dato") || !typer.has("aktivitet")) return null;

  // Del i grupper: en ny gruppe starter når en kolonnetype gjentas
  const grupper = [];
  let gjeldende = null;
  for (const c of celler) {
    if (!gjeldende || gjeldende.kolonner.some((k) => k.type === c.type)) {
      gjeldende = { kolonner: [] };
      grupper.push(gjeldende);
    }
    gjeldende.kolonner.push(c);
  }
  // Alle kolonner sortert etter x, med hvilken gruppe de hører til
  const kolonner = grupper.flatMap((g, gi) => g.kolonner.map((k) => ({ ...k, gruppe: gi })));
  return { kolonner, antallGrupper: grupper.length };
}

function kolonneFor(oppsett, x) {
  let valgt = null;
  for (const k of oppsett.kolonner) if (x >= k.x - 3) valgt = k;
  return valgt;
}

function fraTabell(linjer, startIndeks, oppsett, årFor) {
  // Celletekst per linje og gruppe
  const grupper = Array.from({ length: oppsett.antallGrupper }, () => []);
  for (const linje of linjer.slice(startIndeks)) {
    // Ny overskrift (f.eks. på neste side) – hopp over
    if (lesOverskrift(linje)) continue;
    const celler = Array.from({ length: oppsett.antallGrupper }, () => ({ måned: [], aktivitet: [], dato: [] }));
    for (const bit of linje.biter) {
      const k = kolonneFor(oppsett, bit.x);
      if (k) celler[k.gruppe][k.type].push(bit);
    }
    celler.forEach((c, gi) => {
      if (c.måned.length || c.aktivitet.length || c.dato.length) {
        grupper[gi].push({
          måned: linjetekst(c.måned),
          aktivitet: linjetekst(c.aktivitet),
          dato: linjetekst(c.dato),
        });
      }
    });
  }

  const hendelser = [];
  for (const rader of grupper) {
    let måned = null;
    const poster = [];
    for (const rad of rader) {
      if (rad.måned) {
        const mnd = månedFraTekst(rad.måned);
        if (mnd) måned = mnd.måned;
      }
      const forrige = poster[poster.length - 1];
      if (rad.aktivitet) {
        // Aktivitet som fortsetter fra linjen over (starter med liten bokstav og har ingen egen dato)
        if (forrige && !rad.dato && forrige.måned === måned && /^[a-zæøå(]/.test(rad.aktivitet)) {
          forrige.aktivitet += " " + rad.aktivitet;
        } else {
          poster.push({ aktivitet: rad.aktivitet, dato: rad.dato, måned });
        }
      } else if (rad.dato) {
        // Dato uten aktivitet på samme linje: fortsettelse av datoen over («Stengt i uke» / «28-29 i 2026»)
        if (forrige && forrige.måned === måned) {
          forrige.dato = forrige.dato ? `${forrige.dato} ${rad.dato}` : rad.dato;
        } else {
          poster.push({ aktivitet: "", dato: rad.dato, måned });
        }
      }
    }
    for (const p of poster) {
      if (!p.aktivitet) continue;
      hendelser.push(lagHendelse(p.aktivitet, p.dato, p.måned, årFor, [kildeMåned(p.måned), p.aktivitet, p.dato]));
    }
  }
  return hendelser;
}

const kildeMåned = (m) => (m ? ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"][m - 1].replace(/^./, (c) => c.toUpperCase()) : "");

// Datouttrykk i starten eller slutten av en linje, for planer som er lister og ikke tabeller
const DATO_I_LINJE =
  /(?:(?:man|tirs|ons|tors|fre|lør|søn)dag\s+)?(?:\d{1,2}\.\d{1,2}(?:\.\d{2,4})?(?:\s*[-–]\s*\d{1,2}\.\d{1,2}(?:\.\d{2,4})?)?|\d{1,2}\.?\s*(?:[-–]\s*\d{1,2}\.?\s*)?(?:jan|feb|mar|apr|mai|jun|jul|aug|sep|okt|nov|des)[a-zæøå]*\.?|uke\s*\d{1,2}(?:\s*[-–\/]\s*\d{1,2})?)(?:\s*(?:\(?\s*kl\.?\s*)?\d{1,2}(?:[.:]\d{2})?\s*[-–]\s*\d{1,2}(?:[.:]\d{2})?\)?)?/i;

function fraListe(linjer, årFor) {
  const hendelser = [];
  let måned = null;
  for (const linje of linjer) {
    const tekst = linjetekst(linje.biter);
    const mnd = månedFraTekst(tekst);
    if (mnd) {
      måned = mnd.måned;
      continue;
    }
    const m = DATO_I_LINJE.exec(tekst);
    if (!m) continue;
    const før = tekst.slice(0, m.index);
    const etter = tekst.slice(m.index + m[0].length);
    // Datoen må stå først eller sist på linjen
    if (før.trim() && etter.trim()) continue;
    const tittel = (før + etter).replace(/^[\s:–\-·•,]+|[\s:–\-·•,]+$/g, "").trim();
    if (!tittel) continue;
    hendelser.push(lagHendelse(tittel, m[0], måned, årFor, [tekst]));
  }
  return hendelser;
}

function kategori(tittel, dato, stengt) {
  const t = `${tittel} ${dato}`.toLowerCase();
  if (stengt || /planleggingsdag|stengt/.test(t)) return "stengt";
  if (/skole/.test(t) && /ferie|fri/.test(t)) return "skoleferie";
  if (/\(fri\)|helligdag|himmelfart|pinse|påskedag|langfredag|skjærtorsdag|1\. ?mai|ferie/.test(t)) return "fridag";
  if (/foreldre|foresatte|dugnad|familie/.test(t)) return "foreldre";
  if (/møte|\bsu\b|\bsu-|samarbeidsutvalg/.test(t)) return "mote";
  return "aktivitet";
}

function lagHendelse(tittel, datotekst, måned, årFor, kilde) {
  const d = tolkDatotekst(datotekst, { måned, årFor });
  const { stengt, ...dato } = d;
  return {
    tittel: tittel.replace(/\s+/g, " ").trim(),
    beskrivelse: "",
    ...dato,
    kategori: kategori(tittel, datotekst, stengt),
    gruppe: "",
    kildetekst: kilde.filter(Boolean).join(" – "),
  };
}

/**
 * @param {Tekstbit[]} biter
 * @param {{ barnehageår?: number, idag?: Date }} [valg]
 * @returns {{ kalendernavnForslag: string, barnehageår: number, hendelser: object[] }}
 */
export function tolkPlan(biter, valg = {}) {
  const linjer = tilLinjer(biter);
  const helTekst = linjer.map((l) => linjetekst(l.biter)).join("\n");
  const barnehageår = valg.barnehageår ?? finnBarnehageår(helTekst, valg.idag);
  const årFor = lagÅrFor(barnehageår);

  const overskriftIndeks = linjer.findIndex((l) => lesOverskrift(l));

  // Forslag til kalendernavn: den største teksten over tabellen (eller øverst på første side)
  const toppLinjer = linjer.slice(0, overskriftIndeks > 0 ? overskriftIndeks : 3).filter((l) => l.side === 1);
  const tittelLinje = toppLinjer.sort((a, b) => Math.max(...b.biter.map((x) => x.høyde)) - Math.max(...a.biter.map((x) => x.høyde)))[0];
  const kalendernavnForslag = tittelLinje ? linjetekst(tittelLinje.biter) : "";

  const hendelser =
    overskriftIndeks >= 0
      ? fraTabell(linjer, overskriftIndeks + 1, lesOverskrift(linjer[overskriftIndeks]), årFor)
      : fraListe(linjer, årFor);

  return { kalendernavnForslag, barnehageår, hendelser };
}
