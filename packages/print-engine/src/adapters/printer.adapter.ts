import type { PrinterInfo, PrintSettings } from "@smartprint/shared";
export interface PrinterAdapter {
  list(): Promise<PrinterInfo[]>;
  isAvailable?(name: string): Promise<boolean>;
  submit(file: string, settings: PrintSettings): Promise<void>;
}
