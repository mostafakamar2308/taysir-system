import { NextResponse } from "next/server";
import { getCurrentActor } from "@/lib/authorization";
import { signToken } from "@/lib/jwt";

export async function GET() {
  const actor = await getCurrentActor();
  if (!actor) {
    return NextResponse.json({ token: null }, { status: 401 });
  }

  const token = signToken({
    id: actor.id,
    email: actor.email ?? "",
    name: actor.name ?? "",
    role: actor.role,
    academyId: actor.academyId ?? undefined,
    tutorId: actor.tutorId ?? undefined,
    studentId: actor.studentId ?? undefined,
  });
  return NextResponse.json({ token });
}
