import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/jwt";
import {
  isValidPushSubscription,
  upsertPushSubscription,
} from "@/lib/pushSubscriptions";

export async function POST(request: NextRequest) {
  const token = request.cookies.get("token")?.value;
  const payload = token ? verifyToken(token) : null;
  if (!payload) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!isValidPushSubscription(body)) {
    return NextResponse.json(
      { error: "Invalid push subscription" },
      { status: 400 },
    );
  }

  await upsertPushSubscription(payload.id, body);
  return NextResponse.json({ success: true });
}
