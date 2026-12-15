"use client";
import { useEffect,useState } from "react";
import type { PrintSettings,StationSnapshot } from "@smartprint/shared";
import { Card,CardContent,CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Smartphone,RefreshCw } from "lucide-react";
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
  return <Card className="mt-5"><CardHeader><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><Smartphone className="text-primary" size={20}/><h2 className="font-semibold">Customer printing station</h2></div><span className={"rounded-full px-3 py-1 text-xs font-semibold "+(station?.enabled?"bg-emerald-100 text-emerald-800":"bg-muted text-slate-600")}>{station?.enabled?"Accepting uploads":"Disabled"}</span></div><p className="mt-2 text-xs text-slate-500">Enable after selecting a physical printer and setting its default options above.</p></CardHeader><CardContent className="space-y-4">
    <Button onClick={()=>void toggle()} disabled={busy||!available||(!station?.enabled&&!selected)} variant={station?.enabled?"outline":"default"}>{busy?"Working…":station?.enabled?"Pause new uploads":"Enable automatic customer printing"}</Button>
    {message&&<p role="alert" className="text-sm text-red-700">{message}</p>}
    {station?.enabled&&<div className="space-y-3 rounded-xl bg-muted p-4"><p className="text-xs font-semibold">CUSTOMER LINK — share only with trusted customers</p>{station.urls.length?station.urls.map(u=><div key={u}><input readOnly onFocus={e=>e.target.select()} className="w-full rounded-lg border border-border bg-white p-2 text-xs" value={u+"#code="+station.code}/></div>):<p className="text-sm">Connect the PC to your shop network.</p>}<p className="text-xs text-slate-600">Printer: {station.settings?.printerName} · {station.settings?.copies} copies · {station.settings?.paperSize}. Use the link on a phone connected to the same Wi-Fi. Pause to revoke the link. Re-enable to create a new code.</p></div>}
    <div className="border-t border-border pt-4"><h3 className="text-sm font-semibold">Recent customer jobs</h3>{!station?.jobs.length?<p className="mt-3 text-xs text-slate-500">No customer jobs yet.</p>:<div className="mt-3 max-h-72 space-y-2 overflow-auto">{station.jobs.map(j=><div key={j.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-xs"><div><p className="font-semibold">{j.id.slice(0,8)} · {j.pageCount} pages</p><p className="mt-1 text-slate-500">{new Date(j.createdAt).toLocaleString()}</p>{j.message&&<p className="mt-1 text-slate-500">{j.message}</p>}</div><span className="ml-3 font-semibold">{j.status.replace("_"," ")}</span></div>)}</div>}</div>
  </CardContent></Card>;
}
