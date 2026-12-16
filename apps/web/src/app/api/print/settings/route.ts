import { authorizeUpload, QueueError } from "@smartprint/database";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const code = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
    const { copies, paperSize, monochrome, side, orientation } = await authorizeUpload(code);
    return Response.json({ copies, paperSize, monochrome, side, orientation }, { headers });
  } catch (error) {
    if (error instanceof QueueError) return Response.json({ error: error.message }, { status: error.status, headers });
    return Response.json({ error: "Printing station is unavailable." }, { status: 503, headers });
  }
}
