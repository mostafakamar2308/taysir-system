"use server";

import db from "@/lib/prisma";
import { whatsappQueue } from "@/lib/queue/whatsappQueue";
import { trackFeature } from "@/lib/featureUsage";
import { withResult, fail } from "@/lib/action-result";
import { requireWritableAuthenticated } from "@/lib/authorization";

export const sendSingleMessage = withResult(
  async (phoneNumber: string, message: string) => {
    const currentUser = await requireWritableAuthenticated();
    if (!currentUser.academyId) {
      return fail("غير مصرح");
    }

    const academy = await db.academy.findUnique({
      where: { id: currentUser.academyId },
    });

    if (
      !academy ||
      academy.whatsappConnectionStatus !== "connected" ||
      !academy.whatsappInstanceName
    ) {
      return fail("واتساب غير متصل");
    }

    const recipientJid = phoneNumber.includes("@")
      ? phoneNumber
      : `${phoneNumber.replace(/\D/g, "")}@s.whatsapp.net`;

    const log = await db.whatsAppMessage.create({
      data: {
        academyId: academy.id,
        remoteJid: recipientJid,
        type: "text",
        content: message,
        status: "pending",
      },
    });

    const job = await whatsappQueue.add("send-message", {
      academyId: academy.id,
      instanceName: academy.whatsappInstanceName,
      recipientJid,
      message,
      isGroup: false,
      messageLogId: log.id,
    });

    await trackFeature(academy.id, "whatsapp_message_sent", 1);
    return { success: true, jobId: job.id, logId: log.id };
  },
);
