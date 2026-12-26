import { getCurrentActor } from "@/lib/authorization";
import type { TokenPayload } from "@/lib/jwt";

export const user: () => Promise<TokenPayload | null> = async () => {
  const actor = await getCurrentActor();
  if (!actor) return null;

  return {
    id: actor.id,
    email: actor.email ?? "",
    name: actor.name ?? "",
    role: actor.role,
    academyId: actor.academyId ?? undefined,
    tutorId: actor.tutorId ?? undefined,
    studentId: actor.studentId ?? undefined,
  };
};
