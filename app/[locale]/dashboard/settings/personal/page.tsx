import db from "@/lib/prisma";
import { getCurrentActor } from "@/lib/authorization";
import { redirect } from "next/navigation";
import ProfileClient from "@/components/dashboard/settings/personal/viewer";
import { getAcademyEntitlements } from "@/lib/entitlements";
import { Role } from "@/types/user";

export default async function ProfilePage() {
  const actor = await getCurrentActor();
  if (!actor) redirect("/login");

  const user = await db.user.findUnique({
    where: { id: actor.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      timezone: true,
      preferredLanguage: true,
      role: true,
    },
  });

  if (!user) redirect("/login");

  const transformed = {
    ...user,
    name: user.name || "",
    email: user.email || "",
    phone: user.phone || "",
    timezone: user.timezone || "Africa/Cairo",
    preferredLanguage: user.preferredLanguage || "ar",
  };

  const canUsePush =
    actor.role === Role.SuperAdmin
      ? true
      : actor.academyId
        ? (await getAcademyEntitlements(actor.academyId)).features.has(
            "pushNotifications",
          )
        : false;

  return (
    <ProfileClient user={transformed} canUsePushNotifications={canUsePush} />
  );
}
