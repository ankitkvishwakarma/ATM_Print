import { PDFDocument } from "pdf-lib";
import { MAX_PRINT_COPIES } from "@smartprint/shared";
import { MAX_PDF_BYTES, MAX_PAGES, QueueError, authorizeUpload, enqueuePdf } from "@smartprint/database";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    const code=request.headers.get("authorization")?.replace(/^Bearer /,"")??"";
    await authorizeUpload(code);
    const id=request.headers.get("x-print-id")??"";
    if(!uuid.test(id)) throw new QueueError(400,"Invalid request ID.");
    const copiesHeader=request.headers.get("x-print-copies");
    const copies=copiesHeader===null?undefined:Number(copiesHeader);
    if(copies!==undefined && (!Number.isInteger(copies) || copies<1 || copies>MAX_PRINT_COPIES)) {
      throw new QueueError(400,`Choose between 1 and ${MAX_PRINT_COPIES} copies.`);
    }
    const color=request.headers.get("x-print-color");
    if(color!==null && color!=="color" && color!=="monochrome") {
      throw new QueueError(400,"Choose color or black & white.");
    }
    if(request.headers.get("content-type")!=="application/pdf") throw new QueueError(415,"Upload a PDF file.");
    if(Number(request.headers.get("content-length"))>MAX_PDF_BYTES) throw new QueueError(413,"PDF is larger than 10 MB.");
    const reader=request.body?.getReader();
    if(!reader) throw new QueueError(400,"Missing PDF.");
    const chunks: Uint8Array[]=[]; let length=0;
    try {
      while(true) {
        const {done,value}=await reader.read();
        if(done) break;
        length+=value.length;
        if(length>MAX_PDF_BYTES) {await reader.cancel(); throw new QueueError(413,"PDF is larger than 10 MB.");}
        chunks.push(value);
      }
    } finally {reader.releaseLock();}
    const bytes=new Uint8Array(length); let offset=0;
    for(const chunk of chunks) {bytes.set(chunk,offset); offset+=chunk.length;}
    if(new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-") throw new QueueError(400,"Invalid PDF signature.");
    let pageCount:number;
    try { pageCount=(await PDFDocument.load(bytes,{updateMetadata:false})).getPageCount(); }
    catch {throw new QueueError(400,"Invalid or password-protected PDF.");}
    if(pageCount<1||pageCount>MAX_PAGES) throw new QueueError(400,"PDF must have 1–20 pages.");
    const job=await enqueuePdf({id,code,bytes,pageCount,copies,monochrome:color===null?undefined:color==="monochrome"});
    return Response.json(job,{status:202,headers:{"Cache-Control":"no-store"}});
  } catch(error) {
    if(error instanceof QueueError) return Response.json({error:error.message},{status:error.status});
    console.error("Queue creation failed",error);
    return Response.json({error:"Could not queue the document. Retry with the same request."},{status:503});
  }
}
