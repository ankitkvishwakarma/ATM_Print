export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const photoMargin = 18;
const maxPhotoEdge = 3000;

export type PreparedPrintFile = { pdf: Blob; photo?: Blob };

export async function preparePrintFile(
  file: File,
  layout: { paperSize: string; orientation: string } | null
): Promise<PreparedPrintFile> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("Choose a file up to 10 MB.");
  const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (new TextDecoder().decode(signature.slice(0, 5)) === "%PDF-") {
    return { pdf: file.slice(0, file.size, "application/pdf") };
  }

  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => signature[index] === byte);
  const jpeg = signature[0] === 255 && signature[1] === 216 && signature[2] === 255;
  if (!png && !jpeg) throw new Error("Choose a PDF, JPG or PNG file.");
  if (!layout) throw new Error("Enter a valid shop access code and wait for the print settings before uploading a photo.");

  const url = URL.createObjectURL(file.slice(0, file.size, png ? "image/png" : "image/jpeg"));
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error("This photo could not be opened. Choose another JPG or PNG file.");
    }

    const { PDFDocument, PageSizes } = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    const [shortEdge, longEdge] = layout.paperSize === "Letter" ? PageSizes.Letter : PageSizes.A4;
    const [pageWidth, pageHeight] = layout.orientation === "landscape" ? [longEdge, shortEdge] : [shortEdge, longEdge];
    const page = pdf.addPage([pageWidth, pageHeight]);
    const scale = Math.min(1, maxPhotoEdge / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not prepare the photo for printing.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const photo = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.94));
    if (!photo) throw new Error("This browser could not prepare the photo for printing.");

    const embedded = await pdf.embedJpg(await photo.arrayBuffer());
    const { width, height } = embedded.scaleToFit(pageWidth - 2 * photoMargin, pageHeight - 2 * photoMargin);
    page.drawImage(embedded, { x: (pageWidth - width) / 2, y: (pageHeight - height) / 2, width, height });
    const documentBytes = await pdf.save();
    if (documentBytes.length > MAX_UPLOAD_BYTES) throw new Error("Choose a smaller photo.");
    return { pdf: new Blob([new Uint8Array(documentBytes)], { type: "application/pdf" }), photo };
  } finally {
    URL.revokeObjectURL(url);
  }
}
