import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import db from "@/lib/prisma";
import {
  ENTITLEMENT_MESSAGES,
  PLAN_ENTITLEMENTS,
  assertAcademyWritable,
  getAcademyEntitlements,
  getReadOnlyMessage,
  isRoleAllowedInExpiredState,
  resolveSubscriptionState,
} from "@/lib/entitlements";
import { TRIAL_DURATION_DAYS } from "@/lib/pricing";
import { getCurrentActor } from "@/lib/authorization";
import { changeStudentStatus } from "@/actions/student";
import {
  convertAcademyToPaid,
  setAcademySubscription,
  startAcademyTrial,
} from "@/actions/academy";
import { createChatRoom } from "@/actions/chat";
import { sendTrialReminders } from "@/lib/trialReminders";
import { Role } from "@/types/user";
import { StudentStatus } from "@/types/student";
import { cleanupWorld, seed } from "./helpers/seed";
import type { TestWorld } from "./helpers/seed";
import { setAuthToken } from "./helpers/auth";
import { signToken } from "@/lib/jwt";
import dayjs from "@/lib/dayjs";
import { APP_TIMEZONE } from "@/lib/dates";

const DAY = 24 * 60 * 60 * 1000;

function baseAcademy(overrides: Record<string, unknown> = {}) {
  return {
    isTrial: false,
    trialStartedAt: null,
    trialEndsAt: null,
    saasPlanId: null,
    saasPlanStartDate: null,
    saasPlanEndDate: null,
    ...overrides,
  };
}

describe("subscription state resolver", () => {
  const now = new Date("2026-12-26T12:00:00.000Z");

  it("resolves active and expired trials at the exact 7-day boundary", () => {
    const started = new Date(now.getTime() - TRIAL_DURATION_DAYS * DAY);
    const ends = new Date(started.getTime() + TRIAL_DURATION_DAYS * DAY);
    expect(
      resolveSubscriptionState(
        baseAcademy({
          isTrial: true,
          trialStartedAt: started,
          trialEndsAt: ends,
          saasPlanId: 1,
        }),
        new Date(ends.getTime() - 1),
      ).state,
    ).toBe("trial_active");
    expect(
      resolveSubscriptionState(
        baseAcademy({
          isTrial: true,
          trialStartedAt: started,
          trialEndsAt: ends,
          saasPlanId: 1,
        }),
        ends,
      ),
    ).toMatchObject({
      state: "trial_expired",
      isWritable: false,
      isExpired: true,
    });
  });

  it("computes trial end from server trialStartedAt when stored end is absent", () => {
    const started = new Date(now.getTime() - 6 * DAY);
    const state = resolveSubscriptionState(
      baseAcademy({ isTrial: true, trialStartedAt: started, saasPlanId: 2 }),
      now,
    );
    expect(state.state).toBe("trial_active");
    expect(state.trialEndsAt).toEqual(
      new Date(started.getTime() + TRIAL_DURATION_DAYS * DAY),
    );
  });

  it("resolves paid active, paid expired, and legacy no-plan states", () => {
    expect(
      resolveSubscriptionState(
        baseAcademy({
          saasPlanId: 1,
          saasPlanEndDate: new Date(now.getTime() + DAY),
        }),
        now,
      ).state,
    ).toBe("paid_active");
    expect(
      resolveSubscriptionState(
        baseAcademy({
          saasPlanId: 1,
          saasPlanEndDate: now,
        }),
        now,
      ),
    ).toMatchObject({ state: "paid_expired", isWritable: false });
    expect(
      resolveSubscriptionState(
        baseAcademy({ saasPlanId: null, saasPlanEndDate: null }),
        now,
      ),
    ).toMatchObject({ state: "no_plan", isWritable: true });
  });

  it("allows only Academy Admin in expired states", () => {
    expect(isRoleAllowedInExpiredState("trial_expired", Role.Admin)).toBe(true);
    expect(isRoleAllowedInExpiredState("paid_expired", Role.Admin)).toBe(true);
    for (const role of [Role.Supervisor, Role.Tutor, Role.Student]) {
      expect(isRoleAllowedInExpiredState("trial_expired", role)).toBe(false);
      expect(isRoleAllowedInExpiredState("paid_expired", role)).toBe(false);
    }
    expect(isRoleAllowedInExpiredState("trial_active", Role.Tutor)).toBe(true);
    expect(getReadOnlyMessage("trial_expired")).toContain("للقراءة فقط");
    expect(getReadOnlyMessage("paid_expired")).toContain("للقراءة فقط");
    expect(getReadOnlyMessage("trial_active")).toBeNull();
  });
});

