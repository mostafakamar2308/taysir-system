import { NextResponse } from "next/server";
import db from "@/lib/prisma";
import { whatsappQueue } from "@/lib/queue/whatsappQueue";
import { getCurrentActor } from "@/lib/authorization";
import { Role } from "@/types/user";
import {
  ENTITLEMENT_MESSAGES,
  getAcademyEntitlements,
  getReadOnlyMessage,
} from "@/lib/entitlements";

export async function POST(req: Request) {
  const currentUser = await getCurrentActor();
  if (
    !currentUser ||
    currentUser.role !== Role.Admin ||
    !currentUser.academyId
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ent = await getAcademyEntitlements(currentUser.academyId);
  if (!ent.isWritable) {
    return NextResponse.json(
      { error: getReadOnlyMessage(ent.state) ?? "Read only" },
      { status: 403 },
    );
  }
  if (!ent.features.has("bulkMessages")) {
    return NextResponse.json(
      { error: ENTITLEMENT_MESSAGES.featureUpgrade },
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

  if (
    academy.whatsappConnectionStatus !== "connected" ||
    !academy.whatsappInstanceName
  ) {
    return NextResponse.json(
      { error: "WhatsApp not connected" },
      { status: 400 },
    );
  }

  const body = await req.json();
  const {
    messages,
  }: {
    messages: Array<{
      phoneNumber: string;
      message: string;
      isGroup?: boolean;
    }>;
  } = body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return NextResponse.json(
      { error: "Messages array required" },
      { status: 400 },
    );
  }

  const jobs = [];

  for (const item of messages) {
    const recipientJid = item.phoneNumber.includes("@")
      ? item.phoneNumber
      : `${item.phoneNumber.replace(/\D/g, "")}@s.whatsapp.net`;

    // Create log entry matching your schema
    const log = await db.whatsAppMessage.create({
      data: {
        academyId: academy.id,
        remoteJid: recipientJid,
        type: "text",
        content: item.message,
        status: "pending",
        // sentAt will default to now()
      },
    });

    const job = await whatsappQueue.add("send-message", {
      academyId: academy.id,
      instanceName: academy.whatsappInstanceName!,
      recipientJid,
      message: item.message,
      isGroup: item.isGroup || false,
      messageLogId: log.id,
    });

    jobs.push({ jobId: job.id, logId: log.id });
  }

  return NextResponse.json({ success: true, jobs });
}
