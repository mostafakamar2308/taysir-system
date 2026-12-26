import db from "@/lib/prisma";
import TutorsViewer from "@/components/dashboard/tutors/viewer";
import { user } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Role } from "@/types/user";
import { dayLabels } from "@/lib/enums";

const TutorsPage = async () => {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.Admin || !currentUser.academyId) {
    redirect("/login");
  }

  const tutors = await db.tutor.findMany({
    where: {
      academyId: currentUser.academyId,
    },
    include: {
      user: {
        select: { name: true, email: true, phone: true, timezone: true },
      },
      specialities: true,
      tutorAvailabilities: true,
      currency: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const currencies = await db.currency.findMany({
    where: {},
  });

  const transformed = tutors.map((t) => ({
    id: t.id,
    name: t.user.name ?? "",
    email: t.user.email || "",
    phone: t.user.phone ?? "",
    status: t.active ?? false,
    specialities: t.specialities.map((s) => s.title),
    privatePricePerHour: t.baseHourlyRate,
    groupPricePerHour: t.baseGroupHourlyRate,
    timezone: t.user.timezone,
    createdAt: t.createdAt,
    currency: t.currency.name,
    studentCount: t.baseGroupHourlyRate,
    active: !!t.active,
    bio: t.bio || "",
    qualifications: t.qualifications || "",
    timetable: t.tutorAvailabilities.map((a) => ({
      day: dayLabels[a.dayOfWeek] || a.dayOfWeek.toString(),
      from: a.startTime.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      to: a.endTime.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    })),
    zoomAuthenticated: t.zoomAuthenticated,
  }));

  const specialities = await db.speciality.findMany();

  return (
    <TutorsViewer
      specialities={specialities}
      academyId={currentUser.academyId!}
      currencies={currencies}
      tutors={transformed}
    />
  );
};

export default TutorsPage;
