"use client";
import { useEffect, useRef, useState } from "react";
import { Printer, UploadCloud, FileText, CheckCircle2, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
type Job={id:string;status:string;pageCount:number;message:string|null};
function requestId() {
  // getRandomValues is available on local HTTP, unlike crypto.randomUUID in many browsers.
  const b=crypto.getRandomValues(new Uint8Array(16));
  b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
  const hex=Array.from(b,v=>v.toString(16).padStart(2,"0")).join("");
  return hex.slice(0,8)+"-"+hex.slice(8,12)+"-"+hex.slice(12,16)+"-"+hex.slice(16,20)+"-"+hex.slice(20);
}
export default function PrintPortal(){
  const [code,setCode]=useState("");
  const [file,setFile]=useState<File|null>(null);
  const [job,setJob]=useState<Job|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const currentId=useRef("");
  const inFlight=useRef(false);
  useEffect(()=>{
    const c=new URLSearchParams(location.hash.slice(1)).get("code");
    if(c){setCode(c);history.replaceState(null,"",location.pathname);}
  },[]);
  useEffect(()=>{
    if(!job||!["QUEUED","PRINTING"].includes(job.status)) return;
    const timer=setInterval(async()=>{
      try{
        const r=await fetch("/api/print/"+job.id,{cache:"no-store"});
        if(r.ok)setJob(await r.json());
      }catch{}
    },1500);
    return ()=>clearInterval(timer);
  },[job?.id,job?.status]);
  const send=async()=>{
    if(inFlight.current||!file||!code.trim()||job)return;
    if(file.size>10*1024*1024){setError("Choose a PDF smaller than 10 MB.");return;}
    if(!currentId.current)currentId.current=requestId();
    inFlight.current=true;setBusy(true);setError("");
    try{
      const r=await fetch("/api/print",{method:"POST",headers:{"Content-Type":"application/pdf","Authorization":"Bearer "+code.trim(),"X-Print-Id":currentId.current},body:file});
      const data=await r.json();
      if(!r.ok)throw new Error(data.error||"Upload failed");
      setJob(data);
    }catch(e){setError(e instanceof Error?e.message:"Upload failed. Retry the same file.");}
    finally{inFlight.current=false;setBusy(false);}
  };
  return <main className="min-h-screen px-4 py-7 sm:py-14"><div className="mx-auto max-w-md">
    <header className="mb-7 flex items-center gap-3"><div className="grid size-12 place-items-center rounded-xl bg-primary text-white"><Printer size={25}/></div><div><h1 className="text-2xl font-bold">SmartPrint</h1><p className="text-xs text-slate-500">Self-service printing</p></div></header>
    <Card><CardContent className="space-y-5">
      {job?<><div className="rounded-xl bg-muted p-5 text-center">{job.status==="SUBMITTED"?<CheckCircle2 className="mx-auto text-primary" size={32}/>:job.status==="NEEDS_REVIEW"?<CircleAlert className="mx-auto text-amber-600" size={32}/>:<Printer className="mx-auto text-primary" size={32}/>}
        <h2 className="mt-3 text-xl font-bold">{job.status==="SUBMITTED"?"Sent to printer":job.status==="NEEDS_REVIEW"?"Check with operator":job.status==="PRINTING"?"Submitting to printer":"In print queue"}</h2><p className="mt-2 text-sm text-slate-600">{job.message||"Your document will print automatically."}</p><p className="mt-3 text-xs text-slate-500">{job.pageCount} pages · {job.id.slice(0,8)}</p></div>
        {["SUBMITTED","NEEDS_REVIEW"].includes(job.status)&&<Button variant="outline" className="w-full" onClick={()=>{setJob(null);setFile(null);currentId.current="";setError("");}}>Print another PDF</Button>}
      </>:<>
      <div><h2 className="text-xl font-bold">Upload & print</h2><p className="mt-2 text-sm text-slate-600">Choose a PDF. It will be sent to the shop printer as soon as your upload is accepted.</p></div>
      <label className="block text-sm font-medium">Shop access code<input autoComplete="off" value={code} disabled={busy} onChange={e=>setCode(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-border px-3 text-sm" placeholder="Provided by shop operator"/></label>
      <label className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-border bg-muted/40 px-4 py-8 text-center hover:bg-muted">
        {file?<FileText className="mb-3 text-primary" size={30}/>:<UploadCloud className="mb-3 text-primary" size={30}/>}
        <span className="max-w-full break-all font-semibold">{file?.name||"Choose PDF"}</span><span className="mt-1 text-xs text-slate-500">{file?(file.size/1024/1024).toFixed(2)+" MB":"PDF only · 10 MB · up to 20 pages"}</span>
        <input type="file" accept="application/pdf,.pdf" className="sr-only" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]??null);currentId.current="";setError("");}}/>
      </label>
      <p className="text-xs leading-relaxed text-slate-500">Uses the print settings configured by the shop. No payment is required in this local test version.</p>
      {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <Button disabled={!file||!code.trim()||busy} className="w-full" onClick={()=>void send()}><Printer size={17}/>{busy?"Uploading…":"Upload & print"}</Button>
      </>}
    </CardContent></Card>
    <p className="mt-5 text-center text-xs text-slate-500">Trusted shop Wi-Fi only · Keep this page open for print status</p>
  </div></main>;
}
