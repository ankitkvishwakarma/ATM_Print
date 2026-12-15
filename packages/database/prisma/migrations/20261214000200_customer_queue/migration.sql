ALTER TABLE "PrintJob" ADD COLUMN "document" BLOB;
ALTER TABLE "PrintJob" ADD COLUMN "pageCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PrintJob" ADD COLUMN "settings" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "PrintJob" ADD COLUMN "message" TEXT;
ALTER TABLE "PrintJob" ADD COLUMN "updatedAt" DATETIME NOT NULL DEFAULT '1970-01-01T00:00:00Z';
CREATE INDEX "PrintJob_status_createdAt_idx" ON "PrintJob"("status", "createdAt");
