import { contextBridge, ipcRenderer } from "electron";
import type { DesktopBridge } from "@smartprint/shared";

const bridge: DesktopBridge = {
  platform: process.platform,
  listPrinters: () => ipcRenderer.invoke("printers:list"),
  testPrint: settings => ipcRenderer.invoke("printers:test", settings),
  station: () => ipcRenderer.invoke("station:get"),
  enableStation: settings => ipcRenderer.invoke("station:enable",settings),
  disableStation: () => ipcRenderer.invoke("station:disable"),
  updateJob: (id, action) => ipcRenderer.invoke("station:update-job", id, action)
};
contextBridge.exposeInMainWorld("smartPrint", bridge);
