import { NextRequest, NextResponse } from "next/server";
import { getCurrentActor } from "@/lib/authorization";
import {
  ENTITLEMENT_MESSAGES,
  getAcademyEntitlements,
  getReadOnlyMessage,
} from "@/lib/entitlements";
import { Role } from "@/types/user";
import {
  isValidPushSubscription,
  upsertPushSubscription,
} from "@/lib/pushSubscriptions";

export async function POST(request: NextRequest) {
  const actor = await getCurrentActor();
  if (!actor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (actor.role !== Role.SuperAdmin) {
    if (!actor.academyId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const ent = await getAcademyEntitlements(actor.academyId);
    if (!ent.isWritable) {
      return NextResponse.json(
        { error: getReadOnlyMessage(ent.state) ?? "Read only" },
        { status: 403 },
      );
    }
    if (!ent.features.has("pushNotifications")) {
      return NextResponse.json(
        { error: ENTITLEMENT_MESSAGES.featureUpgrade },
        { status: 403 },
      );
    }
  }

  const body = await request.json().catch(() => null);
  if (!isValidPushSubscription(body)) {
    return NextResponse.json(
      { error: "Invalid push subscription" },
      { status: 400 },
    );
  }

  await upsertPushSubscription(actor.id, body);
  return NextResponse.json({ success: true });
}
