import { getJob } from "@smartprint/database";
export const dynamic="force-dynamic";
export async function GET(_request: Request,{params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  if(!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({error:"Unknown job"},{status:404});
  const job=await getJob(id);
  return job?Response.json(job,{headers:{"Cache-Control":"no-store"}}):Response.json({error:"Unknown job"},{status:404});
}
