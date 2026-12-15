import { app, BrowserWindow, ipcMain, session } from "electron";
import { join } from "node:path";
import { registerPrinterHandlers } from "./ipc/printer.ipc";
import { WEB_ORIGIN, waitForServer } from "./services/server-manager";

let win: BrowserWindow | null = null;
const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();

async function openWindow() {
  if (win) { win.focus(); return; }
  await waitForServer();
  win = new BrowserWindow({
    width: 1200, height: 820, minWidth: 850, minHeight: 620,
    title: "SmartPrint", backgroundColor: "#f3f6f4",
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    if (url !== WEB_ORIGIN + "/admin") event.preventDefault();
  });
  win.webContents.on("will-redirect", event => event.preventDefault());
  win.webContents.on("will-attach-webview", event => event.preventDefault());
  win.on("closed", () => { win = null; });
  await win.loadURL(WEB_ORIGIN + "/admin");
}

if (lock) {
  app.on("second-instance", () => { if (win?.isMinimized()) win.restore(); win?.focus(); });
  app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    await waitForServer();
    const worker=registerPrinterHandlers(ipcMain, () => win);
    await worker.start();
    app.on("before-quit", ()=>{void worker.stop().catch(console.error);});
    await openWindow();
  }).catch(error => {
    console.error("Unable to start SmartPrint:", error);
    app.quit();
  });
  app.on("window-all-closed", () => app.quit());
}
