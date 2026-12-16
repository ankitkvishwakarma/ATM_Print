import { app, BrowserWindow, dialog, ipcMain, session } from "electron";
import { join } from "node:path";
import { registerPrinterHandlers } from "./ipc/printer.ipc";
import { WEB_ORIGIN, startWebServer, waitForServer } from "./services/server-manager";

let win: BrowserWindow | null = null;
const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();

async function openWindow() {
  if (win) { win.focus(); return; }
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
  let quitting = false;
  let readyToQuit = false;
  let server: ReturnType<typeof startWebServer> | undefined;
  let worker: ReturnType<typeof registerPrinterHandlers> | undefined;
  const startup = new AbortController();
  app.on("second-instance", () => { if (win?.isMinimized()) win.restore(); win?.focus(); });
  app.on("before-quit", event => {
    if (readyToQuit) return;
    event.preventDefault();
    if (quitting) return;
    quitting = true;
    startup.abort();
    void (async () => {
      try { await worker?.stop(); }
      catch (error) { console.error(error); }
      finally {
        server?.kill();
        readyToQuit = true;
        app.quit();
      }
    })();
  });
  app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    const managed = process.argv.includes("--manage-web");
    if (managed) {
      server = startWebServer();
      server.once("error", error => {
        if (quitting) return;
        console.error("Unable to launch the SmartPrint server:", error);
        dialog.showErrorBox("Unable to launch SmartPrint server", String(error));
        app.quit();
      });
      server.once("exit", () => {
        if (quitting) return;
        dialog.showErrorBox("SmartPrint server stopped", "Check that port 3100 is free and the station configuration is valid.");
        app.quit();
      });
    }
    await waitForServer(startup.signal, managed);
    worker=registerPrinterHandlers(ipcMain, () => win);
    await worker.start();
    await openWindow();
  }).catch(error => {
    if (quitting) return;
    console.error("Unable to start SmartPrint:", error);
    dialog.showErrorBox("Unable to start SmartPrint", String(error));
    app.quit();
  });
  app.on("window-all-closed", () => app.quit());
}
