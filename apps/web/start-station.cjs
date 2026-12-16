const { createServer } = require("node:http");
const https = require("node:https");
const { readFileSync } = require("node:fs");
const next = require("next");

if (process.send) process.once("disconnect", () => process.exit(0));

async function start() {
  const origin = process.env.SMARTPRINT_HTTPS_ORIGIN;
  const cert = process.env.SMARTPRINT_TLS_CERT;
  const key = process.env.SMARTPRINT_TLS_KEY;
  let tls;
  if (origin || cert || key) {
    if (!origin || !cert || !key) throw new Error("Set the HTTPS origin, certificate and private key together.");
    const url = new URL(origin);
    if (url.protocol !== "https:" || url.origin !== origin) throw new Error("Use an HTTPS origin with no path or trailing slash.");
    tls = { port: Number(url.port || 443), cert: readFileSync(cert), key: readFileSync(key) };
  }
  const hostname = tls ? "127.0.0.1" : "0.0.0.0";
  const app = next({ dev: false, dir: __dirname, hostname, port: 3100 });
  await app.prepare();
  const handle = app.getRequestHandler();
  const listen = (server, port, host) => new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolve);
  });
  if (tls) {
    await listen(https.createServer(tls, (request, response) => {
      const path = request.url?.split("?")[0] ?? "";
      const asset = /^\/_next\/static\/(?:[\w.-]+\/)*[\w.-]+$/.test(path) && !path.split("/").some(segment => segment === "." || segment === "..");
      if (path === "/print" || path === "/api/print" || /^\/api\/print\/(settings|[0-9a-f-]{36})$/i.test(path) || asset) {
        void handle(request, response);
      } else {
        response.writeHead(404).end();
      }
    }), tls.port, "0.0.0.0");
  }
  await listen(createServer((request, response) => {
    if (request.url === "/api/health" && process.env.SMARTPRINT_STARTUP_TOKEN &&
        request.headers["x-smartprint-startup"] === process.env.SMARTPRINT_STARTUP_TOKEN) {
      response.writeHead(204).end();
      return;
    }
    void handle(request, response);
  }), 3100, hostname);
}

start().catch(error => {
  console.error("Unable to start the SmartPrint web server:", error);
  process.exit(1);
});
