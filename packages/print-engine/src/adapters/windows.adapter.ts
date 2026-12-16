import { getPrinters, print } from "pdf-to-printer";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { PrinterInfo, PrintSettings } from "@smartprint/shared";
import type { PrinterAdapter } from "./printer.adapter";

const run = promisify(execFile);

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
  async isAvailable(name: string): Promise<boolean> {
    this.ensureWindows();
    const { stdout } = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
      "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); $ErrorActionPreference = 'Stop'; Get-CimInstance Win32_Printer | Select-Object Name,WorkOffline,PrinterStatus,DetectedErrorState | ConvertTo-Json -Compress"
    ], { timeout: 15000, windowsHide: true });
    const parsed = JSON.parse(stdout.trim() || "[]");
    const printers: { Name: string; WorkOffline: boolean; PrinterStatus: number; DetectedErrorState: number }[] = Array.isArray(parsed) ? parsed : [parsed];
    return printers.some(printer => printer.Name === name && !printer.WorkOffline &&
      ![6, 7].includes(printer.PrinterStatus) && ![4, 6, 7, 8, 9, 10, 11].includes(printer.DetectedErrorState));
  }
}
