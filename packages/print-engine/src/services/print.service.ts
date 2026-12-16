import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { settingsSchema, type PrintResult } from "@smartprint/shared";
import type { PrinterAdapter } from "../adapters/printer.adapter";
import { createTestPdf } from "./test-document";

export class PrintService {
  private busy = false;
  constructor(private readonly adapter: PrinterAdapter, private readonly spoolDirectory?: string) {}
  listPrinters() { return this.adapter.list(); }
  async isPrinterAvailable(name: string) {
    return this.adapter.isAvailable?.(name) ?? (await this.listPrinters()).some(printer => printer.name === name);
  }
  async clearTemporaryDocuments() {
    if (this.spoolDirectory) await rm(this.spoolDirectory, { recursive: true, force: true });
  }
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
      const directory = this.spoolDirectory ?? tmpdir();
      if (this.spoolDirectory) await mkdir(directory, { recursive: true });
      folder = await mkdtemp(join(directory, "smartprint-"));
      const file = join(folder, "document.pdf");
      await writeFile(file, document);
      await this.adapter.submit(file, settings);
      return { status: "SUBMITTED", message: "Job submitted. Check the physical printer or Windows queue." };
    } finally {
      try { if (folder) await rm(folder, { recursive: true, force: true }); }
      catch (error) { console.error("Temporary print file cleanup failed:", error); }
      finally { this.busy = false; }
    }
  }
}
