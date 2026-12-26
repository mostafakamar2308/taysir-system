import dayjs from "@/lib/dayjs";
import db from "@/lib/prisma";
import { fail } from "@/lib/action-result";
import {
  COMPARISON_CATEGORIES,
  PLAN_IDS,
  PRICING_PLANS,
  TRIAL_DURATION_DAYS,
  isPlanId,
  type PlanId,
} from "@/lib/pricing";
import { StudentStatus } from "@/types/student";
import type { Prisma } from "@/generated/prisma/client";

export type AcademySubscriptionState =
  | "trial_active"
  | "trial_expired"
  | "paid_active"
  | "paid_expired"
  | "no_plan";

export interface AcademySubscriptionStatus {
  state: AcademySubscriptionState;
  isTrial: boolean;
  isExpired: boolean;
  isWritable: boolean;
  planId: PlanId | null;
  trialStartedAt: Date | null;
  trialEndsAt: Date | null;
  paidStartDate: Date | null;
  paidEndDate: Date | null;
}

export interface AcademyEntitlements extends AcademySubscriptionStatus {
  tier: PlanId;
  features: ReadonlySet<string>;
  limits: {
    maxStudents: number;
    maxTutors: number;
  };
}

const FEATURE_UPGRADE_ERROR =
  "هذه الميزة غير متاحة في باقتك الحالية. قم بالترقية إلى باقة Complete أو Enterprise.";
const TRIAL_EXPIRED_ERROR =
  "انتهت الفترة التجريبية. الحساب الآن للقراءة فقط. تواصل مع فريق الدعم لتفعيل الاشتراك.";
const PAID_EXPIRED_ERROR =
  "انتهى اشتراك الأكاديمية. الحساب الآن للقراءة فقط. تواصل مع فريق الدعم لتجديد الاشتراك.";
const STUDENT_CAPACITY_ERROR =
  "تم الوصول إلى الحد الأقصى لعدد الطلاب النشطين في خطتك. قم بترقية الخطة أو إيقاف طالب غير نشط.";
const TUTOR_CAPACITY_ERROR =
  "تم الوصول إلى الحد الأقصى لعدد المعلمين النشطين في خطتك. قم بترقية الخطة أو إيقاف معلم غير نشط.";
const PLAN_CAPACITY_ERROR =
  "لا يمكن تطبيق هذه الخطة لأن حدودها أقل من عدد الطلاب أو المعلمين النشطين الحاليين.";

export const ENTITLEMENT_MESSAGES = {
  featureUpgrade: FEATURE_UPGRADE_ERROR,
  trialExpired: TRIAL_EXPIRED_ERROR,
  paidExpired: PAID_EXPIRED_ERROR,
  studentCapacity: STUDENT_CAPACITY_ERROR,
  tutorCapacity: TUTOR_CAPACITY_ERROR,
  planCapacity: PLAN_CAPACITY_ERROR,
} as const;

function buildPlanEntitlements(): Record<
  PlanId,
  { features: ReadonlySet<string> }
> {
  const entries = PLAN_IDS.map((planId) => {
    const features = new Set<string>();
    const config = PRICING_PLANS.find((plan) => plan.id === planId);

    if (config?.includes) {
      for (const inherited of PRICING_PLANS.find(
        (plan) => plan.id === config.includes,
      )?.cardFeatures ?? []) {
        features.add(inherited);
      }
      for (const inherited of PRICING_PLANS.find(
        (plan) => plan.id === config.includes,
      )?.extraFeatures ?? []) {
        features.add(inherited);
      }
      for (const category of COMPARISON_CATEGORIES) {
        for (const feature of category.features) {
          if (feature.id && feature.availability[config.includes!] === "included") {
            features.add(feature.id);
          }
        }
      }
    }

    for (const key of config?.cardFeatures ?? []) features.add(key);
    for (const key of config?.extraFeatures ?? []) features.add(key);

    for (const category of COMPARISON_CATEGORIES) {
      for (const feature of category.features) {
        if (feature.id && feature.availability[planId] === "included") {
          features.add(feature.id);
        }
      }
    }

    return [planId, { features }] as const;
  });

  return Object.fromEntries(entries) as unknown as Record<
    PlanId,
    { features: ReadonlySet<string> }
  >;
}

export const PLAN_ENTITLEMENTS = buildPlanEntitlements() as Record<
  PlanId,
  { readonly features: ReadonlySet<string> }
