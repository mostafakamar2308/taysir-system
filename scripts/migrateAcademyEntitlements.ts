/**
 * P0-B migration dry-run/apply for entitlements and capacity.
 *
 * Default is a read-only report. Pass --apply to:
 *  - persist SaasPlan.tier when it can be mapped unambiguously
 *  - sync Academy.maxStudents/maxTutors from its assigned plan only when the
 *    plan limits cover current active usage
 *
 * Legacy policy:
 *  - academies without an assigned plan stay writable under the Management
 *    baseline (`no_plan` grace) until ops assigns a plan
 *  - existing future `saasPlanEndDate` rows remain paid-active (not marked trial)
 *  - invalid/ambiguous plan mappings and over-cap academies are reported, never
 *    silently downgraded or deleted
 *
 * Usage:
 *   pnpm tsx scripts/migrateAcademyEntitlements.ts
 *   pnpm tsx scripts/migrateAcademyEntitlements.ts --apply
 */
import "dotenv/config";
import db from "@/lib/prisma";
import {
  LEGACY_NO_PLAN_TIER,
  PLAN_ENTITLEMENTS,
  resolvePlanTier,
} from "@/lib/entitlements";
import { StudentStatus } from "@/types/student";

async function main() {
  const apply = process.argv.includes("--apply");
  const now = new Date();

  const plans = await db.saasPlan.findMany({
    select: {
      id: true,
      name: true,
      tier: true,
      maxStudents: true,
      maxTutors: true,
    },
    orderBy: { id: "asc" },
  });

  const planMappings = plans.map((plan) => ({
    plan,
    resolvedTier: resolvePlanTier(plan),
    needsTierUpdate: plan.tier === null,
  }));

  const academies = await db.academy.findMany({
    select: {
      id: true,
      name: true,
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
    orderBy: { id: "asc" },
  });

  const [studentGroups, tutorGroups] = await Promise.all([
    db.student.groupBy({
      by: ["academyId"],
      where: {
        status: { in: [StudentStatus.trial, StudentStatus.subscribed] },
      },
      _count: { _all: true },
    }),
    db.tutor.groupBy({
      by: ["academyId"],
      where: { active: true },
      _count: { _all: true },
    }),
  ]);
  const activeStudents = new Map(
    studentGroups.map((row) => [row.academyId, row._count._all]),
  );
  const activeTutors = new Map(
    tutorGroups.map((row) => [row.academyId, row._count._all]),
  );

  const report = academies.map((academy) => {
    const activeStudentCount = activeStudents.get(academy.id) ?? 0;
    const activeTutorCount = activeTutors.get(academy.id) ?? 0;
    const plan = academy.saasPlan;
    const mappedPlanTier = plan ? resolvePlanTier(plan) : null;
    const resolvedTier = mappedPlanTier ?? LEGACY_NO_PLAN_TIER;
    const targetLimits = plan
      ? { maxStudents: plan.maxStudents, maxTutors: plan.maxTutors }
      : null;
    const limitsCoverUsage =
      targetLimits === null ||
      (targetLimits.maxStudents >= activeStudentCount &&
        targetLimits.maxTutors >= activeTutorCount);
    const overCap =
      activeStudentCount > academy.maxStudents ||
      activeTutorCount > academy.maxTutors ||
      academy.maxStudents <= 0 ||
      academy.maxTutors <= 0;
    const needsLimitSync =
      targetLimits !== null &&
      limitsCoverUsage &&
      (targetLimits.maxStudents !== academy.maxStudents ||
        targetLimits.maxTutors !== academy.maxTutors);

    return {
      academyId: academy.id,
      academyName: academy.name,
      planId: academy.saasPlanId,
      planName: plan?.name ?? null,
      mappedPlanTier,
      effectiveTier: resolvedTier,
      featureCount: PLAN_ENTITLEMENTS[resolvedTier].features.size,
      isTrial: academy.isTrial,
      trialEndsAt: academy.trialEndsAt,
      legacyFuturePaidEnd:
        !academy.isTrial &&
        academy.saasPlanEndDate !== null &&
        academy.saasPlanEndDate.getTime() > now.getTime(),
      activeStudents: activeStudentCount,
      activeTutors: activeTutorCount,
      maxStudents: academy.maxStudents,
      maxTutors: academy.maxTutors,
      overCap,
      missingPlanMapping: academy.saasPlanId !== null && mappedPlanTier === null,
      needsLimitSync,
      targetLimits,
    };
  });

  console.log(`Entitlements migration ${apply ? "APPLY" : "DRY-RUN"} @ ${now.toISOString()}`);
  console.log(`\nSaasPlan tier mapping (${planMappings.length} plans):`);
  for (const { plan, resolvedTier, needsTierUpdate } of planMappings) {
    console.log(
      `- #${plan.id} ${plan.name}: stored=${plan.tier ?? "null"} resolved=${resolvedTier ?? "null"}${needsTierUpdate ? " (will update)" : ""}`,
    );
  }

  const legacyNoPlan = report.filter((row) => row.planId === null);
  const ambiguousPlans = report.filter((row) => row.missingPlanMapping);
  const overCap = report.filter((row) => row.overCap);
  const trialRows = report.filter((row) => row.isTrial);
  const legacyFuturePaid = report.filter((row) => row.legacyFuturePaidEnd);
  const limitSyncs = report.filter((row) => row.needsLimitSync);

  console.log(`\nAcademies (${report.length}):`);
  console.log(`- legacy no_plan grace (Management baseline): ${legacyNoPlan.length}`);
  for (const row of legacyNoPlan) {
    console.log(
      `  #${row.academyId} ${row.academyName} active=${row.activeStudents}/${row.activeTutors} caps=${row.maxStudents}/${row.maxTutors}${row.overCap ? " OVER_CAP" : ""}`,
    );
  }
  console.log(`- ambiguous/unmapped plans: ${ambiguousPlans.length}`);
  for (const row of ambiguousPlans) {
    console.log(
      `  #${row.academyId} ${row.academyName} plan=${row.planName ?? "?"} tier=${row.mappedPlanTier ?? "null"}`,
    );
  }
  console.log(`- over-cap or zero-cap (fail-closed): ${overCap.length}`);
  for (const row of overCap) {
    console.log(
      `  #${row.academyId} ${row.academyName} active=${row.activeStudents}/${row.activeTutors} caps=${row.maxStudents}/${row.maxTutors}`,
    );
  }
  console.log(`- persisted trials: ${trialRows.length}`);
  for (const row of trialRows) {
    console.log(
      `  #${row.academyId} ${row.academyName} ends=${row.trialEndsAt?.toISOString() ?? "computed-from-start"}`,
    );
  }
  console.log(`- legacy future paid end dates (left paid-active): ${legacyFuturePaid.length}`);
  console.log(`- academies whose caps can sync safely from plan: ${limitSyncs.length}`);

  if (!apply) {
    console.log("\nDry-run complete. Re-run with --apply to persist safe plan tiers and cap syncs.");
    return;
  }

  let updatedPlans = 0;
  for (const { plan, resolvedTier, needsTierUpdate } of planMappings) {
    if (!resolvedTier || !needsTierUpdate) continue;
    await db.saasPlan.update({
      where: { id: plan.id },
      data: { tier: resolvedTier },
    });
    updatedPlans += 1;
  }

  let updatedAcademies = 0;
  for (const row of limitSyncs) {
    if (!row.targetLimits) continue;
    await db.academy.update({
      where: { id: row.academyId },
      data: {
        maxStudents: row.targetLimits.maxStudents,
        maxTutors: row.targetLimits.maxTutors,
      },
    });
    updatedAcademies += 1;
  }

  console.log(
    `\nApplied: updated ${updatedPlans} plan tiers and ${updatedAcademies} academy caps. Review over-cap/unmapped rows manually.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
