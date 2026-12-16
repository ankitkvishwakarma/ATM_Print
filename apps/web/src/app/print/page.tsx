"use client";
import { useEffect, useRef, useState } from "react";
import { MAX_PRINT_COPIES } from "@smartprint/shared";
import { Printer, UploadCloud, FileText, CheckCircle2, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { preparePrintFile, type PreparedPrintFile } from "@/lib/print-file";
type Job={id:string;status:string;pageCount:number;message:string|null};
type Attempt = { id: string; code: string; copies?: number; monochrome?: boolean };
type Defaults = { copies: number; paperSize: string; monochrome: boolean; side: string; orientation: string };
const attemptKey = "smartprint-attempt";
const activeStatuses = ["QUEUED", "PRINTING"];
function saveAttempt(attempt?: Attempt) {
  try {
    if (attempt) sessionStorage.setItem(attemptKey, JSON.stringify(attempt));
    else sessionStorage.removeItem(attemptKey);
  } catch {}
}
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
  const [preview,setPreview]=useState<PreparedPrintFile|null>(null);
  const [previewUrls,setPreviewUrls]=useState<{ pdf: string; photo?: string }|null>(null);
  const [job,setJob]=useState<Job|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [attempt,setAttempt]=useState<Attempt|null>(null);
  const [connectionLost,setConnectionLost]=useState(false);
  const [checking,setChecking]=useState(false);
  const [defaults,setDefaults]=useState<Defaults|null>(null);
  const [selectedCopies,setSelectedCopies]=useState<number|null>(null);
  const [selectedMonochrome,setSelectedMonochrome]=useState<boolean|null>(null);
  const copies=attempt?.copies ?? selectedCopies ?? defaults?.copies ?? 1;
  const monochrome=attempt?.monochrome ?? selectedMonochrome ?? defaults?.monochrome ?? true;
  const inFlight=useRef(false);
  useEffect(()=>{
    if(!preview) { setPreviewUrls(null); return; }
    const pdf=URL.createObjectURL(preview.pdf);
    const photo=preview.photo?URL.createObjectURL(preview.photo):undefined;
    setPreviewUrls({pdf,photo});
    return ()=>{
      URL.revokeObjectURL(pdf);
      if(photo) URL.revokeObjectURL(photo);
    };
  },[preview]);
  useEffect(()=>{
    const c=new URLSearchParams(location.hash.slice(1)).get("code");
    let previous: Attempt | null = null;
    try { previous = JSON.parse(sessionStorage.getItem(attemptKey) ?? "null"); } catch {}
    if(previous?.id && previous.code && (!c || previous.code===c)) {
      setChecking(true);setAttempt(previous);setCode(previous.code);
    } else if(c) {
      saveAttempt();setCode(c);
    }
    if(c) history.replaceState(null,"",location.pathname);
  },[]);
  useEffect(()=>{
    if(!attempt || busy || (job && !activeStatuses.includes(job.status))) return;
    const controller=new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll(id: string) {
      try{
        const r=await fetch("/api/print/"+id,{cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])});
        if(r.ok) {
          setJob(await r.json());setError("");setConnectionLost(false);
        } else if(r.status===404 && !job) {
          setConnectionLost(false);setError("Upload is not confirmed. Select the same file to retry with the same job ID.");
        } else {
          setConnectionLost(true);
        }
      }catch{if(!controller.signal.aborted)setConnectionLost(true);}
      finally {
        if(!controller.signal.aborted) {
          setChecking(false);
          timer=setTimeout(()=>void poll(id),1500);
        }
      }
    }
    void poll(attempt.id);
    return ()=>{controller.abort();clearTimeout(timer);};
  },[attempt,busy,job?.status]);
  useEffect(()=>{
    setDefaults(null);
    if(!code.trim()) return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const response=await fetch("/api/print/settings",{headers:{Authorization:"Bearer "+code.trim()},signal:controller.signal});
        if(response.ok) setDefaults(await response.json());
      } catch {}
    },250);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[code]);
  const openPreview=async()=>{
    if(inFlight.current||!file||!code.trim()||job||checking||connectionLost)return;
    inFlight.current=true;setBusy(true);setError("");
    try{
      setPreview(await preparePrintFile(file,defaults));
    }catch(e){setError(e instanceof Error?e.message:"Could not prepare the preview.");}
    finally{inFlight.current=false;setBusy(false);}
  };
  const send=async()=>{
    if(inFlight.current||!preview||!code.trim()||job||checking||connectionLost)return;
    const upload=attempt ?? { id:requestId(), code:code.trim(), copies, monochrome };
    inFlight.current=true;setBusy(true);setError("");
    try{
      saveAttempt(upload);setAttempt(upload);
      const headers=new Headers({"Content-Type":"application/pdf","Authorization":"Bearer "+upload.code,"X-Print-Id":upload.id});
      if(upload.copies!==undefined) headers.set("X-Print-Copies",String(upload.copies));
      if(upload.monochrome!==undefined) headers.set("X-Print-Color",upload.monochrome?"monochrome":"color");
      const r=await fetch("/api/print",{method:"POST",headers,body:preview.pdf,signal:AbortSignal.timeout(30000)});
      const data=await r.json();
      if(!r.ok) {
        if(!attempt && r.status>=400 && r.status<500) {saveAttempt();setAttempt(null);}
        throw new Error(data.error||"Upload failed");
      }
      setJob(data);
      setPreview(null);
    }catch(e){setError(e instanceof Error?e.message:"Upload failed. Retry the same file.");}
    finally{inFlight.current=false;setBusy(false);}
  };
  return <main className="min-h-screen px-4 py-7 sm:py-14"><div className="mx-auto max-w-md">
    <header className="mb-7 flex items-center gap-3"><div className="grid size-12 place-items-center rounded-xl bg-primary text-white"><Printer size={25}/></div><div><h1 className="text-2xl font-bold">SmartPrint</h1><p className="text-xs text-slate-500">Self-service printing</p></div></header>
    <Card><CardContent className="space-y-5">
      {job?<><div className="rounded-xl bg-muted p-5 text-center">{job.status==="SUBMITTED"?<CheckCircle2 className="mx-auto text-primary" size={32}/>:job.status==="NEEDS_REVIEW"?<CircleAlert className="mx-auto text-amber-600" size={32}/>:<Printer className="mx-auto text-primary" size={32}/>}
        <h2 className="mt-3 text-xl font-bold">{job.status==="SUBMITTED"?"Sent to printer":job.status==="CANCELLED"?"Cancelled":job.status==="REVIEWED"?"Reviewed by operator":job.status==="NEEDS_REVIEW"?"Check with operator":job.status==="PRINTING"?"Submitting to printer":"In print queue"}</h2><p className="mt-2 text-sm text-slate-600">{job.message||"Your document will print automatically."}</p><p className="mt-3 text-xs text-slate-500">{job.pageCount} pages · {job.id.slice(0,8)}</p></div>
        {!activeStatuses.includes(job.status)&&<Button variant="outline" className="w-full" onClick={()=>{setJob(null);setFile(null);setAttempt(null);saveAttempt();setError("");}}>Print another file</Button>}
      </>:<>
      <div><h2 className="text-xl font-bold">Upload & print</h2><p className="mt-2 text-sm text-slate-600">Choose a document or photo to send to the shop printer.</p></div>
      <label className="block text-sm font-medium">Shop access code<input autoComplete="off" value={code} disabled={busy||!!attempt} onChange={e=>{setCode(e.target.value);setPreview(null);setPreviewUrls(null);}} className="mt-2 h-11 w-full rounded-lg border border-border px-3 text-sm" placeholder="Provided by shop operator"/></label>
      <label className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-border bg-muted/40 px-4 py-8 text-center hover:bg-muted">
        {file?<FileText className="mb-3 text-primary" size={30}/>:<UploadCloud className="mb-3 text-primary" size={30}/>}
        <span className="max-w-full break-all font-semibold">{file?.name||"Choose PDF or photo"}</span><span className="mt-1 text-xs text-slate-500">{file?(file.size/1024/1024).toFixed(2)+" MB":"PDF, JPG or PNG · up to 10 MB"}</span>
        <input type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" className="sr-only" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]??null);setPreview(null);setPreviewUrls(null);setError("");}}/>
      </label>
      {preview&&previewUrls&&<section aria-labelledby="print-preview-title" className="space-y-2">
        <h3 id="print-preview-title" className="text-sm font-medium">Print preview</h3>
        {previewUrls.photo?<img src={previewUrls.photo} alt="Selected photo" className="mx-auto max-h-80 w-full rounded-lg border border-border object-contain"/>
        :<object data={previewUrls.pdf} type="application/pdf" aria-label="Selected PDF" className="h-80 w-full rounded-lg border border-border">
          <p className="p-3 text-sm text-slate-600">Open the PDF in another tab to view it.</p>
        </object>}
        <a href={previewUrls.pdf} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-medium text-primary underline">Open print PDF in a new tab</a>
      </section>}
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium">Copies
          <select value={copies} disabled={busy||!!attempt} onChange={e=>setSelectedCopies(Number(e.target.value))} className="mt-2 h-11 w-full rounded-lg border border-border bg-white px-3 text-sm">
            {Array.from({length:MAX_PRINT_COPIES},(_,index)=>index+1).map(count=><option key={count} value={count}>{count}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">Print mode
          <select value={monochrome?"monochrome":"color"} disabled={busy||!!attempt} onChange={e=>setSelectedMonochrome(e.target.value==="monochrome")} className="mt-2 h-11 w-full rounded-lg border border-border bg-white px-3 text-sm">
            <option value="monochrome">Black &amp; white</option>
            <option value="color">Color</option>
          </select>
        </label>
      </div>
      {defaults&&<p className="text-sm text-slate-600">{defaults.paperSize} · {defaults.side==="simplex"?"Single-sided":"Double-sided"} · {defaults.orientation}</p>}
      {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <Button disabled={!file||!code.trim()||busy||checking||connectionLost||(!!preview&&!previewUrls)} className="w-full" onClick={()=>void (preview?send():openPreview())}><Printer size={17}/>{busy?(preview?"Sending…":"Preparing preview…"):checking?"Checking previous upload…":preview?(attempt?"Confirm & retry":"Confirm & print"):"Preview file"}</Button>
      </>}
      {connectionLost&&<p role="status" className="text-sm text-amber-800">Connection interrupted. Trying to reconnect to the shop.</p>}
    </CardContent></Card>
    <p className="mt-5 text-center text-xs text-slate-500">Trusted shop Wi-Fi only · Keep this page open for print status</p>
  </div></main>;
}
