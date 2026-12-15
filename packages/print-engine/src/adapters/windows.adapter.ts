import { getPrinters, print } from "pdf-to-printer";
import type { PrinterInfo, PrintSettings } from "@smartprint/shared";
import type { PrinterAdapter } from "./printer.adapter";

export class WindowsPrinterAdapter implements PrinterAdapter {
  private ensureWindows() {
    if (process.platform !== "win32") throw new Error("Windows is required for physical printing.");
  }
  async list(): Promise<PrinterInfo[]> {
    this.ensureWindows();
    const printers = await getPrinters();
    return printers.map(p => ({
      name: p.name,
      deviceId: p.deviceId,
      paperSizes: p.paperSizes ?? []
    }));
  }
  async submit(file: string, settings: PrintSettings): Promise<void> {
    this.ensureWindows();
    await print(file, {
      printer: settings.printerName,
      copies: settings.copies,
      paperSize: settings.paperSize,
      monochrome: settings.monochrome,
      side: settings.side,
      orientation: settings.orientation,
      silent: true
    });
  }
}
