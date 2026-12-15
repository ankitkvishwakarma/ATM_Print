import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { settingsSchema, type PrintResult } from "@smartprint/shared";
import type { PrinterAdapter } from "../adapters/printer.adapter";
import { createTestPdf } from "./test-document";

export class PrintService {
  private busy = false;
  constructor(private readonly adapter: PrinterAdapter) {}
  listPrinters() { return this.adapter.list(); }
  get isBusy() { return this.busy; }
  async testPrint(input: unknown): Promise<PrintResult> {
    return this.printPdf(await createTestPdf(), input);
  }
  async printPdf(document: Uint8Array, input: unknown): Promise<PrintResult> {
    const settings = settingsSchema.parse(input);
    if (this.busy) throw new Error("A print submission is already in progress.");
    this.busy = true;
    let folder: string | undefined;
    try {
      const printers = await this.adapter.list();
      if (!printers.some(p => p.name === settings.printerName)) {
        throw new Error("Select an installed Windows printer.");
      }
      folder = await mkdtemp(join(tmpdir(), "smartprint-"));
      const file = join(folder, "document.pdf");
      await writeFile(file, document);
      await this.adapter.submit(file, settings);
      return { status: "SUBMITTED", message: "Job submitted. Check the physical printer or Windows queue." };
    } finally {
      try { if (folder) await rm(folder, { recursive: true, force: true }); }
      finally { this.busy = false; }
    }
  }
}
