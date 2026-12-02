// Leser en PDF-plan med Claude og returnerer strukturerte hendelser.
// I GitHub Pages-demoen kjører dette i nettleseren med den ansattes egen API-nøkkel.
// I en ekte løsning bør kallet gå via en liten server, slik at nøkkelen holdes hemmelig.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { KATEGORIER, KATEGORI_NØKLER } from "./kategorier.js";
import { ExtractionError } from "./errors.js";

const HendelseSchema = z.object({
  tittel: z.string().describe("Kort tittel slik foreldre vil forstå den, på bokmål"),
  beskrivelse: z.string().describe("Utfyllende tekst fra planen, eller tom streng"),
  datoType: z.enum(["dato", "periode", "uke", "ukjent"]),
  startdato: z.string().nullable().describe("YYYY-MM-DD for datoType dato/periode, ellers null"),
  sluttdato: z.string().nullable().describe("YYYY-MM-DD, siste dag (inkludert) for periode, ellers null"),
  uke: z.number().int().nullable().describe("ISO-ukenummer når datoType er uke"),
  ukeSlutt: z.number().int().nullable().describe("Siste uke når planen sier f.eks. 'uke 28-29', ellers null"),
  aar: z.number().int().nullable().describe("Årstall for uka når datoType er uke"),
  starttid: z.string().nullable().describe("HH:MM hvis klokkeslett er oppgitt, ellers null"),
  sluttid: z.string().nullable().describe("HH:MM hvis sluttid er oppgitt, ellers null"),
  kategori: z.enum(KATEGORI_NØKLER),
  gruppe: z.string().describe("Avdeling/gruppe hendelsen gjelder (f.eks. 'Furuskauen'), tom streng hvis hele barnehagen"),
  usikker: z.boolean().describe("true hvis datoen er uklar, foreløpig eller har flere alternativer"),
  merknad: z.string().describe("Kort forklaring til de ansatte hvis noe er uklart, ellers tom streng"),
  kildetekst: z.string().describe("Teksten fra PDF-en hendelsen er hentet fra, ordrett"),
});

const ResultatSchema = z.object({
  kalendernavnForslag: z.string(),
  hendelser: z.array(HendelseSchema),
});

const SYSTEM = `Du hjelper ansatte i en norsk barnehage med å gjøre om planer (årsplaner, merkedager, avdelingsplaner, månedsplaner) til kalenderhendelser som foreldre kan abonnere på.

Regler:
- Ta med alle hendelser og datoer i dokumentet. Ikke finn på hendelser eller datoer som ikke står der.
- Barnehageåret går fra august til juli. Bruk årstallene i dokumentet for å avgjøre hvilket år hver måned hører til (f.eks. barnehageåret 2026-2027: august–desember er 2026, januar–juli er 2027), med mindre dokumentet sier noe annet for en konkret hendelse.
- Datoer i dokumentet er norske (DD.MM eller DD.MM.ÅÅ).
- "Uke N" betyr ISO-uke N: bruk datoType "uke" og fyll inn uke og aar. "Uke 28-29" gir uke 28 og ukeSlutt 29. Ikke regn ut datoene selv for uker.
- Et datointervall ("24.12-04.01.27", "4+5/5") er datoType "periode".
- Hvis planen gir alternativer ("uke 9/10") eller dato er markert som usikker ("19.05??"), velg det første alternativet, sett usikker = true og forklar i merknad.
- Hvis datoen mangler ("Dato kommer", eller bare en måned), bruk datoType "ukjent", sett datoer til null og usikker = true.
- Klokkeslett skrives som HH:MM (17.15 blir 17:15).
- Tabeller kan ha flere kolonnegrupper side om side (f.eks. måned/aktivitet/dato to ganger). Les hver rad nøye og koble hver aktivitet med riktig dato i samme celle-rekkefølge.
- Kategorier: ${Object.entries(KATEGORIER).map(([k, v]) => `"${k}" = ${v}`).join("; ")}. Planleggingsdager og dager merket «stengt» er "stengt". Helligdager merket «fri» er "fridag".
- Skriv titler på bokmål, kort og tydelig for foreldre. Behold barnehagens egne navn på ting.`;

export { ExtractionError };

export async function extractEventsFromPdf(pdfBase64, { apiKey, hint } = {}) {
  if (!apiKey) throw new ExtractionError("Lim inn en API-nøkkel for å lese PDF-er, eller prøv eksempelplanen.");
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const today = new Date().toISOString().slice(0, 10);

  let response;
  try {
    response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "high", format: betaZodOutputFormat(ResultatSchema) },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "document",
              source: { type: "base64", media_type: "application/pdf", data: pdfBase64 },
            },
            {
              type: "text",
              text:
                `Dagens dato er ${today}.` +
                (hint ? ` Tilleggsinformasjon fra de ansatte: ${hint}` : "") +
                " Hent ut alle hendelsene fra planen.",
            },
          ],
        },
      ],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      throw new ExtractionError("API-nøkkelen ble ikke godtatt. Sjekk at den er riktig.");
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw new ExtractionError("Tjenesten er travel akkurat nå. Prøv igjen om et minutt.");
    }
    if (err instanceof Anthropic.BadRequestError) {
      throw new ExtractionError("Klarte ikke å lese PDF-en. Sjekk at filen ikke er skadet eller passordbeskyttet.");
    }
    if (err instanceof Anthropic.APIError || err instanceof Anthropic.APIConnectionError) {
      throw new ExtractionError("Fikk ikke kontakt med tjenesten som leser PDF-en. Prøv igjen litt senere.");
    }
    throw err;
  }

  if (response.stop_reason === "refusal") {
    throw new ExtractionError("Dokumentet kunne ikke behandles automatisk. Legg inn hendelsene manuelt.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new ExtractionError("Planen var for lang til å lese på én gang. Prøv å dele PDF-en opp i mindre deler.");
  }
  if (!response.parsed_output) {
    throw new ExtractionError("Klarte ikke å tolke svaret. Prøv igjen.");
  }
  return response.parsed_output;
}
