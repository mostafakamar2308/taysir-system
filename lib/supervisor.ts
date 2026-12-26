import db from "@/lib/prisma";
import {
  assertActorFeature,
  getCurrentActor,
  requireWritableRole,
} from "@/lib/authorization";
import { fail } from "@/lib/action-result";
import { Role } from "@/types/user";

export async function getCurrentSupervisor() {
  const actor = await getCurrentActor();
  if (!actor || actor.role !== Role.Supervisor || !actor.academyId) return null;
  return db.supervisor.findFirst({
    where: { userId: actor.id, academyId: actor.academyId },
  });
}

// Prisma `OR` clause that matches any session this supervisor is responsible for:
// sessions explicitly assigned to them, or sessions of tutors under their supervision.
export function supervisorSessionScope(supervisorId: number) {
  return [
    { supervisorId },
    { tutor: { defaultSupervisorId: supervisorId } },
  ] as const;
}

// Verifies a supervisor may act on the given session's scope.
export async function assertSupervisorCanAccessSession(
  supervisorId: number,
  session: {
    academyId?: number;
    supervisorId: number | null;
    tutor: { defaultSupervisorId: number | null };
  },
) {
  const supervisor = await db.supervisor.findUnique({
    where: { id: supervisorId },
    select: { academyId: true },
  });
  if (
    !supervisor ||
    (session.academyId !== undefined &&
      session.academyId !== supervisor.academyId)
  ) {
    throw new Error("غير مصرح للوصول إلى هذه الحصة");
  }
  if (session.supervisorId !== supervisorId) {
    if (session.tutor.defaultSupervisorId !== supervisorId) {
      throw new Error("غير مصرح للوصول إلى هذه الحصة");
    }
  }
}

export async function requireWritableSupervisor() {
  const actor = await requireWritableRole(Role.Supervisor);
  await assertActorFeature(actor, "supervisorManagement");
  const supervisor = await db.supervisor.findFirst({
    where: { userId: actor.id, academyId: actor.academyId! },
  });
  if (!supervisor) return fail("غير مصرح");
  return supervisor;
}
