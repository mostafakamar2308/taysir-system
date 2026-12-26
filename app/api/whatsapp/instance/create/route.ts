import { NextResponse } from "next/server";
import db from "@/lib/prisma";
import { createEvolutionInstance } from "@/lib/evolution-api";
import {
  buildWhatsAppWebhookUrl,
  WHATSAPP_WEBHOOK_EVENTS,
} from "@/lib/whatsapp-webhook";
import { encrypt } from "@/lib/encryption";
import { getCurrentActor } from "@/lib/authorization";
import { getAcademySubscriptionState, getReadOnlyMessage } from "@/lib/entitlements";
import { Role } from "@/types/user";

export async function POST() {
  const currentUser = await getCurrentActor();
  if (!currentUser || currentUser.role !== Role.Admin || !currentUser.academyId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const subscription = await getAcademySubscriptionState(currentUser.academyId);
  if (!subscription.isWritable) {
    return NextResponse.json(
      { error: getReadOnlyMessage(subscription.state) ?? "Read only" },
      { status: 403 },
    );
  }

  const admin = await db.admin.findUnique({
    where: { userId: currentUser.id },
    include: { academy: true },
  });

  if (!admin?.academy || admin.academyId !== currentUser.academyId) {
    return NextResponse.json({ error: "Academy not found" }, { status: 400 });
  }

  const academy = admin.academy;

  if (academy.whatsappConnectionStatus === "connected") {
    return NextResponse.json(
      { error: "WhatsApp already connected" },
      { status: 400 },
    );
  }

  const instanceName = `academy_${academy.id}_${Date.now()}`;
  const webhookUrl = buildWhatsAppWebhookUrl(academy.id);
  if (!webhookUrl) {
    return NextResponse.json(
      { error: "Webhook base URL is not configured" },
      { status: 500 },
    );
  }

  try {
    const result = await createEvolutionInstance({
      instanceName,
      webhook: {
        enabled: true,
        url: webhookUrl,
        byEvents: false,
        base64: false,
        events: [...WHATSAPP_WEBHOOK_EVENTS],
      },
    });

    const instanceToken = result.instance.token || result.hash;

    if (!instanceToken) {
      throw new Error("Instance token not returned from Evolution API");
    }

    const encryptedToken = encrypt(instanceToken);

    await db.academy.update({
      where: { id: academy.id },
      data: {
        whatsappInstanceName: instanceName,
        whatsappInstanceToken: encryptedToken,
        whatsappConnectionStatus: "connecting",
        whatsappWebhookUrl: webhookUrl,
      },
    });

    return NextResponse.json({ success: true, instanceName });
  } catch (error) {
    console.error("Failed to create WhatsApp instance: ", error);
    return NextResponse.json(
      { error: error instanceof Error ? error?.message : "there is an issue!" },
      { status: 500 },
    );
  }
}
