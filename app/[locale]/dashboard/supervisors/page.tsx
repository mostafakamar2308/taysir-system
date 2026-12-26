import db from "@/lib/prisma";
import SupervisorsViewer from "@/components/dashboard/supervisors/viewer";
import { user } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Role } from "@/types/user";
import { getAcademyEntitlements } from "@/lib/entitlements";

const SupervisorsPage = async () => {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.Admin || !currentUser.academyId) {
    redirect("/login");
  }

  const entitlements = await getAcademyEntitlements(currentUser.academyId);
  if (!entitlements.features.has("supervisorManagement")) {
    return (
      <div className="p-6 text-center text-muted-foreground">
        إدارة المشرفين متاحة في باقة Complete أو Enterprise. قم بالترقية
        لاستخدام هذه الميزة.
      </div>
    );
  }

  const supervisors = await db.supervisor.findMany({
    where: {
      academyId: currentUser.academyId,
    },
    include: {
      user: {
        select: { name: true, email: true, phone: true, timezone: true },
      },
      defaultForTutors: {
        select: { id: true, user: { select: { name: true } }, active: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const tutors = await db.tutor.findMany({
    where: {
      academyId: currentUser.academyId,
    },
    include: {
      user: { select: { name: true, email: true } },
      defaultSupervisor: { select: { id: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const transformed = supervisors.map((s) => ({
    id: s.id,
    name: s.user.name ?? "",
    email: s.user.email || "",
    phone: s.user.phone ?? "",
    timezone: s.user.timezone,
    active: s.active,
    createdAt: s.createdAt,
    tutors: s.defaultForTutors.map((t) => ({
      id: t.id,
      name: t.user.name ?? "",
      active: !!t.active,
    })),
  }));

  const transformedTutors = tutors.map((t) => ({
    id: t.id,
    name: t.user.name ?? "",
    email: t.user.email || "",
    active: !!t.active,
    supervisorId: t.defaultSupervisor?.id ?? null,
  }));

  return (
    <SupervisorsViewer
      supervisors={transformed}
      tutors={transformedTutors}
      academyId={currentUser.academyId!}
    />
  );
};

export default SupervisorsPage;
