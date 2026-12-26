"use server";

import db from "@/lib/prisma";
import bcrypt from "bcrypt";
import { signToken, setTokenCookie, removeTokenCookie } from "@/lib/jwt";
import { redirect } from "next/navigation";
import { withResult, fail } from "@/lib/action-result";
import {
  ENTITLEMENT_MESSAGES,
  getAcademyEntitlements,
  getReadOnlyMessage,
  isRoleAllowedInExpiredState,
} from "@/lib/entitlements";
import { Role } from "@/types/user";

export const login = withResult(async (formData: FormData) => {
  const identifier = ((formData.get("email") as string) || "").trim();
  const password = formData.get("password") as string;

  if (!identifier || !password) {
    return fail("يرجى إدخال البريد الإلكتروني أو اسم المستخدم وكلمة المرور");
  }

  const user = await db.user.findFirst({
    where: {
      OR: [
        { username: identifier.toLowerCase() },
        { email: identifier },
      ],
    },
    include: {
      admin: { include: { academy: true } },
      supervisor: true,
      tutor: true,
      student: true,
    },
  });

  if (!user) {
    return fail("البريد الإلكتروني أو اسم المستخدم غير صحيح");
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    return fail("كلمة المرور غير صحيحة");
  }

  // Determine academyId if applicable
  let academyId: number | undefined;
  let tutorId: number | undefined;
  let studentId: number | undefined;
  if (user.admin) academyId = user.admin.academyId;
  else if (user.supervisor) academyId = user.supervisor.academyId;
  else if (user.tutor) {
    academyId = user.tutor.academyId;
    tutorId = user.tutor.id;
  } else if (user.role === Role.Student) {
    academyId = user.student?.academyId;
    studentId = user.student?.id;
  }

  if (user.role !== Role.SuperAdmin && academyId) {
    const entitlements = await getAcademyEntitlements(academyId);
    if (!isRoleAllowedInExpiredState(entitlements.state, user.role)) {
      return fail(
        getReadOnlyMessage(entitlements.state) ??
          "الحساب للقراءة فقط. تواصل مع فريق الدعم.",
      );
    }
    if (
      user.role === Role.Student &&
      !entitlements.features.has("studentPortal")
    ) {
      return fail(ENTITLEMENT_MESSAGES.featureUpgrade);
    }
  }

  const payload = {
    id: user.id,
    email: user.email || "",
    name: user.name || "",
    role: user.role,
    academyId,
    tutorId,
    studentId,
  };

  const token = signToken(payload);
  await setTokenCookie(token);

  if (user.role === Role.SuperAdmin) {
    redirect("/ar/dashboard/admin/academies");
  } else if (user.role === Role.Admin) {
    redirect("/ar/dashboard");
  } else if (user.role === Role.Supervisor) {
    redirect("/ar/dashboard/supervisor");
  } else if (user.role === Role.Tutor) {
    redirect("/ar/dashboard/tutor");
  } else {
    redirect("/ar/dashboard/student");
  }
});

export async function logout() {
  await removeTokenCookie();
  redirect("/login");
}
