import db from "@/lib/prisma";
import dayjs from "@/lib/dayjs";
import type { FeatureKey } from "@/lib/features";

const MIXPANEL_SERVER_TOKEN = process.env.NEXT_PUBLIC_MIXPANEL_TOKEN;

export async function trackFeatureInMixpanel(
  academyId: number,
  feature: FeatureKey,
  count: number,
  period: string,
) {
  if (!MIXPANEL_SERVER_TOKEN) return;
  try {
    await fetch("https://api-eu.mixpanel.com/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: `feature:${feature}`,
        properties: {
          token: MIXPANEL_SERVER_TOKEN,
          academyId,
          feature,
          period,
          count,
          time: Math.floor(Date.now() / 1000),
          distinct_id: `academy_${academyId}`,
        },
      }),
    });
  } catch {
    // tracking must never break primary flows
  }
}

export function getCurrentPeriod(): string {
  return dayjs().format("YYYY-MM");
}

export async function trackFeature(
  academyId: number,
  feature: FeatureKey,
  count: number = 1,
) {
  const period = getCurrentPeriod();
  try {
    await db.featureUsage.upsert({
      where: {
        academyId_feature_period: { academyId, feature, period },
      },
      update: { count: { increment: count } },
      create: { academyId, feature, period, count },
    });
  } catch (err) {
    console.error("[featureUsage] track failed", { academyId, feature }, err);
  }

  await trackFeatureInMixpanel(academyId, feature, count, period);
}

export async function getFeatureUsage(academyId: number, period?: string) {
  const p = period || getCurrentPeriod();
  return db.featureUsage.findMany({
    where: { academyId, period: p },
    orderBy: { count: "desc" },
  });
}

export async function getFeatureUsageOverTime(
  academyId: number,
  feature: FeatureKey,
  months: number = 6,
) {
  const periods: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    periods.push(dayjs().subtract(i, "month").format("YYYY-MM"));
  }
  return db.featureUsage.findMany({
    where: { academyId, feature, period: { in: periods } },
    orderBy: { period: "asc" },
  });
}

export async function getGlobalFeatureUsage(period?: string) {
  const p = period || getCurrentPeriod();
  return db.featureUsage.groupBy({
    by: ["feature"],
    where: { period: p },
    _sum: { count: true },
    orderBy: { _sum: { count: "desc" } },
  });
}

export async function getGlobalFeatureUsageOverTime(months: number = 6) {
  const periods: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    periods.push(dayjs().subtract(i, "month").format("YYYY-MM"));
  }
  return db.featureUsage.groupBy({
    by: ["feature", "period"],
    where: { period: { in: periods } },
    _sum: { count: true },
    orderBy: { period: "asc" },
  });
}

export async function getAcademyFeatureUsageRanking(period?: string) {
  const p = period || getCurrentPeriod();
  return db.featureUsage.groupBy({
    by: ["academyId"],
    where: { period: p },
    _sum: { count: true },
    orderBy: { _sum: { count: "desc" } },
  });
}
