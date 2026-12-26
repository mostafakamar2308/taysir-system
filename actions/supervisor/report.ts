"use server";

import db from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import {
  assertSupervisorCanAccessSession,
  requireWritableSupervisor,
} from "@/lib/supervisor";
import { withResult, fail } from "@/lib/action-result";
import { trackFeature } from "@/lib/featureUsage";

export const upsertSessionReportBySupervisor = withResult(async (
  participantId: number,
  data: {
    rating?: number;
    outcomes?: string | null;
    strengths?: string | null;
    weaknesses?: string | null;
    nextGoals?: string | null;
    comments?: string | null;
  },
) => {
    const supervisor = await requireWritableSupervisor();

    const participant = await db.sessionParticipant.findUnique({
      where: { id: participantId },
      include: {
        session: {
          select: {
            academyId: true,
            supervisorId: true,
            tutor: { select: { defaultSupervisorId: true } },
          },
        },
      },
    });
    if (!participant) return fail("المشارك غير موجود");
    await assertSupervisorCanAccessSession(supervisor.id, participant.session);

    await db.sessionReport.upsert({
      where: { participantId },
      update: data,
      create: { participantId, ...data },
    });

    revalidatePath("/ar/dashboard/supervisor/sessions");
    revalidatePath("/ar/dashboard/supervisor");
    revalidatePath("/ar/dashboard/supervisor/reports");
    await trackFeature(participant.session.academyId, "report_submitted", 1);
});
