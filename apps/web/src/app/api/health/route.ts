import { db } from "@smartprint/database";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await db.appSetting.count();
    return Response.json({ app: "SmartPrint", database: "ready" });
  } catch {
    return Response.json({ app: "SmartPrint", database: "unavailable" }, { status: 503 });
  }
}
