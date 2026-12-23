import { NextRequest, NextResponse } from "next/server";
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { Readable } from "stream";
import db from "@/lib/prisma";
import { user } from "@/lib/auth";
import { Role } from "@/types/user";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ type: string; id: string }> },
) {
  // 1. Authenticate
  const currentUser = await user();
  if (!currentUser) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  const { type, id } = await params;

  let filePath = "";
  let originalName = "";

  // 2. Fetch file metadata and check authorisation
  if (type === "assignment") {
    const assignment = await db.assignment.findUnique({
      where: { id: parseInt(id) },
      select: {
        filePath: true,
        originalFileName: true,
        session: {
          select: {
            academyId: true,
            tutorId: true,
            participants: { select: { studentId: true } },
          },
        },
      },
    });

    if (!assignment) {
      return NextResponse.json({ error: "الواجب غير موجود" }, { status: 404 });
    }

    const isAdmin = currentUser.role === Role.Admin;
    const isTutor = currentUser.tutorId === assignment.session.tutorId;
    const isParticipant = assignment.session.participants.some(
      (p) => p.studentId === currentUser.studentId,
    );

    if (!isAdmin && !isTutor && !isParticipant) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    // Academy scope applies to staff roles only; a participating student is
    // already tied to the session regardless of the token's academyId.
    if (
      (isAdmin || isTutor) &&
      assignment.session.academyId !== currentUser.academyId
    ) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    filePath = assignment.filePath;
    originalName = assignment.originalFileName;
  } else if (type === "solution") {
    const solution = await db.homeworkSolution.findUnique({
      where: { id: parseInt(id) },
      select: {
        filePath: true,
        originalFileName: true,
        assignment: {
          select: {
            session: {
              select: {
                tutorId: true,
                academyId: true,
                participants: { select: { studentId: true } },
              },
            },
          },
        },
      },
    });

    if (!solution) {
      return NextResponse.json({ error: "الحل غير موجود" }, { status: 404 });
    }

    const isAdmin = currentUser.role === Role.Admin;
    const isTutor = currentUser.tutorId === solution.assignment.session.tutorId;
    const isOwner = solution.assignment.session.participants.some(
      (p) => p.studentId === currentUser.studentId,
    );

    if (!isAdmin && !isTutor && !isOwner) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    if (
      (isAdmin || isTutor) &&
      solution.assignment.session.academyId !== currentUser.academyId
    ) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    filePath = solution.filePath;
    originalName = solution.originalFileName;
  } else if (type === "student-report") {
    const report = await db.studentReport.findUnique({
      where: { id: parseInt(id) },
      select: {
        filePath: true,
        originalFileName: true,
        student: {
          select: {
            id: true,
            academyId: true,
            userId: true,
          },
        },
      },
    });

    if (!report) {
      return NextResponse.json(
        { error: "التقرير غير موجود" },
        { status: 404 },
      );
    }

    if (!report.filePath) {
      return NextResponse.json(
        { error: "لا يوجد ملف مرفق في هذا التقرير" },
        { status: 404 },
      );
    }

    const isAdmin = currentUser.role === Role.Admin;
    const isSameStudent =
      currentUser.studentId != null &&
      report.student.userId === currentUser.id;
    const supervisor = await db.supervisor.findFirst({
      where: { userId: currentUser.id },
      select: { academyId: true },
    });
    const isAcademySupervisor =
      !!supervisor && supervisor.academyId === report.student.academyId;
    const tutorMember =
      currentUser.tutorId != null
        ? await db.groupStudent.findFirst({
            where: {
              studentId: report.student.id,
              group: { currentTutorId: currentUser.tutorId },
            },
            select: { id: true },
          })
        : null;
    const isTutorOfStudent = !!tutorMember;

    if (!isAdmin && !isAcademySupervisor && !isTutorOfStudent && !isSameStudent) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    // Academy scope applies to staff roles only; the report's own student is
    // entitled to download regardless of the token's academyId.
    if (
      (isAdmin || isTutorOfStudent) &&
      report.student.academyId !== currentUser.academyId
    ) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    filePath = report.filePath!;
    originalName = report.originalFileName!;
  } else {
    return NextResponse.json(
      { error: "نوع غير صالح (assignment أو solution)" },
      { status: 400 },
    );
  }

  // 3. Stream the file
  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) {
      return NextResponse.json(
        { error: "الملف غير موجود على الخادم" },
        { status: 404 },
      );
    }
    const stream = Readable.toWeb(createReadStream(filePath));
    return new NextResponse(stream as unknown as ReadableStream, {
      headers: {
        "Content-Disposition": `attachment; filename="${encodeURIComponent(originalName)}"`,
        "Content-Type": "application/octet-stream",
        "Content-Length": String(fileStat.size),
      },
    });
  } catch {
    return NextResponse.json(
      { error: "الملف غير موجود على الخادم" },
      { status: 404 },
    );
  }
}
