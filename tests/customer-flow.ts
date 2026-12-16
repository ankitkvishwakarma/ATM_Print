/**
 * Run with a fresh migrated SQLite database via SMARTPRINT_DB_URL and the built web server
 * using the same environment variable. Never use your shop database.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { db, enableStation, heartbeat, stationConfig, getJob, recoverJobs, claimNext, disableStation } from "../packages/database/src/index";
import { PrintService } from "../packages/print-engine/src/services/print.service";
import { WindowsPrinterAdapter } from "../packages/print-engine/src/adapters/windows.adapter";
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
  const send=(token:string,jobId:string,body:Uint8Array<ArrayBuffer>,options:Record<string,string>={})=>fetch(url+"/api/print",{method:"POST",headers:{"Content-Type":"application/pdf",Authorization:"Bearer "+token,"X-Print-Id":jobId,...options},body});
  assert.equal((await send("bad-code",randomUUID(),pdf)).status,403);
  assert.equal((await fetch(url+"/api/print/settings")).status,403);
  const defaults=await fetch(url+"/api/print/settings",{headers:{Authorization:"Bearer "+code}});
  assert.equal(defaults.status,200);
  const {printerName,...publicSettings}=settings;
  assert.deepEqual(await defaults.json(),publicSettings);
  assert.equal((await send(code,randomUUID(),new TextEncoder().encode("invalid"))).status,400);
  assert.equal((await send(code,randomUUID(),pdf,{"X-Print-Copies":"6"})).status,400);
  assert.equal((await send(code,randomUUID(),pdf,{"X-Print-Color":"invalid"})).status,400);
  const first=await send(code,id,pdf,{"X-Print-Copies":"3","X-Print-Color":"color"});assert.equal(first.status,202);assert.equal((await first.json()).status,"QUEUED");
  assert.equal((await send(code,id,pdf,{"X-Print-Copies":"2","X-Print-Color":"monochrome"})).status,202);
  assert.equal(await db.printJob.count({where:{id}}),1);
  let submissions=0;
  let online=false;
  const service=new PrintService({
    isAvailable:async()=>online,
    list:async()=>[{name:settings.printerName,paperSizes:["A4"]}],
    submit:async(file,options)=>{assert.deepEqual(options,{...settings,copies:3,monochrome:false});assert.deepEqual(new Uint8Array(await readFile(file)),pdf);submissions++;}
  });
  const offlineWorker=new QueueWorker(service);
  await offlineWorker.tick();
  assert.equal((await getJob(id))?.status,"QUEUED");
  assert.match((await offlineWorker.snapshot()).queueMessage ?? "",/on hold/);
  online=true;
  const worker=new QueueWorker(service);
  await worker.tick(); await worker.tick();
  assert.equal(submissions,1);
  const job=await getJob(id);assert.equal(job?.status,"SUBMITTED");
  assert.equal((await db.printJob.findUnique({where:{id}}))?.document,null);
  const tracked=await fetch(url+"/api/print/"+id);assert.equal((await tracked.json()).status,"SUBMITTED");
  const second=randomUUID();assert.equal((await send(code,second,pdf)).status,202);
  const defaultJob=await claimNext();
  assert.ok(defaultJob);
  assert.equal(defaultJob.id,second);
  assert.deepEqual(JSON.parse(defaultJob.settings),settings);
  await recoverJobs();assert.equal((await getJob(second))?.status,"NEEDS_REVIEW");
  await assert.rejects(worker.updateJob(second,"cancel"),/Job status changed/);
  await worker.updateJob(second,"resolve");
  assert.equal((await getJob(second))?.status,"REVIEWED");
  const cancelled=randomUUID();
  assert.equal((await send(code,cancelled,pdf)).status,202);
  await worker.updateJob(cancelled,"cancel");
  assert.equal((await getJob(cancelled))?.status,"CANCELLED");
  assert.equal((await db.printJob.findUnique({where:{id:cancelled}}))?.document,null);
  await worker.tick();assert.equal(submissions,1);
  const physicalPrinter=process.env.SMARTPRINT_PHYSICAL_TEST_PRINTER;
  if(physicalPrinter) {
    const physicalService=new PrintService(new WindowsPrinterAdapter());
    assert.ok(await physicalService.isPrinterAvailable(physicalPrinter),"Windows reports the test printer as unavailable.");
    await enableStation({...settings,printerName:physicalPrinter});
    await heartbeat();
    const physicalCode=(await stationConfig()).code;
    assert.ok(physicalCode);
    const physicalId=randomUUID();
    assert.equal((await send(physicalCode,physicalId,pdf)).status,202);
    await new QueueWorker(physicalService).tick();
    assert.equal((await getJob(physicalId))?.status,"SUBMITTED");
    console.log("PASS: submitted one test page to the Windows print queue for "+physicalPrinter);
  }
  const activeCode=(await stationConfig()).code;
  assert.ok(activeCode);
  await disableStation();assert.equal((await send(activeCode,randomUUID(),pdf)).status,403);
  console.log("PASS: HTTP authorization, print defaults and customer choices, invalid inputs, idempotent upload, offline hold, mock submission, tracking, cleanup, recovery, operator actions, pause.");
}finally{await db.$disconnect();}
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
