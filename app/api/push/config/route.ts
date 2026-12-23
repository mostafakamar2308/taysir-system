import { NextResponse } from "next/server";
import { getVapidConfig } from "@/lib/push-config";

export const dynamic = "force-dynamic";

export async function GET() {
  const { config } = getVapidConfig();
  return NextResponse.json(
    { publicKey: config?.publicKey ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
