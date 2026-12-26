import db from "@/lib/prisma";
import { fail } from "@/lib/action-result";
import {
  getTokenFromCookie,
  removeTokenCookie,
  verifyToken,
} from "@/lib/jwt";
import {
  assertAcademyFeature,
  assertAcademyWritable,
  getAcademyEntitlements,
  isRoleAllowedInExpiredState,
} from "@/lib/entitlements";
import { Role } from "@/types/user";

export interface Actor {
  id: number;
  email: string | null;
  name: string | null;
  role: Role;
  academyId: number | null;
  adminId: number | null;
  supervisorId: number | null;
  tutorId: number | null;
  studentId: number | null;
}

type AcademyRole = Role.Admin | Role.Supervisor | Role.Tutor | Role.Student;

type ActorWithAcademy = Actor & { academyId: number };

async function loadActor(
  userId: number,
  tokenRole: number,
): Promise<Actor | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      admin: { select: { id: true, academyId: true } },
      supervisor: { select: { id: true, academyId: true } },
      tutor: { select: { id: true, academyId: true } },
      student: { select: { id: true, academyId: true } },
    },
  });

  if (!user || user.role !== tokenRole) return null;

  const role = user.role as Role;
  let academyId: number | null = null;
  if (user.admin) academyId = user.admin.academyId;
  else if (user.supervisor) academyId = user.supervisor.academyId;
  else if (user.tutor) academyId = user.tutor.academyId;
  else if (user.student) academyId = user.student.academyId;

  if (academyId !== null && role !== Role.SuperAdmin) {
    try {
      const entitlements = await getAcademyEntitlements(academyId);
      if (!isRoleAllowedInExpiredState(entitlements.state, role)) return null;
      if (role === Role.Student && !entitlements.features.has("studentPortal")) {
        return null;
      }
    } catch {
      return null;
    }
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role,
    academyId,
    adminId: user.admin?.id ?? null,
    supervisorId: user.supervisor?.id ?? null,
    tutorId: user.tutor?.id ?? null,
    studentId: user.student?.id ?? null,
  };
}

export async function getCurrentActor(): Promise<Actor | null> {
  const token = await getTokenFromCookie();
  if (!token) return null;

  const payload = verifyToken(token);
  if (!payload) {
    await removeTokenCookie();
    return null;
  }

  return loadActor(payload.id, payload.role);
}

export async function requireAuthenticated(): Promise<Actor> {
  const actor = await getCurrentActor();
  if (!actor) return fail("غير مصرح");
  return actor;
}

export async function requireRole(...roles: Role[]): Promise<Actor> {
  const actor = await requireAuthenticated();
  if (!roles.includes(actor.role)) return fail("غير مصرح");
  return actor;
}

export async function requireAdmin(): Promise<ActorWithAcademy> {
  const actor = await requireRole(Role.Admin);
  if (!actor.academyId) return fail("غير مصرح");
  return actor as ActorWithAcademy;
}

export async function requireSuperAdmin(): Promise<Actor> {
  return requireRole(Role.SuperAdmin);
}

export async function assertActorAcademyWritable(actor: Actor): Promise<number> {
  if (!actor.academyId || actor.role === Role.SuperAdmin) {
    return fail("غير مصرح");
  }
  await assertAcademyWritable(actor.academyId);
  return actor.academyId;
}

export async function assertActorFeature(
  actor: Actor,
  ...features: string[]
): Promise<void> {
  if (actor.role === Role.SuperAdmin) return;
  if (!actor.academyId) return fail("غير مصرح");
  for (const feature of features) {
    await assertAcademyFeature(actor.academyId, feature);
  }
}

export async function requireWritableAdmin(): Promise<ActorWithAcademy> {
  const actor = await requireAdmin();
  await assertAcademyWritable(actor.academyId);
  return actor;
}

export async function requireWritableAuthenticated(): Promise<Actor> {
  const actor = await requireAuthenticated();
  if (actor.role !== Role.SuperAdmin) {
    if (!actor.academyId) return fail("غير مصرح");
    await assertAcademyWritable(actor.academyId);
  }
  return actor;
}

export async function requireWritableRole(...roles: Role[]): Promise<Actor> {
  const actor = await requireRole(...roles);
  if (actor.role !== Role.SuperAdmin) {
    if (!actor.academyId) return fail("غير مصرح");
    await assertAcademyWritable(actor.academyId);
  }
  return actor;
}

export async function requireAcademyMember(): Promise<ActorWithAcademy> {
  const actor = await requireAuthenticated();
  if (actor.role === Role.SuperAdmin || !actor.academyId) {
    return fail("غير مصرح");
  }
  return actor as ActorWithAcademy;
}

