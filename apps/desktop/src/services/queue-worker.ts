import { networkInterfaces } from "node:os";
import { claimNext, finishJob, heartbeat, recoverJobs, stopHeartbeat, stationConfig, enableStation, disableStation, recentJobs } from "@smartprint/database";
import type { StationSnapshot } from "@smartprint/shared";
import type { PrintService } from "@smartprint/print-engine";

export class QueueWorker {
  private timer?: ReturnType<typeof setInterval>;
  private beatTimer?: ReturnType<typeof setInterval>;
  private active=false;
  private stopping=false;
  constructor(private service:PrintService) {}
  async start() {
    if(process.platform!=="win32") return;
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
      const job=await claimNext();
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
    const urls=Object.values(networkInterfaces()).flatMap(n=>n??[])
      .filter(n=>n.family==="IPv4"&&!n.internal)
      .map(n=>"http://"+n.address+":3100/print");
    return {enabled:!!station.code&&station.online&&!!station.settings,settings:station.settings,code:station.code||null,urls:[...new Set(urls)],jobs:await recentJobs()};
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
  async stop() {this.stopping=true;if(this.timer)clearInterval(this.timer);if(this.beatTimer)clearInterval(this.beatTimer);await stopHeartbeat();}
}
