import type { PrinterInfo, PrintSettings } from "@smartprint/shared";
export interface PrinterAdapter {
  list(): Promise<PrinterInfo[]>;
  submit(file: string, settings: PrintSettings): Promise<void>;
}
