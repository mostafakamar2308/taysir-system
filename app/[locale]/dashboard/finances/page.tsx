import db from "@/lib/prisma";
import FinancesClient from "@/components/dashboard/finances/viewer";
import { user } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Role } from "@/types/user";
import { getAcademyEntitlements } from "@/lib/entitlements";

export default async function FinancesPage() {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.Admin || !currentUser.academyId)
    redirect("/login");
  const { academyId } = currentUser;

  const [
    academy,
    students,
    tutors,
    plans,
    currencies,
    costCenters,
    entitlements,
  ] = await Promise.all([
      db.academy.findUnique({
        where: { id: academyId },
        include: { defaultCurrency: true },
      }),
      db.student.findMany({
        where: { academyId },
        select: { id: true, user: { select: { name: true } } },
      }),
      db.tutor.findMany({
        where: { academyId },
        include: { user: { select: { name: true } } },
      }),
      db.plan.findMany({
        where: { academyId },
      }),
      db.currency.findMany(),
      db.costCenter.findMany(),
      getAcademyEntitlements(academyId),
    ]);

  if (!academy || !academy.defaultCurrency) {
    throw new Error("Academy default currency not set");
  }
  const defaultCurrency = academy.defaultCurrency;

  const studentOptions = students.map((t) => ({
    id: t.id,
    name: t.user.name ?? "",
  }));
  const tutorOptions = tutors.map((t) => ({
    id: t.id,
    name: t.user.name ?? "",
  }));

  return (
    <FinancesClient
      academyId={academyId}
      students={studentOptions}
      tutors={tutorOptions}
      plans={plans}
      currencies={currencies}
      costCenters={costCenters}
      features={[...entitlements.features]}
      defaultCurrency={{
        code: defaultCurrency.code,
        symbol: defaultCurrency.symbol,
        name: defaultCurrency.name,
      }}
    />
  );
}
