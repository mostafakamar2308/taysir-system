import db from "@/lib/prisma";
import { user } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Role } from "@/types/user";
import {
  getGlobalFeatureUsage,
  getGlobalFeatureUsageOverTime,
  getAcademyFeatureUsageRanking,
} from "@/lib/featureUsage";
import FeatureUsageClient from "@/components/dashboard/admin/usage/viewer";

export default async function FeatureUsagePage() {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.SuperAdmin) {
    redirect("/login");
  }

  const [globalUsage, overTime, ranking, academies, whatsappStats] =
    await Promise.all([
      getGlobalFeatureUsage(),
      getGlobalFeatureUsageOverTime(6),
      getAcademyFeatureUsageRanking(),
      db.academy.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      db.whatsAppMessage.count({
        where: {
          sentAt: {
            gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
          },
        },
      }),
    ]);

  return (
    <FeatureUsageClient
      globalUsage={globalUsage.map((g) => ({
        feature: g.feature,
        total: g._sum.count ?? 0,
      }))}
      overTime={overTime.map((g) => ({
        feature: g.feature,
        period: g.period,
        total: g._sum.count ?? 0,
      }))}
      ranking={ranking.map((r) => ({
        academyId: r.academyId,
        total: r._sum.count ?? 0,
        academyName:
          academies.find((a) => a.id === r.academyId)?.name ?? `#${r.academyId}`,
      }))}
      whatsappThisMonth={whatsappStats}
    />
  );
}