export async function requireAcademyStaff(
  options: { includeTutors?: boolean } = {},
): Promise<ActorWithAcademy> {
  const includeTutors = options.includeTutors ?? true;
  const roles: Role[] = [Role.Admin, Role.Supervisor];
  if (includeTutors) roles.push(Role.Tutor);

  const actor = await requireRole(...roles);
  if (!actor.academyId) return fail("غير مصرح");
  return actor as ActorWithAcademy;
}

export async function requireAdminOrSupervisor(): Promise<ActorWithAcademy> {
  const actor = await requireRole(Role.Admin, Role.Supervisor);
  if (!actor.academyId) return fail("غير مصرح");
  return actor as ActorWithAcademy;
}

export async function requireTutor(): Promise<ActorWithAcademy & { tutorId: number }> {
  const actor = await requireRole(Role.Tutor);
  if (!actor.academyId || !actor.tutorId) return fail("غير مصرح");
  return actor as ActorWithAcademy & { tutorId: number };
}

export async function requireStudent(): Promise<ActorWithAcademy & { studentId: number }> {
  const actor = await requireRole(Role.Student);
  if (!actor.academyId || !actor.studentId) return fail("غير مصرح");
  return actor as ActorWithAcademy & { studentId: number };
}


export async function requireWritableTutor(): Promise<
  ActorWithAcademy & { tutorId: number }
> {
  const actor = await requireTutor();
  await assertAcademyWritable(actor.academyId);
  return actor;
}

export async function requireWritableStudent(): Promise<
  ActorWithAcademy & { studentId: number }
> {
  const actor = await requireStudent();
  await assertAcademyWritable(actor.academyId);
  return actor;
}

export function assertAcademyAccess(actor: Actor, academyId: number): number {
  if (!actor.academyId || actor.academyId !== academyId) {
    return fail("غير مصرح");
  }
  return actor.academyId;
}

export async function assertStudentInAcademy(
  studentId: number,
  academyId: number,
) {
  const student = await db.student.findUnique({
    where: { id: studentId },
    select: {
      id: true,
      academyId: true,
      userId: true,
      status: true,
      currencyId: true,
    },
  });
  if (!student || student.academyId !== academyId) {
    return fail("الطالب غير موجود");
  }
  return student;
}

export async function assertTutorInAcademy(tutorId: number, academyId: number) {
  const tutor = await db.tutor.findUnique({
    where: { id: tutorId },
    select: { id: true, academyId: true, userId: true, currencyId: true },
  });
  if (!tutor || tutor.academyId !== academyId) {
    return fail("المعلم غير موجود");
  }
  return tutor;
}

export async function assertGroupInAcademy(groupId: number, academyId: number) {
  const group = await db.group.findUnique({
    where: { id: groupId },
    select: { id: true, academyId: true, currentTutorId: true },
  });
  if (!group || group.academyId !== academyId) {
    return fail("المجموعة غير موجودة");
  }
  return group;
}

export async function assertSessionInAcademy(
  sessionId: number,
  academyId: number,
) {
  const session = await db.session.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      academyId: true,
      groupId: true,
      tutorId: true,
      supervisorId: true,
      startTime: true,
      durationMinutes: true,
      cancelledBy: true,
    },
  });
  if (!session || session.academyId !== academyId) {
    return fail("الحصة غير موجودة");
  }
  return session;
}

export async function assertSupervisorInAcademy(
  supervisorId: number,
  academyId: number,
) {
  const supervisor = await db.supervisor.findUnique({
    where: { id: supervisorId },
    select: { id: true, academyId: true, active: true },
  });
  if (!supervisor || supervisor.academyId !== academyId) {
    return fail("المشرف غير موجود");
  }
  return supervisor;
}

export async function assertPlanInAcademy(planId: number, academyId: number) {
  const plan = await db.plan.findUnique({
    where: { id: planId },
    select: {
      id: true,
      title: true,
      sessionCount: true,
      price: true,
      billingPeriod: true,
      academyId: true,
      currencyId: true,
    },
  });
  if (!plan || plan.academyId !== academyId) {
    return fail("الباقة غير موجودة");
  }
  return plan;
}

export async function assertExpenseInAcademy(
  expenseId: number,
  academyId: number,
) {
  const expense = await db.expense.findUnique({
    where: { id: expenseId },
    select: { id: true, academyId: true, tutorId: true },
  });
  if (!expense || expense.academyId !== academyId) {
    return fail("المصروف غير موجود");
  }
  return expense;
}

export async function assertRevenueInAcademy(
  revenueId: number,
  academyId: number,
) {
  const revenue = await db.revenue.findUnique({
    where: { id: revenueId },
    select: { id: true, academyId: true, studentId: true },
  });
  if (!revenue || revenue.academyId !== academyId) {
    return fail("الإيراد غير موجود");
  }
  return revenue;
}

export function isAdminRole(role: number): boolean {
  return role === Role.Admin;
}

export function isStaffRole(role: number): boolean {
  return role === Role.Admin || role === Role.Supervisor || role === Role.Tutor;
}

export type { AcademyRole, ActorWithAcademy };
