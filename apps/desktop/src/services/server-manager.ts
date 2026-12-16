import { fork } from "node:child_process";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";

export const WEB_ORIGIN = "http://127.0.0.1:3100";
const startupToken = randomUUID();
export function startWebServer() {
  return fork(resolve(__dirname, "../../web/start-station.cjs"), [], {
    execPath: process.execPath,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", NODE_ENV: "production", SMARTPRINT_STARTUP_TOKEN: startupToken },
    windowsHide: true
  });
}

export async function waitForServer(signal: AbortSignal, managed: boolean) {
  for (let i = 0; i < 90; i++) {
    signal.throwIfAborted();
    try {
      const response = await fetch(WEB_ORIGIN + "/api/health", {
        signal: AbortSignal.any([signal, AbortSignal.timeout(2000)]),
        headers: managed ? { "X-SmartPrint-Startup": startupToken } : undefined
      });
      if (!managed || response.status === 204) {
        const health = managed ? await fetch(WEB_ORIGIN + "/api/health", { signal: AbortSignal.timeout(2000) }) : response;
        if (health.ok && (await health.json()).app === "SmartPrint") return;
      }
    } catch { /* Next.js is starting. */ }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error("Next.js server unavailable. Run pnpm setup and pnpm dev:web first.");
}
