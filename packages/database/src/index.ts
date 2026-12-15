import { PrismaClient } from "@prisma/client";
const globalDb = globalThis as unknown as { smartPrintDb?: PrismaClient };
export const db = globalDb.smartPrintDb ?? new PrismaClient(process.env.SMARTPRINT_DB_URL ? { datasourceUrl: process.env.SMARTPRINT_DB_URL } : undefined);
if (process.env.NODE_ENV !== "production") globalDb.smartPrintDb = db;
export * from "./queue";
