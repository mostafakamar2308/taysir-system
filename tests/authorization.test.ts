import { afterEach, beforeEach, describe, expect, it } from "vitest";
import db from "@/lib/prisma";
import { getCurrentActor, requireAdmin, requireRole } from "@/lib/authorization";
import { user } from "@/lib/auth";
import { getDefaultCurrencyId } from "@/actions/finances";
import { cancelSession, getSessionDetailsForManagement } from "@/actions/sessions";
import { Role } from "@/types/user";
import { cleanupWorld, seed } from "./helpers/seed";
import type { TestWorld } from "./helpers/seed";

describe("DB-backed authorization", () => {
  let w1: TestWorld;
  let w2: TestWorld;

  beforeEach(async () => {
    w1 = await seed();
    w2 = await seed();
  });

  afterEach(async () => {
    w1.logout();
    await cleanupWorld(w1);
    await cleanupWorld(w2);
  });

  it("ignores forged role, academy, and profile claims in a valid token", async () => {
    w1.loginAs({
      ...w1.admin,
      role: Role.Admin,
      academyId: w2.academyId,
      tutorId: w1.tutorId,
      studentId: w1.student1Id,
    });

    const actor = await getCurrentActor();
    expect(actor).not.toBeNull();
    expect(actor?.role).toBe(Role.Admin);
    expect(actor?.academyId).toBe(w1.academyId);
    expect(actor?.adminId).not.toBeNull();
    expect(actor?.tutorId).toBeNull();
    expect(actor?.studentId).toBeNull();
  });

  it("rejects a token whose role no longer matches the database", async () => {
    w1.loginAs(w1.admin);
    await db.user.update({
      where: { id: w1.admin.userId },
      data: { role: Role.Tutor },
    });

    expect(await getCurrentActor()).toBeNull();
    expect(await user()).toBeNull();
    await expect(requireAdmin()).rejects.toThrow("غير مصرح");
  });

  it("rejects unauthenticated and unauthorized guard calls", async () => {
    w1.logout();
    await expect(requireAdmin()).rejects.toThrow("غير مصرح");

    w1.loginAs(w1.tutor);
    await expect(requireAdmin()).rejects.toThrow("غير مصرح");
    await expect(requireRole(Role.Admin, Role.Student)).rejects.toThrow(
      "غير مصرح",
    );
  });

  it("scopes finance reads to the actor's academy", async () => {
    w1.loginAs(w1.admin);
    const own = await getDefaultCurrencyId(w1.academyId);
    expect(own.ok).toBe(true);
    if (own.ok) expect(own.data).toBe(w1.currencyId);

    const crossTenant = await getDefaultCurrencyId(w2.academyId);
    expect(crossTenant.ok).toBe(false);
    if (!crossTenant.ok) expect(crossTenant.error).toContain("غير مصرح");

    w1.loginAs(w1.tutor);
    const nonAdmin = await getDefaultCurrencyId(w1.academyId);
    expect(nonAdmin.ok).toBe(false);
    if (!nonAdmin.ok) expect(nonAdmin.error).toContain("غير مصرح");
  });

  it("blocks cross-tenant session reads and mutations", async () => {
    const session = await db.session.create({
      data: {
        startTime: new Date(Date.now() + 60 * 60 * 1000),
        durationMinutes: 60,
        groupId: w2.groupAId,
        tutorId: w2.tutorId,
        tutorRate: 0,
        academyId: w2.academyId,
      },
    });

    w1.loginAs(w1.admin);
    const details = await getSessionDetailsForManagement(session.id);
    expect(details.ok).toBe(false);
    if (!details.ok) expect(details.error).toContain("غير مصرح");

    const cancel = await cancelSession(session.id, w1.admin.userId);
    expect(cancel.ok).toBe(false);

    const unchanged = await db.session.findUnique({ where: { id: session.id } });
    expect(unchanged?.cancelledBy).toBeNull();
  });
});
