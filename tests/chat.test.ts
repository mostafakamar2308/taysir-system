import { describe, it, expect, beforeEach, afterEach } from "vitest";
import db from "@/lib/prisma";
import { createChatRoom, getChatsForUser, searchChatAccounts } from "@/actions/chat";
import { createTutor } from "@/actions/tutor";
import { cleanupWorld, seed } from "./helpers/seed";
import type { TestWorld } from "./helpers/seed";
import { privateRoomPairFields, sameMemberSet } from "@/lib/chat";
import { Role } from "@/types/user";

describe("academy chat rooms", () => {
  let w: TestWorld;

  beforeEach(async () => {
    w = await seed();
  });

  afterEach(async () => {
    w.logout();
    await cleanupWorld(w);
  });

  it("creates one canonical private room for a selected account and reuses it", async () => {
    w.loginAs(w.admin);

    const first = await createChatRoom({
      userIds: [w.supervisorUserId],
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.data.existed).toBe(false);
    expect(first.data.room.kind).toBe("direct");
    expect(first.data.room.participants.map((p) => p.id).sort()).toEqual(
      [w.admin.userId, w.supervisorUserId].sort(),
    );

    const second = await createChatRoom({
      userIds: [w.supervisorUserId],
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.data.existed).toBe(true);
    expect(second.data.room.id).toBe(first.data.room.id);

    const pair = privateRoomPairFields(w.admin.userId, w.supervisorUserId);
    const rooms = await db.chatRoom.findMany({
      where: { academyId: w.academyId },
    });
    expect(rooms).toHaveLength(1);
    expect(rooms[0]).toMatchObject(pair);
  });

  it("creates an ad-hoc group room and matches members regardless of selection order", async () => {
    w.loginAs(w.admin);
    const selected = [w.tutor.userId, w.student1UserId];

    const first = await createChatRoom({ userIds: selected });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.data.existed).toBe(false);
    expect(first.data.room.kind).toBe("group");
    expect(first.data.room.title.length).toBeGreaterThan(0);
    expect(first.data.room.participants).toHaveLength(3);
    expect(
      sameMemberSet(
        first.data.room.participants.map((p) => p.id),
        [w.admin.userId, ...selected],
      ),
    ).toBe(true);

    const dbRoom = await db.groupChatRoom.findUnique({
      where: { id: first.data.room.id },
    });
    expect(dbRoom?.groupId).toBeNull();

    const second = await createChatRoom({
      userIds: [...selected].reverse(),
      title: "Another title",
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.data.existed).toBe(true);
    expect(second.data.room.id).toBe(first.data.room.id);
    expect(second.data.room.title).toBe(first.data.room.title);

    const rooms = await db.groupChatRoom.findMany({
      where: { academyId: w.academyId },
    });
    expect(rooms).toHaveLength(1);
  });

  it("reuses an existing exact-member group room even when the member order differs", async () => {
    const linked = await db.groupChatRoom.create({
      data: {
        academyId: w.academyId,
        title: "Linked room",
        members: {
          create: [
            { userId: w.admin.userId },
            { userId: w.tutor.userId },
            { userId: w.student1UserId },
          ],
        },
      },
    });

    w.loginAs(w.admin);
    const result = await createChatRoom({
      userIds: [w.student1UserId, w.tutor.userId],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.existed).toBe(true);
    expect(result.data.room.id).toBe(linked.id);
  });

  it("restricts creation and account search to academy staff", async () => {
    w.loginAs(w.tutor);
    expect((await createChatRoom({ userIds: [w.student1UserId] })).ok).toBe(
      false,
    );
    expect((await searchChatAccounts("")).ok).toBe(false);

    w.loginAs(w.admin);
    const search = await searchChatAccounts("TEST-STUDENT");
    expect(search.ok).toBe(true);
    if (!search.ok) return;
    expect(search.data.some((a) => a.id === w.student1UserId)).toBe(true);
    expect(search.data.some((a) => a.id === w.admin.userId)).toBe(false);
  });

  it("includes searchable account details for tutors and students", async () => {
    await db.user.update({
      where: { id: w.tutor.userId },
      data: { phone: "+201234567890" },
    });
    w.loginAs(w.admin);
    const tutorSearch = await searchChatAccounts("TEST-TUTOR");
    expect(tutorSearch.ok).toBe(true);
    if (!tutorSearch.ok) return;
    const tutor = tutorSearch.data.find((a) => a.id === w.tutor.userId);
    expect(tutor?.phone).toBe("+201234567890");
    expect(tutor?.groups).toEqual([]);

    const studentSearch = await searchChatAccounts("TEST-STUDENT-1");
    expect(studentSearch.ok).toBe(true);
    if (!studentSearch.ok) return;
    const student = studentSearch.data.find(
      (a) => a.id === w.student1UserId,
    );
    expect(student?.groups).toContain("GROUP-A");
    expect(student?.phone).toBeNull();
  });

  it("returns private rooms only to participants, with staff able to oversee academy rooms", async () => {
    w.loginAs(w.admin);
    const created = await createChatRoom({ userIds: [w.tutor.userId] });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const tutorChats = await getChatsForUser(w.tutor.userId, Role.Tutor);
    expect(tutorChats.ok).toBe(true);
    if (tutorChats.ok) {
      expect(
        tutorChats.data.some(
          (room) =>
            room.kind === "direct" &&
            room.id === created.data.room.id &&
            room.participants.some((p) => p.id === w.admin.userId),
        ),
      ).toBe(true);
    }

    w.loginAs({
      userId: w.student1UserId,
      name: "TEST-STUDENT-1",
      role: Role.Student,
      academyId: w.academyId,
      tutorId: null,
      studentId: w.student1Id,
    });
    const studentChats = await getChatsForUser(
      w.student1UserId,
      Role.Student,
    );
    expect(studentChats.ok).toBe(true);
    if (studentChats.ok) {
      expect(
        studentChats.data.some(
          (room) =>
            room.kind === "direct" && room.id === created.data.room.id,
        ),
      ).toBe(false);
    }
  });

  it("creates a private room between a new tutor and the academy admin", async () => {
    w.loginAs(w.admin);
    const email = `new-tutor-${Date.now()}@test.local`;
    const form = new FormData();
    form.set("name", "NEW-TUTOR");
    form.set("email", email);
    form.set("phone", "+201000000000");
    form.set("timezone", "Africa/Cairo");
    form.set("privatePricePerHour", "40");
    form.set("groupPricePerHour", "50");
    form.set("specialities", "");
    form.set("active", "on");
    form.set("currencyId", String(w.currencyId));
    form.set("password", "secret12");

    const result = await createTutor(form);
    expect(result.ok).toBe(true);
    const createdUser = await db.user.findUniqueOrThrow({ where: { email } });
    const pair = privateRoomPairFields(w.admin.userId, createdUser.id);
    const room = await db.chatRoom.findUnique({
      where: { participant1Id_participant2Id: pair },
    });
    expect(room).not.toBeNull();
    expect(room?.academyId).toBe(w.academyId);

    await db.user.delete({ where: { id: createdUser.id } });
  });
});
