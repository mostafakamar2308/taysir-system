import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/prisma";
import {
  getWhatsAppStatusUpdate,
  normalizeWhatsAppEvent,
  parseEvolutionMessageUpdate,
} from "@/lib/whatsapp-webhook";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ academyId: string }> },
) {
  const academyId = parseInt((await params).academyId);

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
