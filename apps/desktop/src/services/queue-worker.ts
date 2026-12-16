import { networkInterfaces } from "node:os";
import { claimNext, finishJob, heartbeat, recoverJobs, stopHeartbeat, stationConfig, enableStation, disableStation, recentJobs, nextQueuedPrinter, updateJobByOperator } from "@smartprint/database";
import type { StationSnapshot } from "@smartprint/shared";
import type { PrintService } from "@smartprint/print-engine";
import QRCode from "qrcode";

export class QueueWorker {
  private timer?: ReturnType<typeof setInterval>;
  private beatTimer?: ReturnType<typeof setInterval>;
  private active=false;
  private stopping=false;
  private queueMessage: string | null = null;
  private checkAgainAt = 0;
  private qrCache?: { key: string; images: Record<string, string> };
  constructor(private service:PrintService) {}
  async start() {
    if(process.platform!=="win32") return;
    await this.service.clearTemporaryDocuments();
    await recoverJobs();
    await heartbeat();
    this.beatTimer=setInterval(()=>{if(!this.stopping) void heartbeat().catch(console.error);},4000);
    this.timer=setInterval(()=>void this.tick(),1000);
    void this.tick();
  }
  async tick() {
    if(this.stopping||this.active) return;
    this.active=true;
    try {
      if(this.service.isBusy) return;
      const next=await nextQueuedPrinter();
      if(!next) {this.queueMessage=null;return;}
      if(Date.now()<this.checkAgainAt) return;
      let available=false;
      try {available=await this.service.isPrinterAvailable(next.printerName);}
      catch(error) {console.error("Unable to check printer status:",error);}
      if(this.stopping) return;
      if(!available) {
        this.queueMessage=`Queue on hold. Check ${next.printerName} in Windows.`;
        this.checkAgainAt=Date.now()+4000;
        return;
      }
      this.queueMessage=null;
      const job=await claimNext(next.id);
      if(!job) return;
      try {
        if(!job.document) throw new Error("Missing PDF.");
        await this.service.printPdf(job.document, JSON.parse(job.settings));
        await finishJob(job.id,"SUBMITTED","Sent to Windows print queue. Check the printer.");
      } catch(error) {
        console.error("Print submission needs review:",error);
        await finishJob(job.id,"NEEDS_REVIEW","Print submission could not be confirmed. Contact the operator.");
      }
    } catch(error) {console.error("Print worker error:",error);}
    finally {this.active=false;}
  }
  async snapshot():Promise<StationSnapshot> {
    const station=await stationConfig();
    const localUrls=Object.values(networkInterfaces()).flatMap(n=>n??[])
      .filter(n=>n.family==="IPv4"&&!n.internal)
      .map(n=>"http://"+n.address+":3100/print");
    const publicOrigin=process.env.SMARTPRINT_HTTPS_ORIGIN;
    const urls=publicOrigin?[new URL("/print",publicOrigin).href]:[...new Set(localUrls)];
    const key=JSON.stringify([station.code,urls]);
    if(this.qrCache?.key!==key) {
      const code=station.code;
      const images=code?Object.fromEntries(await Promise.all(urls.map(async url=>[
        url,await QRCode.toDataURL(url+"#code="+code,{width:220})
      ]))):{};
      this.qrCache={key,images};
    }
    return {enabled:!!station.code&&station.online&&!!station.settings,settings:station.settings,code:station.code||null,urls,customerQrCodes:this.qrCache.images,jobs:await recentJobs(),queueMessage:this.queueMessage};
  }
  async enable(input:unknown) {
    if(process.platform!=="win32") throw new Error("Windows required.");
    const candidate=input as {printerName?:unknown};
    if(!(await this.service.listPrinters()).some(p=>p.name===candidate?.printerName)) throw new Error("Select an installed physical printer.");
    await enableStation(input);
    await heartbeat();
    return this.snapshot();
  }
  async disable() {await disableStation();return this.snapshot();}
  async updateJob(id:string, action:"cancel"|"resolve") {
    await updateJobByOperator(id,action);
    return this.snapshot();
  }
  async stop() {this.stopping=true;if(this.timer)clearInterval(this.timer);if(this.beatTimer)clearInterval(this.beatTimer);await stopHeartbeat();}
}
