"use client";
import { useEffect,useState } from "react";
import type { PrintSettings,StationSnapshot } from "@smartprint/shared";
import { Card,CardContent,CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Smartphone } from "lucide-react";
export function StationPanel({settings,available,selected}:{settings:PrintSettings;available:boolean;selected:boolean}){
  const [station,setStation]=useState<StationSnapshot|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    if(!available)return;
    const refresh=()=>window.smartPrint?.station().then(setStation).catch(()=>{});
    void refresh();const timer=setInterval(refresh,2000);return()=>clearInterval(timer);
  },[available]);
  const toggle=async()=>{
    if(!window.smartPrint)return;
    setBusy(true);setMessage("");
    try{setStation(station?.enabled?await window.smartPrint.disableStation():await window.smartPrint.enableStation(settings));}
    catch(e){setMessage(e instanceof Error?e.message:"Unable to configure station.");}
    finally{setBusy(false);}
  };
  const updateJob=async(id:string,action:"cancel"|"resolve")=>{
    if(!window.smartPrint)return;
    setBusy(true);setMessage("");
    try{setStation(await window.smartPrint.updateJob(id,action));}
    catch(e){setMessage(e instanceof Error?e.message:"Unable to update job.");}
    finally{setBusy(false);}
  };
  return <Card className="mt-5"><CardHeader><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><Smartphone className="text-primary" size={20}/><h2 className="font-semibold">Customer printing station</h2></div><span className={"rounded-full px-3 py-1 text-xs font-semibold "+(station?.enabled?"bg-emerald-100 text-emerald-800":"bg-muted text-slate-600")}>{station?.enabled?"Accepting uploads":"Disabled"}</span></div><p className="mt-2 text-xs text-slate-500">Enable after selecting a physical printer and setting its default options above.</p></CardHeader><CardContent className="space-y-4">
    <Button onClick={()=>void toggle()} disabled={busy||!available||(!station?.enabled&&!selected)} variant={station?.enabled?"outline":"default"}>{busy?"Working…":station?.enabled?"Pause new uploads":"Enable automatic customer printing"}</Button>
    {message&&<p role="alert" className="text-sm text-red-700">{message}</p>}
    {station?.enabled&&<div className="space-y-3 rounded-xl bg-muted p-4">
      <p className="text-sm font-semibold">Customer link and QR code</p>
      {station.urls.length?station.urls.map(url=><details key={url} open={station.urls.length===1}>
        <summary className="cursor-pointer text-sm">{new URL(url).host}</summary>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {station.customerQrCodes[url]&&<img src={station.customerQrCodes[url]} alt="Scan to open the customer print page" width={144} height={144}/>}
          <input readOnly aria-label="Customer link" onFocus={e=>e.target.select()} className="min-w-0 flex-1 rounded-lg border border-border bg-white p-2 text-xs" value={url+"#code="+station.code}/>
        </div>
      </details>):<p className="text-sm">Connect the PC to your shop network.</p>}
      <p className="text-xs text-slate-600">Use the link on a phone connected to the shop Wi-Fi. Pausing uploads revokes the link and QR code.</p>
    </div>}
    <div className="border-t border-border pt-4">
      <h3 className="text-sm font-semibold">Recent customer jobs</h3>
      {station?.queueMessage&&<p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{station.queueMessage}</p>}
      {!station?.jobs.length?<p className="mt-3 text-xs text-slate-500">No customer jobs yet.</p>:<div className="mt-3 max-h-72 space-y-2 overflow-auto">
        {station.jobs.map(job=><div key={job.id} className="flex items-start justify-between gap-3 rounded-lg border border-border p-3 text-xs">
          <div>
            <p className="font-semibold">{job.id.slice(0,8)} · {job.pageCount} pages</p>
            <p className="mt-1 text-slate-500">{new Date(job.createdAt).toLocaleString()}</p>
            {job.message&&<p className="mt-1 text-slate-500">{job.message}</p>}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <span className="font-semibold">{job.status.replace("_"," ")}</span>
            {job.status==="QUEUED"&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>void updateJob(job.id,"cancel")}>Cancel</Button>}
            {job.status==="NEEDS_REVIEW"&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>{
              if(window.confirm("Have you checked the Windows queue and the printer output for this job?")) void updateJob(job.id,"resolve");
            }}>Mark reviewed</Button>}
          </div>
        </div>)}
      </div>}
    </div>
  </CardContent></Card>;
}
