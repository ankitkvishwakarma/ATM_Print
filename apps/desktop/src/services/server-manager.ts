export const WEB_ORIGIN = "http://127.0.0.1:3100";
export async function waitForServer() {
  for (let i = 0; i < 90; i++) {
    try {
      const response = await fetch(WEB_ORIGIN + "/api/health", { signal: AbortSignal.timeout(2000) });
      if (response.ok && (await response.json()).app === "SmartPrint") return;
    } catch { /* Next.js is starting. */ }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error("Next.js server unavailable. Run pnpm setup and pnpm dev:web first.");
}
