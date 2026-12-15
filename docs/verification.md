# SmartPrint v0.2 verification

Test environment: Linux x64, Node v24.24.0, pnpm 11.25.0. Target Windows 10/11.

| Check | Result |
| --- | --- |
| Dependencies / lockfile | Passed (Electron GUI binary download skipped in Linux) |
| Prisma Client generation | Passed |
| Upgrade migration from v0.1 | Passed |
| Fresh database migration | Passed; transient schema engine error on initial /tmp attempt, succeeded with a fresh workspace-local directory |
| TypeScript across all workspace packages | Passed |
| Original print-engine mock tests | 3/3 passed |
| Next.js optimized production build | Passed |
| Electron main and preload build | Passed |
| Built health endpoint / customer page | Passed |
| HTTP upload and actual SQLite queue integration | Passed |
| Wrong station code and invalid PDF rejection | Passed |
| Duplicate request ID avoids duplicate job | Passed |
| Electron worker processing logic with mock adapter | Passed, exactly one submission |
| PDF bytes cleared after submission | Passed |
| Status tracking endpoint | Passed |
| Interrupted-job recovery without duplicate submission | Passed |
| Pause revokes old station code | Passed |

Physical USB/LAN printing, Windows Electron GUI, driver compatibility, and phone-to-PC connectivity remain untested in this Linux environment. No EXE installer or live payments. Status SUBMITTED is spooler submission, not confirmation of paper output.

## Reproduce integration test

Use an empty **isolated** migrated database copy (not a real shop database). On Windows PowerShell, after pnpm setup and pnpm build:

```powershell
Copy-Item packages/database/prisma/smartprint.db "$env:TEMP/smartprint-test.db"
$env:SMARTPRINT_DB_URL = "file:$($env:TEMP.Replace('\','/'))/smartprint-test.db"
pnpm start:web
```

In a second shell set the same SMARTPRINT_DB_URL, then:
```powershell
pnpm --filter @smartprint/print-engine exec node --import tsx ../../tests/customer-flow.ts
```

The test seeds a mock station, submits real PDFs to the actual built Next HTTP API, runs the queue worker with a fake printer adapter, checks tracking and recovery, and revokes the token. Do not run it against existing shop data. Stop the test server before removing the isolated database.
