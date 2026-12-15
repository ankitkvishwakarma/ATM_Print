# SmartPrint — Customer upload & auto-print (v0.2)

Single shop, one Windows PC and one installed USB or LAN printer. No payment integration. Customers upload PDFs from a phone on the same trusted network; the running Electron application automatically submits jobs to the Windows printer. This is a local MVP source project, not an installed EXE.

## Windows setup

1. Install Node.js 24 LTS and pnpm 11.25.0. Install your printer's Windows driver and print a Windows test page.
2. Extract this ZIP, open the SmartPrint folder in VS Code, and run in PowerShell:

```powershell
npm install -g pnpm@11.25.0
pnpm install
pnpm setup
pnpm dev
```

The first install downloads Electron, Prisma tooling and other dependencies. If PowerShell blocks pnpm.ps1, use pnpm.cmd. Keep both Next.js and Electron running. Do not use ELECTRON_SKIP_BINARY_DOWNLOAD on Windows.

## First customer print

1. In Electron, refresh printers and select the physical USB or LAN printer.
2. Select defaults (one copy, black & white, A4, single-sided recommended). Submit a test print to confirm.
3. Click **Enable automatic customer printing**. The operator's defaults are saved for new jobs.
4. Copy a customer link from the station panel. Pick the IP matching your shop network. The link contains a random access code; share only with trusted test customers.
5. Connect the phone to the same trusted Wi-Fi as the Windows PC. Open the link in its browser.
6. Select a PDF and press **Upload & print**. No approval or payment required.
7. The job enters SQLite, the Electron worker claims it automatically (polls every second), writes a temporary PDF, submits it to the selected installed Windows printer, and updates the status.
8. Customer sees Queued → Printing → Submitted. Operator will see the same job in the station panel. Verify physical paper output.

If the link fails, use `ipconfig` to locate the PC's IPv4 address. If necessary, allow TCP port 3100 inbound in Windows Defender Firewall **only on the private/trusted shop network**. Do not forward ports on the router or turn off the firewall. Guest Wi-Fi client isolation may block access.

The local URL is http://PC-IP:3100/print; Electron opens http://127.0.0.1:3100/admin. The admin browser route does not expose a privileged print bridge; software controls only work inside Electron.

## USB and LAN configuration

Install the printer in Windows Settings > Bluetooth & devices > Printers & scanners; for LAN use the printer's IP address and manufacturer's driver. SmartPrint sees the installed Windows queues regardless of USB/LAN transport. It does not install drivers or automatically discover hardware that has not been added to Windows. See docs/printer-setup.md.

## Limits and safety

- PDF only; max 10 MB, 20 pages, and 40 printed sides per job. One station token, max 10 active and 20 new jobs per hour.
- The operator must explicitly enable customer access once. Pause new uploads revokes the link; already queued jobs continue. Re-enable with changed defaults to create a new link.
- No customer-supplied printer name/path/command. The shop config controls copies, color, paper and sides. Only trusted PDFs and a private test network; local HTTP is not encrypted.
- A persistent queue and random request IDs protect normal in-page network retries. Refreshing the page or selecting the PDF again creates a new request and may print again. Do not retry a job with uncertain status before checking physical queue.
- On restart, interrupted PRINTING jobs become NEEDS_REVIEW; expired queued jobs are cleared. Previously enabled station config persists. Jobs are not marked physically completed: SUBMITTED means the print driver command returned. Failed/uncertain jobs require human review, not automatic reprint.
- PDF bytes are logically removed from SQLite on submission/review; SQLite may retain remnants on disk. Temporary files are deleted after submission unless the process crashes. Do not use confidential documents without a production privacy and retention design.
- The desktop process must remain open. Closing it stops the worker. Admission detects a stale heartbeat after 15 seconds. No live payment, customer account, HTTPS, signed installer, auto-start or public tunnel included.

## Commands

| Command | Purpose |
| --- | --- |
| pnpm setup | Generate Prisma and migrate SQLite |
| pnpm dev | Run Next.js and Electron |
| pnpm test | Print engine mock tests |
| pnpm typecheck | TypeScript checks |
| pnpm build | Build Next.js + Electron bundles |
| pnpm start:web | Start built Next app |
| pnpm start:desktop | Open built Electron in another terminal |
| pnpm db:studio | View local database |

SQLite is stored in packages/database/prisma/smartprint.db. Reuse an earlier dev database by copying it before setup; the second migration adds queue document fields. For installed EXE deployment a writable app-data location and server supervision still need implementation.

## Layout

- apps/web: mobile portal, upload and status APIs, desktop dashboard.
- apps/desktop: secure IPC, background queue worker.
- packages/database: Prisma schema/migrations, station settings, transactional queue.
- packages/print-engine: Windows adapter and PDF submission.
- packages/shared: typed settings, IPC contracts and validation.
- tests/customer-flow.ts: isolated HTTP + mock worker integration test.
- docs/verification.md: build and test results.

No payment keys, customer files or live transactions in the archive.
