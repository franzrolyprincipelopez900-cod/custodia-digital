import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export async function practicePdf(title: string, lines: string[]) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setAuthor("Custodia Digital");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(0.08, 0.24, 0.28);
  const encodable = new Set(regular.getCharacterSet());
  const printable = (text: string) =>
    Array.from(text.normalize("NFC").replaceAll("→", "->").replaceAll("−", "-"))
      .map((char) => (encodable.has(char.codePointAt(0)!) ? char : "?"))
      .join("");
  const newPage = () => {
    const page = doc.addPage([595, 842]);
    page.drawRectangle({
      x: 44,
      y: 679,
      width: 507,
      height: 111,
      color: rgb(0.92, 0.96, 0.95),
    });
    page.drawText("CUSTODIA DIGITAL   /   EVIDENCIA", {
      x: 62,
      y: 753,
      font: bold,
      size: 11,
      color: navy,
    });
    page.drawText(printable(title), {
      x: 62,
      y: 710,
      font: bold,
      size: 19,
      color: navy,
      maxWidth: 465,
      lineHeight: 21,
    });
    return page;
  };
  let page = newPage();
  let y = 649;
  const write = (line: string) => {
    if (y < 85) {
      page = newPage();
      y = 649;
    }
    page.drawText(line, { x: 62, y, font: regular, size: 10.5, color: navy });
    y -= 15;
  };
  for (const paragraph of lines.flatMap((line) => line.split(/\r?\n/))) {
    let row = "";
    for (const word of printable(paragraph).split(/\s+/)) {
      const next = row ? row + " " + word : word;
      if (regular.widthOfTextAtSize(next, 10.5) <= 465) {
        row = next;
        continue;
      }
      if (row) write(row);
      row = "";
      for (const char of word) {
        if (regular.widthOfTextAtSize(row + char, 10.5) > 465) {
          write(row);
          row = "";
        }
        row += char;
      }
    }
    if (row) write(row);
    y -= 7;
  }
  const pages = doc.getPages();
  pages.forEach((item, i) =>
    item.drawText(
      "Material académico para revisión de auditoría   ·   " +
        (i + 1) +
        " / " +
        pages.length,
      { x: 62, y: 54, font: regular, size: 9, color: navy },
    ),
  );
  return doc.save();
}

export function downloadPracticeFile(
  bytes: BlobPart,
  name: string,
  type: string,
) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
