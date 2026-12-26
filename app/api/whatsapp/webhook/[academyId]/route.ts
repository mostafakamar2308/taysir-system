import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/prisma";
import { resolveSubscriptionState, getReadOnlyMessage } from "@/lib/entitlements";
import {
  getWhatsAppStatusUpdate,
  isValidWhatsAppWebhookToken,
  normalizeWhatsAppEvent,
  parseEvolutionMessageUpdate,
} from "@/lib/whatsapp-webhook";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ academyId: string }> },
) {
  const academyId = Number.parseInt((await params).academyId, 10);
  if (!Number.isInteger(academyId) || academyId <= 0) {
    return NextResponse.json({ error: "Invalid academy" }, { status: 400 });
  }
  const secret = req.nextUrl.searchParams.get("secret");
  if (!isValidWhatsAppWebhookToken(academyId, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const event = normalizeWhatsAppEvent(body.event);
    const instanceName = body.instance;

    const academy = await db.academy.findUnique({
      where: { id: academyId },
    });

    if (!academy || academy.whatsappInstanceName !== instanceName) {
      return NextResponse.json(
        { error: "Invalid academy or instance" },
        { status: 400 },
      );
    }
    const subscription = resolveSubscriptionState(academy);
    if (!subscription.isWritable) {
      console.warn(
        `[WhatsApp webhook] skipped read-only academy ${academyId}: ${getReadOnlyMessage(subscription.state)}`,
      );
      return NextResponse.json({ success: true, skipped: "read_only" });
    }

    switch (event) {
      case "QRCODE_UPDATED": {
        // TODO: Push the new QR
        console.log(`QR code updated for academy ${academyId}`);
        break;
      }

      case "MESSAGES_UPDATE": {
        const update = parseEvolutionMessageUpdate(body.data);
        if (!update) break;

        const messages = await db.whatsAppMessage.findMany({
          where: { messageId: update.messageId, academyId },
          select: {
            id: true,
            status: true,
            deliveredAt: true,
            readAt: true,
            errorMessage: true,
          },
        });

        const receivedAt = new Date();
        await Promise.all(
          messages.map((message) => {
            const data = getWhatsAppStatusUpdate(
              message,
              update.status,
              receivedAt,
            );
            if (Object.keys(data).length === 0) return Promise.resolve(null);

            return db.whatsAppMessage.update({
              where: { id: message.id },
              data,
            });
          }),
        );
        break;
      }

      case "CONNECTION_UPDATE": {
        const state = body.data?.state;
        let status = "disconnected";
        if (state === "open") status = "connected";
        else if (state === "connecting") status = "connecting";

        await db.academy.update({
          where: { id: academyId },
          data: {
            whatsappConnectionStatus: status,
            whatsappConnectedAt:
              status === "connected" ? new Date() : academy.whatsappConnectedAt,
            whatsappDisconnectedAt:
              status === "disconnected"
                ? new Date()
                : academy.whatsappDisconnectedAt,
          },
        });
        break;
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Webhook error:", error);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 },
    );
  }
}
