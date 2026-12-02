// Henter tekstbiter med posisjon fra en PDF med pdf.js (Mozilla).
// pdf.js-modulen sendes inn, slik at samme kode kan brukes i nettleseren og i Node (tester/bygging).

export async function hentTekstbiter(pdfjs, data) {
  const oppgave = pdfjs.getDocument({ data, isEvalSupported: false, verbosity: 0 });
  const doc = await oppgave.promise;
  const biter = [];
  for (let side = 1; side <= doc.numPages; side++) {
    const page = await doc.getPage(side);
    const innhold = await page.getTextContent();
    for (const it of innhold.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      biter.push({
        str: it.str,
        x: it.transform[4],
        y: it.transform[5],
        side,
        høyde: Math.abs(it.transform[3]) || it.height,
      });
    }
  }
  await oppgave.destroy();
  return biter;
}
