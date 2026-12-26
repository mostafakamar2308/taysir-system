import { NextResponse } from "next/server";
import db from "@/lib/prisma";
import { getCurrentActor } from "@/lib/authorization";
import { Role } from "@/types/user";

export async function GET(request: Request) {
  const actor = await getCurrentActor();
  if (!actor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (
    actor.role !== Role.Admin &&
    actor.role !== Role.Supervisor
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!actor.academyId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const requestedAcademyId = searchParams.get("academyId");
  if (
    requestedAcademyId &&
    Number(requestedAcademyId) !== actor.academyId
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const search = searchParams.get("search") || "";

  const students = await db.student.findMany({
    where: {
      academyId: actor.academyId,
      user: {
        name: {
          contains: search,
          mode: "insensitive",
        },
      },
    },
    select: {
      id: true,
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
    take: 20,
  });

  return NextResponse.json(students);
}
