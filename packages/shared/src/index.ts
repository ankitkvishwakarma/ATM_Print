import { z } from "zod";

export const MAX_PRINT_COPIES = 5;

export const settingsSchema = z.object({
  printerName: z.string().min(1).max(300),
  copies: z.number().int().min(1).max(MAX_PRINT_COPIES),
  paperSize: z.enum(["A4", "Letter"]),
  monochrome: z.boolean(),
  side: z.enum(["simplex", "duplexlong", "duplexshort"]),
  orientation: z.enum(["portrait", "landscape"])
}).strict();
export type PrintSettings = z.infer<typeof settingsSchema>;
export type PrinterInfo = {
  name: string;
  deviceId?: string;
  paperSizes: string[];
};
export type PrintResult = { status: "SUBMITTED"; message: string };
export type DesktopBridge = {
  platform: string;
  listPrinters(): Promise<PrinterInfo[]>;
  testPrint(settings: PrintSettings): Promise<PrintResult>;
  station(): Promise<StationSnapshot>;
  enableStation(settings: PrintSettings): Promise<StationSnapshot>;
  disableStation(): Promise<StationSnapshot>;
  updateJob(id: string, action: "cancel" | "resolve"): Promise<StationSnapshot>;
};
export type JobSummary = { id: string; status: string; pageCount: number; createdAt: string; message: string | null };
export type StationSnapshot = {
  enabled: boolean;
  settings: PrintSettings | null;
  code: string | null;
  urls: string[];
  customerQrCodes: Record<string, string>;
  jobs: JobSummary[];
  queueMessage: string | null;
};
