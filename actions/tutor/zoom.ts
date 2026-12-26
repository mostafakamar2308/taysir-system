"use server";

import db from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { withResult, fail } from "@/lib/action-result";
import { requireWritableTutor } from "@/lib/authorization";

export const setZoomLink = withResult(async (formData: FormData) => {
  const actor = await requireWritableTutor();

  const zoomUrl = formData.get("zoomUrl") as string;

  if (!zoomUrl || !zoomUrl.startsWith("https://")) {
    return fail("يرجى إدخال رابط Zoom صحيح يبدأ بـ https://");
  }

  await db.tutor.update({
    where: { id: actor.tutorId },
    data: {
      zoomUrl,
      zoomAuthenticated: true,
    },
  });

  revalidatePath("/ar/dashboard/tutor/zoom");
});

export const unlinkZoom = withResult(async () => {
  const actor = await requireWritableTutor();

  await db.tutor.update({
    where: { id: actor.tutorId },
    data: {
      zoomAuthenticated: false,
      zoomAccessToken: null,
      zoomRefreshToken: null,
      zoomTokenExpiry: null,
      zoomUserId: null,
      zoomUrl: null,
    },
  });

  revalidatePath("/ar/dashboard/tutor/zoom");
});
