import { app, type BrowserWindow, type IpcMain, type IpcMainInvokeEvent } from "electron";
import { join } from "node:path";
import { PrintService, WindowsPrinterAdapter } from "@smartprint/print-engine";
import { QueueWorker } from "../services/queue-worker";
import { WEB_ORIGIN } from "../services/server-manager";

export function registerPrinterHandlers(ipc: IpcMain, getWindow: () => BrowserWindow | null) {
  const service = new PrintService(new WindowsPrinterAdapter(), join(app.getPath("userData"), "print-spool"));
  const worker = new QueueWorker(service);
  function authorize(event: IpcMainInvokeEvent) {
    const window = getWindow();
    if (!window || event.sender !== window.webContents ||
        event.senderFrame !== window.webContents.mainFrame ||
        event.senderFrame?.url !== WEB_ORIGIN + "/admin") {
      throw new Error("Unauthorized printer request.");
    }
  }
  ipc.handle("printers:list", event => { authorize(event); return service.listPrinters(); });
  ipc.handle("printers:test", (event, input: unknown) => { authorize(event); return service.testPrint(input); });
  ipc.handle("station:get", event=>{authorize(event);return worker.snapshot();});
  ipc.handle("station:enable", (event,input:unknown)=>{authorize(event);return worker.enable(input);});
  ipc.handle("station:disable", event=>{authorize(event);return worker.disable();});
  ipc.handle("station:update-job", (event, id: unknown, action: unknown) => {
    authorize(event);
    if (typeof id !== "string" || (action !== "cancel" && action !== "resolve")) throw new Error("Invalid queue action.");
    return worker.updateJob(id, action);
  });
  return worker;
}
