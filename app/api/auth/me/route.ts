import { NextResponse } from "next/server";
import { getCurrentActor } from "@/lib/authorization";

export async function GET() {
  const actor = await getCurrentActor();
  if (!actor) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  return NextResponse.json({ user: actor });
}
