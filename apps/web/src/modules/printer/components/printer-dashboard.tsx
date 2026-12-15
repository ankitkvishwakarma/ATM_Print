"use client";
import { useCallback, useEffect, useState } from "react";
import { Printer, RefreshCw, Settings2, Monitor, FileText, Database, Cable, CircleAlert, ArrowUpRight, CheckCircle2 } from "lucide-react";
import type { PrintSettings, PrinterInfo } from "@smartprint/shared";
import { StationPanel } from "./station-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

const field = "mt-2 h-11 w-full rounded-lg border border-border bg-white px-3 text-sm focus:outline-2 focus:outline-teal-600";
const initial: PrintSettings = {printerName:"", copies:1, paperSize:"A4", monochrome:true, side:"simplex", orientation:"portrait"};
export function PrinterDashboard() {
  const [printers, setPrinters] = useState<PrinterInfo[]>([]);
  const [settings, setSettings] = useState(initial);
  const [bridge, setBridge] = useState(false);
  const [windows, setWindows] = useState(false);
  const [database, setDatabase] = useState("Checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text:string; error:boolean } | null>(null);
  const update = <K extends keyof PrintSettings>(key: K, value: PrintSettings[K]) => setSettings(s => ({...s,[key]: value}));
  const refresh = useCallback(async () => {
    if (!window.smartPrint) return;
    setBusy(true); setMessage(null);
    try {
      const found = await window.smartPrint.listPrinters();
      setPrinters(found);
      setSettings(s => ({...s, printerName: found.some(p=>p.name===s.printerName) ? s.printerName : ""}));
    } catch (error) { setMessage({text: error instanceof Error ? error.message : "Discovery failed", error:true}); }
    finally {setBusy(false);}
  }, []);
  useEffect(() => {
    setBridge(Boolean(window.smartPrint));
    setWindows(window.smartPrint?.platform === "win32");
    if (window.smartPrint?.platform === "win32") void refresh();
    fetch("/api/health", {cache:"no-store"}).then(r=>setDatabase(r.ok?"Ready":"Unavailable")).catch(()=>setDatabase("Unavailable"));
  }, [refresh]);
  const submit = async () => {
    if (!window.smartPrint || busy || !settings.printerName) return;
    setBusy(true); setMessage(null);
    try {
      const result = await window.smartPrint.testPrint(settings);
      setMessage({text:result.message,error:false});
    } catch (error) { setMessage({text:error instanceof Error?error.message:"Print submission failed",error:true}); }
    finally {setBusy(false);}
  };
  const selected = printers.find(p=>p.name===settings.printerName);
  return <div className="min-h-screen lg:grid lg:grid-cols-[236px_1fr]">
    <aside className="border-b border-border bg-white p-5 lg:sticky lg:top-0 lg:h-screen lg:border-r lg:border-b-0">
      <div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-primary text-white"><Printer size={22}/></div><div><p className="font-bold text-lg tracking-tight">SmartPrint</p><p className="text-xs text-slate-500">Local station</p></div></div>
      <nav className="mt-8"><div className="flex items-center gap-3 rounded-lg bg-muted px-3 py-3 text-sm font-semibold text-primary"><Settings2 size={18}/> Printer setup</div></nav>
      <div className="mt-8 border-t border-border pt-4 text-xs leading-relaxed text-slate-500"><Monitor size={18} className="mb-2 text-primary"/> USB and LAN via Windows printer drivers.</div>
    </aside>
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-9">
      <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-bold tracking-tight">Printer setup</h1><p className="mt-2 text-sm text-slate-600">Select an installed device and verify printing with a test PDF.</p></div><Button variant="outline" onClick={refresh} disabled={!windows||busy}><RefreshCw size={16} className={busy?"animate-spin":""}/> Refresh printers</Button></header>
      <div className="my-6 grid gap-3 sm:grid-cols-3">
        {[[Printer,"Installed printers",String(printers.length)],[Monitor,"Connection",bridge?(windows?"Windows desktop":"Unsupported OS"):"Browser preview"],[Database,"SQLite",database]].map(([Icon,label,value])=> {const I=Icon as typeof Printer; return <Card key={String(label)} className="p-4"><div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-lg bg-muted text-primary"><I size={19}/></div><div><p className="text-xs text-slate-500">{String(label)}</p><p className="mt-1 text-lg font-bold">{String(value)}</p></div></div></Card>})}
      </div>
      {!windows && <div className="mb-6 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><CircleAlert className="shrink-0" size={20}/><p>{bridge?"Physical printing requires Windows.":"Browser preview: open the Electron desktop app to detect printers and submit a test print."}</p></div>}
      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Card><CardHeader><h2 className="font-semibold">Installed devices</h2><p className="mt-1 text-xs text-slate-500">USB and network printers appear in the same list.</p></CardHeader>
          <CardContent className="space-y-3">
            {printers.length===0 ? <div className="rounded-xl border border-dashed border-border px-4 py-12 text-center"><Printer className="mx-auto mb-3 text-slate-400" size={30}/><p className="font-medium">No devices listed</p><p className="mt-2 text-xs text-slate-500">Install your printer in Windows, then refresh.</p></div> :
              printers.map(p=><button disabled={busy} key={p.name} onClick={()=>update("printerName",p.name)} className={"flex w-full items-center gap-3 rounded-xl border p-4 text-left "+(settings.printerName===p.name?"border-teal-600 bg-emerald-50":"border-border hover:bg-muted")}><Printer size={20}/><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{p.name}</p><p className="mt-1 text-xs text-slate-500">{p.paperSizes.length ? p.paperSizes.join(", ") : "Paper capabilities not reported"}</p></div>{settings.printerName===p.name&&<CheckCircle2 className="text-primary" size={20}/>}</button>)}
          </CardContent>
        </Card>
        <Card><CardHeader><div className="flex items-center gap-2"><FileText size={18} className="text-primary"/><h2 className="font-semibold">Test print</h2></div><p className="mt-1 text-xs text-slate-500">A generated sample PDF; no upload required.</p></CardHeader>
          <CardContent><form onSubmit={e=>{e.preventDefault(); void submit();}} className="space-y-4">
            <div className="rounded-lg bg-muted p-3 text-sm"><span className="text-xs text-slate-500">Selected printer</span><p className="mt-1 break-words font-semibold">{selected?.name || "Select a device"}</p></div>
            <fieldset disabled={busy||!windows} className="grid grid-cols-2 gap-4">
              <label className="text-xs font-medium">Copies<input className={field} type="number" min={1} max={5} value={settings.copies} onChange={e=>update("copies",Number(e.target.value))} required/></label>
              <label className="text-xs font-medium">Paper<select className={field} value={settings.paperSize} onChange={e=>update("paperSize",e.target.value as PrintSettings["paperSize"])}><option>A4</option><option>Letter</option></select></label>
              <label className="text-xs font-medium">Orientation<select className={field} value={settings.orientation} onChange={e=>update("orientation",e.target.value as PrintSettings["orientation"])}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>
              <label className="text-xs font-medium">Color<select className={field} value={String(settings.monochrome)} onChange={e=>update("monochrome",e.target.value==="true")}><option value="true">Black & white</option><option value="false">Color</option></select></label>
              <label className="col-span-2 text-xs font-medium">Sides<select className={field} value={settings.side} onChange={e=>update("side",e.target.value as PrintSettings["side"])}><option value="simplex">Single-sided</option><option value="duplexlong">Duplex — long edge</option><option value="duplexshort">Duplex — short edge</option></select></label>
            </fieldset>
            <Button type="submit" className="w-full" disabled={!selected||!windows||busy}><Printer size={16}/>{busy?"Working…":"Submit test print"}</Button>
            {message && <p role="status" className={"rounded-lg p-3 text-xs leading-relaxed "+(message.error?"bg-red-50 text-red-800":"bg-emerald-50 text-emerald-800")}>{message.text}</p>}
          </form></CardContent>
        </Card>
      </div>
      <StationPanel settings={settings} available={windows} selected={!!selected}/>
      <div className="mt-5 flex gap-3 rounded-xl border border-border bg-white p-4 text-sm"><Cable className="mt-1 shrink-0 text-primary" size={20}/><div><p className="font-semibold">Setting up USB or LAN</p><p className="mt-1 text-xs leading-relaxed text-slate-600">Open Windows Settings → Bluetooth & devices → Printers & scanners. Install the manufacturer driver, add your USB or IP printer, and print a Windows test page first. Then refresh here. <ArrowUpRight className="inline" size={12}/></p></div></div>
    </main>
  </div>;
}
