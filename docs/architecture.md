# SmartPrint local MVP

```text
Customer phone on trusted LAN
  /print -> POST /api/print (PDF + station code + request ID)
  -> validated PDF -> Prisma SQLite queue (QUEUED)
   -> Electron worker claims job atomically (PRINTING)
      -> local temporary PDF -> Windows adapter -> USB/LAN printer
      -> SUBMITTED or NEEDS_REVIEW; remove PDF bytes
  /api/print/:id -> status polling
```

Electron exposes only narrow validated IPC from the local main dashboard frame, with sandbox and isolated context. The Next.js server binds to LAN for customer access. The upload API requires a high-entropy station access code and current worker heartbeat; local HTTP is only appropriate for a trusted private test network. Public API cannot choose arbitrary printers, execute commands, read uploaded bytes or manipulate queue state. A random 128-bit job ID acts as a status capability. The operator can pause uploads, see recent jobs and change defaults. This is not production authentication; no public tunnel, no payment or EXE packaging.

A single worker serializes printing and claims with a status-checked transactional update. Crash during printing is ambiguous and is marked NEEDS_REVIEW on restart. The spooler cannot universally confirm physical output. Use actual physical testing for hardware compatibility.
