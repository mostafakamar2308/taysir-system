"use server";

import db from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { Role } from "@/types/user";
import { uploadFile } from "@/lib/uploadFile";
import { unlink } from "fs/promises";
import { withResult, fail } from "@/lib/action-result";
import { sendSingleMessage } from "./tutor/sendMessage";
import {
  assertActorFeature,
  requireWritableAuthenticated,
  requireWritableStudent,
} from "@/lib/authorization";

// ─── Student uploads solution ───────────────────────────────
export const uploadSolution = withResult(
  async (
    participantId: number,
    formData: FormData,
  ) => {
    const currentUser = await requireWritableStudent();
    await assertActorFeature(currentUser, "homework");

    const participant = await db.sessionParticipant.findUnique({
      where: { id: participantId },
      include: {
        student: {
          include: { user: true },
        },
        session: {
          include: {
            assignment: true,
            tutor: { select: { user: { select: { phone: true } } } },
          },
        },
      },
    });

    if (!participant) return fail("المشاركة غير موجودة");
    if (
      participant.studentId !== currentUser.studentId ||
      participant.session.academyId !== currentUser.academyId
    ) {
      return fail("غير مصرح لك برفع حل لهذه الحصة");
    }

    if (!participant.session.assignment)
      return fail("لا يوجد واجب لهذه الحصة");

    // Check if solution already exists
    const existing = await db.homeworkSolution.findUnique({
      where: {
        assignmentId_participantId: {
          assignmentId: participant.session.assignment.id,
          participantId,
        },
      },
    });
    if (existing)
      return fail("لقد قمت برفع حل مسبقاً. احذفه أولاً أو عدّله.");

    const file = formData.get("file") as File;
    if (!file) return fail("الملف مطلوب");

    const upload = await uploadFile(file, "solutions");

    const solution = await db.homeworkSolution.create({
      data: {
        assignmentId: participant.session.assignment.id,
        participantId,
        filePath: upload.filePath,
        originalFileName: upload.originalFileName,
        fileSize: upload.fileSize,
        mimeType: upload.mimeType,
      },
    });

    if (participant.session.tutor?.user?.phone) {
      const studentName = participant.student.user.name ?? "طالب";
      const assignmentTitle = participant.session.assignment?.title || "الواجب";
      const message = `السلام عليكم، قام الطالب ${studentName} برفع حل لواجب "${assignmentTitle}". يرجى المراجعة.`;
      try {
        await sendSingleMessage(participant.session.tutor.user.phone, message);
      } catch (e) {
        console.error("Failed to notify tutor about solution upload:", e);
      }
    }

    revalidatePath(`/ar/dashboard/students/${participant.studentId}`);
    return solution;
  },
);


// ─── Delete solution (student or tutor) ────────────────────
export const deleteSolution = withResult(async (solutionId: number) => {
  const currentUser = await requireWritableAuthenticated();
  if (!currentUser.academyId) return fail("غير مصرح");
  await assertActorFeature(currentUser, "homework");

  const solution = await db.homeworkSolution.findUnique({
    where: { id: solutionId },
    include: {
      participant: { select: { studentId: true } },
      assignment: {
        include: {
          session: {
            select: { tutorId: true, academyId: true },
          },
        },
      },
    },
  });

  if (!solution) return fail("الحل غير موجود");
  if (solution.assignment.session.academyId !== currentUser.academyId) {
    return fail("غير مصرح");
  }

  const isOwner = currentUser.studentId === solution.participant.studentId;
  const isTutor = currentUser.tutorId === solution.assignment.session.tutorId;
  const isAdmin = currentUser.role === Role.Admin;

  if (!isOwner && !isTutor && !isAdmin) return fail("غير مصرح");

  // Delete file
  try {
    await unlink(solution.filePath);
  } catch (e) {
    console.error("File delete error:", e);
  }

  await db.homeworkSolution.delete({ where: { id: solutionId } });

  revalidatePath("/ar/dashboard");
});
