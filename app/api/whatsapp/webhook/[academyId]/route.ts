import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/prisma";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ academyId: string }> },
) {
  const academyId = parseInt((await params).academyId);

  try {
    const body = await req.json();
    const event = body.event;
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
        const messageId = body.data?.key?.id;
        if (!messageId) break;

        const updateData: Record<string, Date | string> = {};
        if (body.data.status === "DELIVERY_ACK")
          updateData.deliveredAt = new Date();
        if (body.data.status === "READ") updateData.readAt = new Date();
        if (body.data.status === "ERROR") {
          updateData.status = "failed";
          updateData.errorMessage = "Delivery failed";
        }

        await db.whatsAppMessage.updateMany({
          where: { messageId, academyId },
          data: updateData,
        });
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

      case "MESSAGES_UPSERT": {
        const messageData = body.data;
        if (!messageData?.key?.id) break;

        // Idempotency guard: Evolution can redeliver the same event on retry.
        // `messageId` is nullable with no compound unique, so check-then-create
        // rather than upsert (avoids a schema migration just for this).
        const existing = await db.whatsAppMessage.findFirst({
          where: { academyId, messageId: messageData.key.id },
          select: { id: true },
        });
        if (existing) break;

        // Evolution sends a unix-seconds timestamp, but it is not guaranteed to be
        // present. Fall back to now rather than building an Invalid Date, which
        // would make Prisma reject the write and return 500 to Evolution.
        const rawTs = Number.parseInt(messageData.messageTimestamp, 10);
        const sentAt = Number.isFinite(rawTs)
          ? new Date(rawTs * 1000)
          : new Date();

        await db.whatsAppMessage.create({
          data: {
            academyId,
            messageId: messageData.key.id,
            remoteJid: messageData.key.remoteJid,
            type: messageData.messageType,
            content:
              messageData.message?.conversation ||
              messageData.message?.extendedTextMessage?.text,
            status: "delivered",
            sentAt,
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
