# SmartPrint — Customer upload & auto-print (v0.2)

Single shop, one Windows PC and one installed USB or LAN printer. Customers upload PDFs from a phone on the shop Wi-Fi. The running Electron application submits jobs to the Windows printer.

## Install the Windows station

Install Node.js 24 LTS, pnpm 11.25.0 and the printer's Windows driver. In PowerShell from the project folder, run:

```powershell
powershell.exe -ExecutionPolicy Bypass -File .\install-smartprint.ps1
```

The installer builds the station and adds a SmartPrint Start menu shortcut. The shortcut starts Electron and its local web server together. Use it after closing any development instance on port 3100. The station database is stored in `%LOCALAPPDATA%\SmartPrint\data`. Close SmartPrint before installing an update.

### Encrypted customer uploads

For shop use, set a DNS name or fixed address that customer phones can reach and provide a certificate matching that name or address that the phones already trust. Create `%LOCALAPPDATA%\SmartPrint\station-config.cmd` with these three settings, then reopen SmartPrint.

```bat
set "SMARTPRINT_HTTPS_ORIGIN=https://print.example.com:3443"
set "SMARTPRINT_TLS_CERT=C:\path\to\certificate-chain.pem"
set "SMARTPRINT_TLS_KEY=C:\path\to\private-key.pem"
```

Choose a free HTTPS port other than 3100 and allow that port on the private shop network. Customer links and QR codes use this HTTPS origin. The desktop's HTTP connection stays on Windows loopback. The default HTTP setup is for trusted local tests.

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
4. Copy the customer link or scan its QR code. With multiple IP addresses, choose the one on the shop network.
5. Connect the phone to the same trusted Wi-Fi as the Windows PC. Open the link in its browser.
6. Select a PDF, JPG, JPEG or PNG and choose the number of copies and Color or Black & White. Press **Preview file** to check the selection, then **Confirm & print** to send the job. The preview stays in the customer browser until confirmation. Each photo fits on one sheet using the shop's paper size and orientation.
7. The job enters SQLite, the Electron worker claims it automatically (polls every second), writes a temporary PDF, submits it to the selected installed Windows printer, and updates the status.
8. Customer sees Queued → Printing → Submitted. Operator will see the same job in the station panel. Verify physical paper output.

If the link fails, use `ipconfig` to locate the PC's IPv4 address. If necessary, allow TCP port 3100 inbound in Windows Defender Firewall **only on the private/trusted shop network**. Do not forward ports on the router or turn off the firewall. Guest Wi-Fi client isolation may block access.

The local URL is http://PC-IP:3100/print; Electron opens http://127.0.0.1:3100/admin. The admin browser route does not expose a privileged print bridge; software controls only work inside Electron.

## USB and LAN configuration

Install the printer in Windows Settings > Bluetooth & devices > Printers & scanners; for LAN use the printer's IP address and manufacturer's driver. SmartPrint sees the installed Windows queues regardless of USB/LAN transport. It does not install drivers or automatically discover hardware that has not been added to Windows. See docs/printer-setup.md.

## Limits and safety

- PDF, JPG, JPEG or PNG up to 10 MB. A job can have up to 20 pages and 40 printed sides. One station token, max 10 active and 20 new jobs per hour.
- The operator must explicitly enable customer access once. Pause new uploads revokes the link; already queued jobs continue. Re-enable with changed defaults to create a new link.
- Customers can choose 1–5 copies and Color or Black & White, subject to the 40-side limit per job. The shop controls the printer, paper size, sides and orientation.
- The same browser tab restores the last job ID after refresh and reconnects to its status. If an upload is unconfirmed, select the same PDF to retry with that ID.
- When Windows reports the selected printer as unavailable, the station holds queued jobs. Cancel is available until the worker claims a job. For uncertain submissions, check the Windows queue and paper output before marking the job reviewed or asking for a fresh upload.
- On restart, interrupted PRINTING jobs become NEEDS_REVIEW; expired queued jobs are cleared. Previously enabled station config persists. Jobs are not marked physically completed: SUBMITTED means the print driver command returned. Failed/uncertain jobs require human review, not automatic reprint.
- PDF bytes are logically removed from SQLite after cancellation, submission, or when a job needs review. SQLite may retain remnants on disk. The desktop removes temporary PDFs after submission and clears its dedicated print-spool directory on startup after a crash.
- Keep the desktop process open to accept and print jobs. The station detects a stale worker heartbeat after 15 seconds.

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
| pnpm start:station | Open built Electron and let it launch the built web server |
| pnpm db:studio | View local database |

The source development database is `packages/database/prisma/smartprint.db`. For development, back up any earlier database before running setup.

## Layout

- apps/web: mobile portal, upload and status APIs, desktop dashboard.
- apps/desktop: secure IPC, background queue worker.
- packages/database: Prisma schema/migrations, station settings, transactional queue.
- packages/print-engine: Windows adapter and PDF submission.
- packages/shared: typed settings, IPC contracts and validation.
- tests/customer-flow.ts: isolated HTTP + mock worker integration test.
- docs/verification.md: build and test results.

No payment keys, customer files or live transactions in the archive.