>;

export const LEGACY_NO_PLAN_TIER: PlanId = "management";

export function resolvePlanTier(plan: {
  name?: string | null;
  tier?: string | null;
} | null): PlanId | null {
  if (!plan) return null;
  if (isPlanId(plan.tier)) return plan.tier;

  const normalized = (plan.name ?? "").trim().toLowerCase();
  if (isPlanId(normalized)) return normalized;

  if (normalized.includes("enterprise") || normalized.includes("مؤسس")) {
    return "enterprise";
  }
  if (
    normalized.includes("complete") ||
    normalized.includes("متكامل") ||
    normalized.includes("شامل")
  ) {
    return "complete";
  }
  if (
    normalized.includes("management") ||
    normalized.includes("إدارة") ||
    normalized.includes("اداره")
  ) {
    return "management";
  }

  return null;
}

export function getComputedTrialEnd(academy: {
  trialStartedAt?: Date | null;
  trialEndsAt?: Date | null;
}): Date | null {
  if (academy.trialStartedAt) {
    return dayjs(academy.trialStartedAt)
      .add(TRIAL_DURATION_DAYS, "day")
      .toDate();
  }
  return academy.trialEndsAt ?? null;
}

export function resolveSubscriptionState(
  academy: {
    isTrial: boolean;
    trialStartedAt: Date | null;
    trialEndsAt: Date | null;
    saasPlanId: number | null;
    saasPlanStartDate: Date | null;
    saasPlanEndDate: Date | null;
  },
  now: Date = new Date(),
): AcademySubscriptionStatus {
  const computedTrialEnd = getComputedTrialEnd(academy);
  const hasPlan = academy.saasPlanId !== null;

  if (academy.isTrial) {
    const active = computedTrialEnd !== null && now.getTime() < computedTrialEnd.getTime();
    return {
      state: active ? "trial_active" : "trial_expired",
      isTrial: true,
      isExpired: !active,
      isWritable: active,
      planId: null,
      trialStartedAt: academy.trialStartedAt,
      trialEndsAt: computedTrialEnd,
      paidStartDate: academy.saasPlanStartDate,
      paidEndDate: academy.saasPlanEndDate,
    };
  }

  if (!hasPlan) {
    return {
      state: "no_plan",
      isTrial: false,
      isExpired: false,
      // Legacy migration grace: unassigned academies keep operating under the
      // management baseline while ops maps them to a plan.
      isWritable: true,
      planId: null,
      trialStartedAt: null,
      trialEndsAt: null,
      paidStartDate: null,
      paidEndDate: null,
    };
  }

  const expired =
    academy.saasPlanEndDate !== null &&
    now.getTime() >= academy.saasPlanEndDate.getTime();

  return {
    state: expired ? "paid_expired" : "paid_active",
    isTrial: false,
    isExpired: expired,
    isWritable: !expired,
    planId: null,
    trialStartedAt: null,
    trialEndsAt: null,
    paidStartDate: academy.saasPlanStartDate,
    paidEndDate: academy.saasPlanEndDate,
  };
}

export function getReadOnlyMessage(
  state: AcademySubscriptionState,
): string | null {
  if (state === "trial_expired") return TRIAL_EXPIRED_ERROR;
  if (state === "paid_expired") return PAID_EXPIRED_ERROR;
  return null;
}

export function isRoleAllowedInExpiredState(
  state: AcademySubscriptionState,
  role: number,
): boolean {
  if (state !== "trial_expired" && state !== "paid_expired") return true;
  // Only the Academy Admin (Role.Admin = 1) and platform SuperAdmin (0) may
  // access an expired academy; SuperAdmin is handled outside tenant actors.
  return role === 1;
}

export async function getAcademyEntitlements(
  academyId: number,
  now: Date = new Date(),
): Promise<AcademyEntitlements> {
  const academy = await db.academy.findUnique({
    where: { id: academyId },
    select: {
      id: true,
      isTrial: true,
      trialStartedAt: true,
      trialEndsAt: true,
      saasPlanId: true,
      saasPlanStartDate: true,
      saasPlanEndDate: true,
      maxStudents: true,
      maxTutors: true,
      saasPlan: {
        select: {
          id: true,
          name: true,
          tier: true,
          maxStudents: true,
          maxTutors: true,
        },
      },
    },
  });

  if (!academy) return fail("الأكاديمية غير موجودة");

  const resolvedPlanTier =
    resolvePlanTier(academy.saasPlan) ?? LEGACY_NO_PLAN_TIER;
  const status = resolveSubscriptionState(academy, now);
  const features = PLAN_ENTITLEMENTS[resolvedPlanTier].features;

  return {
    ...status,
    planId: academy.saasPlan ? resolvedPlanTier : null,
    tier: resolvedPlanTier,
    features,
    limits: {
      maxStudents: academy.maxStudents,
      maxTutors: academy.maxTutors,
    },
  };
}

