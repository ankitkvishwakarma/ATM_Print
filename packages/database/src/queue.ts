import { randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "./index";
import { settingsSchema, type PrintSettings } from "@smartprint/shared";

const keys = { config: "station-config", code: "station-code", beat: "station-heartbeat" };
export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_PAGES = 20;
const MAX_ACTIVE = 10;
const MAX_HOURLY = 20;

export class QueueError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const get = async (key: string) => (await db.appSetting.findUnique({where:{key}}))?.value ?? null;
const set = async (key: string, value: string) => db.appSetting.upsert({ where:{key}, create:{key,value}, update:{value} });
export async function stationConfig() {
  const [raw, code, heartbeat] = await Promise.all([get(keys.config),get(keys.code),get(keys.beat)]);
  let settings: PrintSettings | null = null;
  if (raw) { try { settings = settingsSchema.parse(JSON.parse(raw)); } catch {} }
  return { settings, code, online: !!heartbeat && Date.now()-Number(heartbeat) < 15000 && Date.now()-Number(heartbeat)>=0 };
}
export async function enableStation(input: unknown) {
  const settings = settingsSchema.parse(input);
  const code = randomBytes(18).toString("hex");
  await db.$transaction([
    db.appSetting.upsert({where:{key:keys.config},create:{key:keys.config,value:JSON.stringify(settings)},update:{value:JSON.stringify(settings)}}),
    db.appSetting.upsert({where:{key:keys.code},create:{key:keys.code,value:code},update:{value:code}})
  ]);
}
export async function disableStation() { await set(keys.code,""); }
export async function heartbeat() { await set(keys.beat,String(Date.now())); }
export async function stopHeartbeat() { await set(keys.beat,"0"); }
function equalCode(a: string, b: string) {
  const l=Buffer.from(a),r=Buffer.from(b);
  return l.length===r.length && timingSafeEqual(l,r);
}
export async function authorizeUpload(code: string) {
  const station=await stationConfig();
  if (!station.code || !equalCode(code,station.code)) throw new QueueError(403,"Invalid or disabled print access code.");
  if (!station.online || !station.settings) throw new QueueError(503,"Printing station is offline.");
  return station.settings;
}
export const jobSelect = { id:true,status:true,pageCount:true,createdAt:true,message:true } as const;
export async function enqueuePdf(input: { id:string; code:string; bytes: Uint8Array<ArrayBuffer>; pageCount:number; copies?:number; monochrome?:boolean }) {
  await authorizeUpload(input.code);
  return db.$transaction(async tx=>{
    const existing=await tx.printJob.findUnique({where:{id:input.id},select:jobSelect});
    if(existing) return existing;
    const settingsRow=await tx.appSetting.findUnique({where:{key:keys.config}});
    const codeRow=await tx.appSetting.findUnique({where:{key:keys.code}});
    const beat=await tx.appSetting.findUnique({where:{key:keys.beat}});
    if(!codeRow?.value || !equalCode(input.code,codeRow.value)) throw new QueueError(403,"Print access changed.");
    if(!settingsRow || !beat || Date.now()-Number(beat.value)>=15000) throw new QueueError(503,"Printing station is offline.");
    const defaults=settingsSchema.parse(JSON.parse(settingsRow.value));
    const settings=settingsSchema.parse({
      ...defaults,
      copies:input.copies ?? defaults.copies,
      monochrome:input.monochrome ?? defaults.monochrome
    });
    if(input.bytes.length>MAX_PDF_BYTES || input.pageCount<1 || input.pageCount>MAX_PAGES) throw new QueueError(400,"Document exceeds print limits.");
    if(input.pageCount*settings.copies>40) throw new QueueError(400,"Choose fewer copies. A job can print up to 40 sides.");
    const active=await tx.printJob.count({where:{status:{in:["QUEUED","PRINTING"]}}});
    const recent=await tx.printJob.count({where:{createdAt:{gte:new Date(Date.now()-3600000)}}});
    if(active>=MAX_ACTIVE || recent>=MAX_HOURLY) throw new QueueError(429,"Station is busy or hourly limit reached. Ask the operator.");
    return tx.printJob.create({data:{id:input.id,printerName:settings.printerName,settings:JSON.stringify(settings),copies:settings.copies,pageCount:input.pageCount,document:input.bytes,status:"QUEUED"},select:jobSelect});
  });
}
export async function nextQueuedPrinter() {
  return db.printJob.findFirst({where:{status:"QUEUED",document:{not:null}},orderBy:[{createdAt:"asc"},{id:"asc"}],select:{id:true,printerName:true}});
}
export async function claimNext(expectedId?: string) {
  return db.$transaction(async tx=>{
    const job=await tx.printJob.findFirst({where:{status:"QUEUED",document:{not:null}},orderBy:[{createdAt:"asc"},{id:"asc"}]});
    if(!job || (expectedId && job.id!==expectedId)) return null;
    const result=await tx.printJob.updateMany({where:{id:job.id,status:"QUEUED"},data:{status:"PRINTING"}});
    return result.count===1?job:null;
  });
}
export async function updateJobByOperator(id:string, action:"cancel"|"resolve") {
  const cancel=action==="cancel";
  const result=await db.printJob.updateMany({
    where:{id,status:cancel?"QUEUED":"NEEDS_REVIEW"},
    data:{status:cancel?"CANCELLED":"REVIEWED",document:null,message:cancel?"Cancelled by the shop operator.":"Reviewed by the shop operator. Contact the shop for the outcome."}
  });
  if(!result.count) throw new Error("Job status changed. Refresh the queue and check the latest status.");
}
export async function finishJob(id:string, status:"SUBMITTED"|"NEEDS_REVIEW", message:string) {
  await db.printJob.update({where:{id},data:{status,message,document:null}});
}
export async function recoverJobs() {
  await db.printJob.updateMany({where:{status:"PRINTING"},data:{status:"NEEDS_REVIEW",message:"Interrupted during submission. Check physical printer before sending again.",document:null}});
  await db.printJob.updateMany({where:{status:"QUEUED",createdAt:{lt:new Date(Date.now()-3600000)}},data:{status:"NEEDS_REVIEW",message:"Expired while station was offline.",document:null}});
}
export async function recentJobs() {
  const active = ["QUEUED", "PRINTING"];
  const [queue, history] = await db.$transaction([
    db.printJob.findMany({ where: { status: { in: active } }, orderBy: { createdAt: "asc" }, select: jobSelect }),
    db.printJob.findMany({ where: { status: { notIn: active } }, orderBy: { createdAt: "desc" }, take: 15, select: jobSelect })
  ]);
  return [...queue, ...history.slice(0, Math.max(0, 15 - queue.length))]
    .map(job => ({ ...job, createdAt: job.createdAt.toISOString() }));
}
export async function getJob(id:string) {return db.printJob.findUnique({where:{id},select:jobSelect});}
