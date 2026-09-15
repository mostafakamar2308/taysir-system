"use server";

import db from "@/lib/prisma";
import { user } from "@/lib/auth";
import { Role } from "@/types/user";
import { withResult, fail } from "@/lib/action-result";

const PAGE_SIZE = 30;

export const getWhatsAppMessages = withResult(
  async (opts: {
    academyId?: number | null;
    status?: string | null;
    page?: number;
    pageSize?: number;
  }) => {
    const currentUser = await user();
    if (!currentUser) return fail("غير مصرح");

    let academyId = opts.academyId ?? null;
    if (currentUser.role !== Role.SuperAdmin) {
      if (!currentUser.academyId) return fail("غير مصرح");
      academyId = currentUser.academyId;
    }

    const where: {
      academyId?: number;
      status?: string;
    } = {};
    if (academyId) where.academyId = academyId;
    if (opts.status && opts.status !== "all") where.status = opts.status;

    const page = Math.max(1, opts.page ?? 1);
    const pageSize = Math.min(100, opts.pageSize ?? PAGE_SIZE);

    const [total, messages] = await Promise.all([
      db.whatsAppMessage.count({ where }),
      db.whatsAppMessage.findMany({
        where,
        orderBy: { sentAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          lead: { select: { id: true, fullName: true, phone: true } },
          ...(currentUser.role === Role.SuperAdmin
            ? { academy: { select: { id: true, name: true } } }
            : {}),
        },
      }),
    ]);

    return {
      messages: messages.map((m) => ({
        id: m.id,
        academyId: m.academyId,
        academyName:
          "academy" in m && m.academy ? m.academy.name : null,
        leadId: m.leadId,
        leadName: m.lead?.fullName ?? null,
        leadPhone: m.lead?.phone ?? null,
        remoteJid: m.remoteJid,
        type: m.type,
        content: m.content,
        status: m.status,
        sentAt: m.sentAt.toISOString(),
        deliveredAt: m.deliveredAt?.toISOString() ?? null,
        readAt: m.readAt?.toISOString() ?? null,
        errorMessage: m.errorMessage,
      })),
      total,
      page,
      pageSize,
    };
  },
);

export const getWhatsAppMessageStats = withResult(async (academyId?: number) => {
  const currentUser = await user();
  if (!currentUser) return fail("غير مصرح");

  let scope: { academyId?: number } = {};
  if (currentUser.role !== Role.SuperAdmin) {
    if (!currentUser.academyId) return fail("غير مصرح");
    scope = { academyId: currentUser.academyId };
  } else if (academyId) {
    scope = { academyId };
  }

  const [total, sent, delivered, read, failed] = await Promise.all([
    db.whatsAppMessage.count({ where: scope }),
    db.whatsAppMessage.count({ where: { ...scope, status: "sent" } }),
    db.whatsAppMessage.count({ where: { ...scope, status: "delivered" } }),
    db.whatsAppMessage.count({ where: { ...scope, status: "read" } }),
    db.whatsAppMessage.count({ where: { ...scope, status: "failed" } }),
  ]);

  return { total, sent, delivered, read, failed };
});