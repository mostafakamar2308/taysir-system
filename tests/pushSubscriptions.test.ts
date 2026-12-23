import { afterEach, beforeEach, describe, expect, it } from "vitest";
import db from "@/lib/prisma";
import {
  subscribeToPush,
  unsubscribeFromPush,
} from "@/actions/notifications";
import { cleanupWorld, seed } from "./helpers/seed";
import type { TestWorld } from "./helpers/seed";

describe("push subscription actions", () => {
  let w: TestWorld;
  let endpointPrefix: string;

  beforeEach(async () => {
    w = await seed();
    endpointPrefix = `https://example.com/push/test-${Date.now()}-${Math.random()}`;
  });

  afterEach(async () => {
    await db.pushSubscription.deleteMany({
      where: { endpoint: { startsWith: endpointPrefix } },
    });
    w.logout();
    await cleanupWorld(w);
  });

  it("rejects unauthenticated calls", async () => {
    const result = await subscribeToPush({
      endpoint: `${endpointPrefix}-unauth`,
      keys: { p256dh: "p256dh", auth: "auth" },
    });
    expect(result.ok).toBe(false);

    const removeResult = await unsubscribeFromPush(`${endpointPrefix}-unauth`);
    expect(removeResult.ok).toBe(false);
  });

  it("rejects non-https endpoints", async () => {
    w.loginAs(w.admin);
    const result = await subscribeToPush({
      endpoint: "http://example.com/push/insecure",
      keys: { p256dh: "p256dh", auth: "auth" },
    });
    expect(result.ok).toBe(false);
  });

  it("upserts one row per endpoint and updates keys and owner", async () => {
    const endpoint = `${endpointPrefix}-device`;
    w.loginAs(w.admin);

    await expect(
      subscribeToPush({
        endpoint,
        keys: { p256dh: "p256dh-1", auth: "auth-1" },
      }),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      subscribeToPush({
        endpoint,
        keys: { p256dh: "p256dh-2", auth: "auth-2" },
      }),
    ).resolves.toMatchObject({ ok: true });

    const rows = await db.pushSubscription.findMany({ where: { endpoint } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId: w.admin.userId,
      p256dh: "p256dh-2",
      auth: "auth-2",
    });

    w.loginAs(w.tutor);
    await expect(
      subscribeToPush({
        endpoint,
        keys: { p256dh: "p256dh-3", auth: "auth-3" },
      }),
    ).resolves.toMatchObject({ ok: true });

    const reassigned = await db.pushSubscription.findUnique({
      where: { endpoint },
    });
    expect(reassigned).toMatchObject({
      userId: w.tutor.userId,
      p256dh: "p256dh-3",
      auth: "auth-3",
    });
  });

  it("deletes the endpoint row on unsubscribe", async () => {
    const endpoint = `${endpointPrefix}-unsubscribe`;
    w.loginAs(w.admin);
    await subscribeToPush({
      endpoint,
      keys: { p256dh: "p256dh", auth: "auth" },
    });

    await expect(unsubscribeFromPush(endpoint)).resolves.toMatchObject({
      ok: true,
    });
    expect(
      await db.pushSubscription.findUnique({ where: { endpoint } }),
    ).toBeNull();
  });
});