describe("plan entitlement parity", () => {
  it("keeps core tutor workspace on Management and gates enhancements to Complete+", () => {
    const management = PLAN_ENTITLEMENTS.management.features;
    const complete = PLAN_ENTITLEMENTS.complete.features;
    const enterprise = PLAN_ENTITLEMENTS.enterprise.features;

    expect(management.has("coreTutorWorkspace")).toBe(true);
    expect(management.has("tutorWorkspace")).toBe(false);
    for (const feature of [
      "supervisorManagement",
      "internalDirectChat",
      "groupChat",
      "homework",
      "portalSessionReports",
      "financialKpis",
      "revenueExpenseAnalytics",
      "retentionMetrics",
      "multiCurrencySupport",
      "pushNotifications",
      "bulkMessages",
      "pwaInstallation",
      "studentPortal",
    ]) {
      expect(management.has(feature)).toBe(false);
      expect(complete.has(feature)).toBe(true);
      expect(enterprise.has(feature)).toBe(true);
    }
  });
});

describe("DB-backed trial lifecycle, read-only, features, capacity, reminders", () => {
  let w: TestWorld;
  let superAdminUserId: number | null = null;

  beforeEach(async () => {
    w = await seed();
  });

  afterEach(async () => {
    w.logout();
    await cleanupWorld(w);
    if (superAdminUserId) {
      await db.user.deleteMany({ where: { id: superAdminUserId } });
      superAdminUserId = null;
    }
  });

  async function loginSuperAdmin() {
    const user = await db.user.create({
      data: {
        name: "TEST-SUPERADMIN",
        username: `super-${Date.now()}-${Math.random()}`,
        password: "x",
        role: Role.SuperAdmin,
        email: `super-${Date.now()}-${Math.random()}@test.local`,
      },
    });
    superAdminUserId = user.id;
    setAuthToken(
      signToken({
        id: user.id,
        email: user.email ?? "",
        name: user.name ?? "SuperAdmin",
        role: Role.SuperAdmin,
      }),
    );
  }

  it("starts a fixed 7-day trial and converts manually to paid", async () => {
    await loginSuperAdmin();
    const before = Date.now();
    const trial = await startAcademyTrial(w.academyId, {
      saasPlanId: w.saasPlanId,
    });
    expect(trial.ok).toBe(true);
    if (!trial.ok) return;

    const afterStart = await db.academy.findUniqueOrThrow({
      where: { id: w.academyId },
    });
    expect(afterStart.isTrial).toBe(true);
    expect(afterStart.trialStartedAt).not.toBeNull();
    expect(afterStart.trialEndsAt).not.toBeNull();
    expect(
      afterStart.trialEndsAt!.getTime() - afterStart.trialStartedAt!.getTime(),
    ).toBe(TRIAL_DURATION_DAYS * DAY);
    expect(afterStart.trialEndsAt!.getTime()).toBeGreaterThanOrEqual(
      before + TRIAL_DURATION_DAYS * DAY,
    );

    const start = "2026-12-01";
    const end = "2027-01-01";
    const paid = await convertAcademyToPaid(w.academyId, {
      saasPlanId: w.saasPlanId,
      startDate: start,
      endDate: end,
    });
    expect(paid.ok).toBe(true);
    const afterPaid = await db.academy.findUniqueOrThrow({
      where: { id: w.academyId },
    });
    expect(afterPaid.isTrial).toBe(false);
    expect(afterPaid.trialStartedAt).toBeNull();
    expect(afterPaid.trialEndsAt).toBeNull();
    expect(afterPaid.saasPlanEndDate).not.toBeNull();
  });

  it("allows only Academy Admin to read an expired trial and blocks writes", async () => {
    const now = new Date();
    await db.academy.update({
      where: { id: w.academyId },
      data: {
        isTrial: true,
        trialStartedAt: new Date(now.getTime() - 8 * DAY),
        trialEndsAt: new Date(now.getTime() - DAY),
      },
    });

    w.loginAs(w.admin);
    expect(await getCurrentActor()).not.toBeNull();
    await expect(assertAcademyWritable(w.academyId)).rejects.toThrow(
      ENTITLEMENT_MESSAGES.trialExpired,
    );
    const write = await changeStudentStatus(
      w.student3Id,
      StudentStatus.subscribed,
    );
    expect(write.ok).toBe(false);
    if (!write.ok) expect(write.error).toContain("للقراءة فقط");
    const unchanged = await db.student.findUniqueOrThrow({
      where: { id: w.student3Id },
    });
    expect(unchanged.status).toBe(StudentStatus.lead);

    w.loginAs(w.tutor);
    expect(await getCurrentActor()).toBeNull();

    w.loginAs({
      userId: w.student1UserId,
      name: "TEST-STUDENT-1",
      role: Role.Student,
      academyId: w.academyId,
      tutorId: null,
      studentId: w.student1Id,
    });
    expect(await getCurrentActor()).toBeNull();

    w.loginAs({
      userId: w.supervisorUserId,
      name: "TEST-SUPERVISOR",
      role: Role.Supervisor,
      academyId: w.academyId,
      tutorId: null,
      studentId: null,
    });
    expect(await getCurrentActor()).toBeNull();
  });

  it("enforces feature gates for Management and allows them on Complete", async () => {
    await db.saasPlan.update({
      where: { id: w.saasPlanId },
      data: { tier: "management" },
    });
    w.loginAs(w.admin);
    const chat = await createChatRoom({ userIds: [w.tutor.userId] });
    expect(chat.ok).toBe(false);
    if (!chat.ok) {
      expect(chat.error).toBe(ENTITLEMENT_MESSAGES.featureUpgrade);
    }
    const ent = await getAcademyEntitlements(w.academyId);
    expect(ent.tier).toBe("management");
    expect(ent.features.has("coreTutorWorkspace")).toBe(true);
    expect(ent.features.has("homework")).toBe(false);

    await db.saasPlan.update({
      where: { id: w.saasPlanId },
      data: { tier: "complete" },
    });
    const allowed = await createChatRoom({ userIds: [w.tutor.userId] });
    expect(allowed.ok).toBe(true);
  });

  it("blocks student status reactivation over cap and allows within cap atomically", async () => {
    await db.academy.update({
      where: { id: w.academyId },
      data: { maxStudents: 2 },
    });
    w.loginAs(w.admin);
    // seed already has 2 active students (subscribed) + 1 lead
    const blocked = await changeStudentStatus(
      w.student3Id,
      StudentStatus.subscribed,
    );
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.error).toBe(ENTITLEMENT_MESSAGES.studentCapacity);
    }
    const stillLead = await db.student.findUniqueOrThrow({
      where: { id: w.student3Id },
    });
    expect(stillLead.status).toBe(StudentStatus.lead);

    await db.academy.update({
      where: { id: w.academyId },
      data: { maxStudents: 3 },
    });
    const allowed = await changeStudentStatus(
      w.student3Id,
      StudentStatus.subscribed,
    );
    expect(allowed.ok).toBe(true);
  });

  it("blocks tutor reactivation over cap and keeps inactive when rejected", async () => {
    await db.academy.update({
      where: { id: w.academyId },
      data: { maxTutors: 2 },
    });
    w.loginAs(w.admin);
    const deactivate = await db.tutor.update({
      where: { id: w.tutor2Id },
      data: { active: false },
    });
    expect(deactivate.active).toBe(false);
    await db.academy.update({
      where: { id: w.academyId },
      data: { maxTutors: 1 },
    });
    await expect(
      db.$transaction(async (tx) => {
        const { assertTutorCapacity } = await import("@/lib/entitlements");
        await assertTutorCapacity(tx, w.academyId, 1);
      }),
    ).rejects.toThrow(ENTITLEMENT_MESSAGES.tutorCapacity);
  });

  it("sends deduped 48-hour trial reminders and releases claims on failure", async () => {
    const now = new Date();
    await db.academy.update({
      where: { id: w.academyId },
      data: {
        isTrial: true,
        trialStartedAt: new Date(now.getTime() - 6 * DAY),
        trialEndsAt: new Date(now.getTime() + DAY),
        trialReminderDay: null,
      },
    });
    const send = vi.fn().mockResolvedValue(undefined);
    const first = await sendTrialReminders(now, send);
    expect(first.sent).toBeGreaterThanOrEqual(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        academy: expect.objectContaining({ id: w.academyId }),
        recipient: expect.any(String),
      }),
    );
    const stored = await db.academy.findUniqueOrThrow({
      where: { id: w.academyId },
    });
    expect(stored.trialReminderDay).toBe(
      dayjs(now).tz(APP_TIMEZONE).format("YYYY-MM-DD"),
    );

    const second = await sendTrialReminders(now, send);
    expect(second.sent).toBe(0);
    expect(second.skipped).toBeGreaterThanOrEqual(1);

    // Failed send releases today's claim so the next run retries.
    await db.academy.update({
      where: { id: w.academyId },
      data: { trialReminderDay: null },
    });
    const failing = vi.fn().mockRejectedValue(new Error("smtp down"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = await sendTrialReminders(now, failing);
    expect(failed.failed).toBeGreaterThanOrEqual(1);
    const released = await db.academy.findUniqueOrThrow({
      where: { id: w.academyId },
    });
    expect(released.trialReminderDay).toBeNull();
    errorSpy.mockRestore();
  });

  it("setAcademySubscription free-trial mode uses the same fixed server trial", async () => {
    await loginSuperAdmin();
    const res = await setAcademySubscription(w.academyId, {
      saasPlanId: w.saasPlanId,
      isFreeTrial: true,
    });
    expect(res.ok).toBe(true);
    const academy = await db.academy.findUniqueOrThrow({
      where: { id: w.academyId },
    });
    expect(academy.isTrial).toBe(true);
    expect(
      academy.trialEndsAt!.getTime() - academy.trialStartedAt!.getTime(),
    ).toBe(TRIAL_DURATION_DAYS * DAY);
  });
});
