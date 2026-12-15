import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
export async function createTestPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  page.drawText("SmartPrint / Test page", { x: 48, y: 760, font: bold, size: 28 });
  page.drawText("This page verifies the installed printer and print settings.", { x: 48, y: 720, font, size: 12 });
  page.drawRectangle({ x: 48, y: 650, width: 470, height: 24, color: rgb(0.15, 0.37, 0.32) });
  page.drawText("Generated locally. No customer document included.", { x: 48, y: 620, font, size: 12 });
  return doc.save();
}
