import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { PrintService } from "../src/services/print.service";
import type { PrinterAdapter } from "../src/adapters/printer.adapter";
const settings = { printerName: "Mock USB", copies: 1, paperSize: "A4", monochrome: true, side: "simplex", orientation: "portrait" };

test("generates a real PDF, submits it, then removes temporary file", async () => {
  let path = "";
  const adapter: PrinterAdapter = {
    list: async () => [{ name: "Mock USB", paperSizes: ["A4"] }],
    submit: async (file, options) => {
      path = file;
      assert.equal(options.printerName, "Mock USB");
      assert.equal((await PDFDocument.load(await readFile(file))).getPageCount(), 1);
    }
  };
  assert.equal((await new PrintService(adapter).testPrint(settings)).status, "SUBMITTED");
  await assert.rejects(access(path));
});
test("rejects unknown printer and excessive copies without submitting", async () => {
  const adapter: PrinterAdapter = {
    list: async () => [{ name: "Mock USB", paperSizes: [] }],
    submit: async () => { assert.fail("should not submit"); }
  };
  const service = new PrintService(adapter);
  await assert.rejects(service.testPrint({ ...settings, printerName: "Unknown" }), /installed/);
  await assert.rejects(service.testPrint({ ...settings, copies: 99 }));
});
test("allows retry after adapter failure without leaving a temporary file", async () => {
  let path = ""; let attempt = 0;
  const service = new PrintService({
    list: async () => [{ name: "Mock USB", paperSizes: [] }],
    submit: async (file) => { path = file; if (++attempt === 1) throw new Error("mock failure"); }
  });
  await assert.rejects(service.testPrint(settings), /mock failure/);
  await assert.rejects(access(path));
  assert.equal((await service.testPrint(settings)).status, "SUBMITTED");
});
