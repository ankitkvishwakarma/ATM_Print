/**
 * Run with a fresh migrated SQLite database via SMARTPRINT_DB_URL and the built web server
 * using the same environment variable. Never use your shop database.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { db, enableStation, heartbeat, stationConfig, getJob, recoverJobs, claimNext, disableStation } from "../packages/database/src/index";
import { PrintService } from "../packages/print-engine/src/services/print.service";
import { createTestPdf } from "../packages/print-engine/src/services/test-document";
import { QueueWorker } from "../apps/desktop/src/services/queue-worker";

async function main(){
if(!process.env.SMARTPRINT_DB_URL)throw new Error("Test requires isolated SMARTPRINT_DB_URL.");
const url=process.env.SMARTPRINT_TEST_ORIGIN||"http://127.0.0.1:3100";
const settings={printerName:"Mock USB/LAN",copies:1,paperSize:"A4",monochrome:true,side:"simplex",orientation:"portrait"};
try{
  await enableStation(settings); await heartbeat();
  const {code}=await stationConfig(); assert.ok(code);
  const pdf=await createTestPdf();const id=randomUUID();
  const send=(token:string,jobId:string,body:Uint8Array<ArrayBuffer>)=>fetch(url+"/api/print",{method:"POST",headers:{"Content-Type":"application/pdf",Authorization:"Bearer "+token,"X-Print-Id":jobId},body});
  assert.equal((await send("bad-code",randomUUID(),pdf)).status,403);
  assert.equal((await send(code,randomUUID(),new TextEncoder().encode("invalid"))).status,400);
  const first=await send(code,id,pdf);assert.equal(first.status,202);assert.equal((await first.json()).status,"QUEUED");
  assert.equal((await send(code,id,pdf)).status,202);
  assert.equal(await db.printJob.count({where:{id}}),1);
  let submissions=0;
  const service=new PrintService({
    list:async()=>[{name:settings.printerName,paperSizes:["A4"]}],
    submit:async(file,options)=>{assert.equal(options.printerName,settings.printerName);assert.deepEqual(new Uint8Array(await readFile(file)),pdf);submissions++;}
  });
  const worker=new QueueWorker(service);
  await worker.tick(); await worker.tick();
  assert.equal(submissions,1);
  const job=await getJob(id);assert.equal(job?.status,"SUBMITTED");
  assert.equal((await db.printJob.findUnique({where:{id}}))?.document,null);
  const tracked=await fetch(url+"/api/print/"+id);assert.equal((await tracked.json()).status,"SUBMITTED");
  const second=randomUUID();assert.equal((await send(code,second,pdf)).status,202);
  assert.equal((await claimNext())?.id,second);
  await recoverJobs();assert.equal((await getJob(second))?.status,"NEEDS_REVIEW");
  await worker.tick();assert.equal(submissions,1);
  await disableStation();assert.equal((await send(code,randomUUID(),pdf)).status,403);
  console.log("PASS: HTTP authorization, invalid PDF, idempotent upload, automatic mock submission, tracking, document cleanup, interrupted-job recovery, pause.");
}finally{await db.$disconnect();}
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