export async function getAcademySubscriptionState(
  academyId: number,
  now: Date = new Date(),
): Promise<AcademySubscriptionStatus> {
  const entitlements = await getAcademyEntitlements(academyId, now);
  const {
    tier: _tier,
    features: _features,
    limits: _limits,
    ...status
  } = entitlements;
  return status;
}

export async function assertAcademyWritable(
  academyId: number,
  now: Date = new Date(),
): Promise<AcademySubscriptionStatus> {
  const state = await getAcademySubscriptionState(academyId, now);
  if (!state.isWritable) {
    return fail(getReadOnlyMessage(state.state) ?? "الحساب للقراءة فقط");
  }
  return state;
}

export async function assertAcademyFeature(
  academyId: number,
  feature: string,
  now: Date = new Date(),
): Promise<AcademyEntitlements> {
  const entitlements = await getAcademyEntitlements(academyId, now);
  if (!entitlements.features.has(feature)) {
    return fail(FEATURE_UPGRADE_ERROR);
  }
  return entitlements;
}

export async function hasAcademyFeature(
  academyId: number,
  feature: string,
  now: Date = new Date(),
): Promise<boolean> {
  const entitlements = await getAcademyEntitlements(academyId, now);
  return entitlements.features.has(feature);
}

// ── D6 capacity helpers (must be called inside a Prisma transaction) ──

type Tx = Prisma.TransactionClient;

async function lockAcademyRow(tx: Tx, academyId: number) {
  const rows = await tx.$queryRaw<Array<{ id: number }>>`
    SELECT "id" FROM "Academy" WHERE "id" = ${academyId} FOR UPDATE
  `;
  if (rows.length === 0) return fail("الأكاديمية غير موجودة");

  const academy = await tx.academy.findUnique({
    where: { id: academyId },
    select: { maxStudents: true, maxTutors: true },
  });
  if (!academy) return fail("الأكاديمية غير موجودة");
  return academy;
}

export async function countActiveStudents(
  client: Pick<Tx, "student">,
  academyId: number,
): Promise<number> {
  return client.student.count({
    where: {
      academyId,
      status: { in: [StudentStatus.trial, StudentStatus.subscribed] },
    },
  });
}

export async function countActiveTutors(
  client: Pick<Tx, "tutor">,
  academyId: number,
): Promise<number> {
  return client.tutor.count({
    where: { academyId, active: true },
  });
}

export async function assertStudentCapacity(
  tx: Tx,
  academyId: number,
  additionalActive: number = 1,
): Promise<void> {
  if (additionalActive <= 0) return;
  const academy = await lockAcademyRow(tx, academyId);
  const active = await countActiveStudents(tx, academyId);
  if (
    academy.maxStudents <= 0 ||
    active + additionalActive > academy.maxStudents
  ) {
    return fail(STUDENT_CAPACITY_ERROR);
  }
}

export async function assertTutorCapacity(
  tx: Tx,
  academyId: number,
  additionalActive: number = 1,
): Promise<void> {
  if (additionalActive <= 0) return;
  const academy = await lockAcademyRow(tx, academyId);
  const active = await countActiveTutors(tx, academyId);
  if (academy.maxTutors <= 0 || active + additionalActive > academy.maxTutors) {
    return fail(TUTOR_CAPACITY_ERROR);
  }
}

export async function assertPlanLimitsCoverUsage(
  tx: Tx,
  academyId: number,
  limits: { maxStudents: number; maxTutors: number },
): Promise<void> {
  await lockAcademyRow(tx, academyId);
  const [activeStudents, activeTutors] = await Promise.all([
    countActiveStudents(tx, academyId),
    countActiveTutors(tx, academyId),
  ]);
  if (
    limits.maxStudents < activeStudents ||
    limits.maxTutors < activeTutors
  ) {
    return fail(PLAN_CAPACITY_ERROR);
  }
}
