import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  deleteMany: vi.fn(),
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    pushSubscription: {
      findMany: mocks.findMany,
      deleteMany: mocks.deleteMany,
    },
  },
}));

vi.mock("web-push", () => ({
  default: {
    setVapidDetails: mocks.setVapidDetails,
    sendNotification: mocks.sendNotification,
  },
}));

import { sendPushNotification } from "@/lib/notifications";
import { getVapidConfig } from "@/lib/push-config";
import { buildChatPushPayload, filterOfflineRecipientIds } from "@/wss/push";

function makeVapidPair() {
  for (;;) {
    const ecdh = crypto.createECDH("prime256v1");
    ecdh.generateKeys();
    const privateKey = ecdh.getPrivateKey();
    const publicKey = ecdh.getPublicKey();
    if (privateKey.length === 32 && publicKey.length === 65) {
      return {
        privateKey: privateKey.toString("base64url"),
        publicKey: publicKey.toString("base64url"),
      };
    }
  }
}

const vapid = makeVapidPair();
const payload = { title: "Hello", body: "World", url: "/en/dashboard/chat" };

describe("getVapidConfig", () => {
  it("returns the config when the key pair matches and the subject is valid", () => {
    const result = getVapidConfig({
      VAPID_SUBJECT: "mailto:test@example.com",
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
    });
    expect(result.error).toBeUndefined();
    expect(result.config).toEqual({
      subject: "mailto:test@example.com",
      publicKey: vapid.publicKey,
      privateKey: vapid.privateKey,
    });
  });

  it("accepts the legacy NEXT_PUBLIC_VAPID_PUBLIC_KEY name at runtime", () => {
    const result = getVapidConfig({
      VAPID_SUBJECT: "https://example.com",
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
    });
    expect(result.config?.publicKey).toBe(vapid.publicKey);
  });

  it("rejects missing values, invalid subjects, and mismatched key pairs", () => {
    expect(getVapidConfig({}).error).toContain("VAPID_SUBJECT");
    expect(
      getVapidConfig({
        VAPID_SUBJECT: "http://example.com",
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
      }).error,
    ).toContain("https: or mailto:");
    expect(
      getVapidConfig({
        VAPID_SUBJECT: "mailto:test@example.com",
        VAPID_PRIVATE_KEY: vapid.privateKey,
      }).error,
    ).toContain("VAPID_PUBLIC_KEY");
    expect(
      getVapidConfig({
        VAPID_SUBJECT: "mailto:test@example.com",
        VAPID_PUBLIC_KEY: vapid.publicKey,
      }).error,
    ).toContain("VAPID_PRIVATE_KEY");
    const other = makeVapidPair();
    expect(
      getVapidConfig({
        VAPID_SUBJECT: "mailto:test@example.com",
        VAPID_PUBLIC_KEY: other.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
      }).error,
    ).toContain("does not match");
  });
});

describe("sendPushNotification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("VAPID_SUBJECT", "mailto:test@example.com");
    vi.stubEnv("VAPID_PUBLIC_KEY", vapid.publicKey);
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "");
    vi.stubEnv("VAPID_PRIVATE_KEY", vapid.privateKey);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("disables push without touching the database when config is missing", async () => {
    vi.stubEnv("VAPID_SUBJECT", "");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await sendPushNotification(1, payload);

    expect(mocks.setVapidDetails).not.toHaveBeenCalled();
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.sendNotification).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalled();
  });

  it("does not throw when web-push rejects the VAPID details", async () => {
    mocks.setVapidDetails.mockImplementationOnce(() => {
      throw new Error("bad vapid details");
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(sendPushNotification(1, payload)).resolves.toBeUndefined();
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("fans out to every subscription and prunes 404/410 endpoints", async () => {
    mocks.findMany.mockResolvedValue([
      { endpoint: "https://push.test/gone", p256dh: "p1", auth: "a1" },
      { endpoint: "https://push.test/missing", p256dh: "p2", auth: "a2" },
      { endpoint: "https://push.test/forbidden", p256dh: "p3", auth: "a3" },
      { endpoint: "https://push.test/ok", p256dh: "p4", auth: "a4" },
    ]);
    mocks.sendNotification.mockImplementation((sub: { endpoint: string }) => {
      if (sub.endpoint.endsWith("/gone")) {
        return Promise.reject(
          Object.assign(new Error("Gone"), { statusCode: 410 }),
        );
      }
      if (sub.endpoint.endsWith("/missing")) {
        return Promise.reject(
          Object.assign(new Error("Not found"), { statusCode: 404 }),
        );
      }
      if (sub.endpoint.endsWith("/forbidden")) {
        return Promise.reject(
          Object.assign(new Error("Forbidden"), { statusCode: 403 }),
        );
      }
      return Promise.resolve({ statusCode: 201 });
    });
    mocks.deleteMany.mockResolvedValue({ count: 2 });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await sendPushNotification(7, payload);

    expect(mocks.setVapidDetails).toHaveBeenCalledWith(
      "mailto:test@example.com",
      vapid.publicKey,
      vapid.privateKey,
    );
    expect(mocks.findMany).toHaveBeenCalledWith({ where: { userId: 7 } });
    expect(mocks.sendNotification).toHaveBeenCalledTimes(4);
    expect(mocks.sendNotification).toHaveBeenCalledWith(
      {
        endpoint: "https://push.test/ok",
        keys: { p256dh: "p4", auth: "a4" },
      },
      JSON.stringify(payload),
    );
    expect(mocks.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: 7,
        endpoint: {
          in: ["https://push.test/gone", "https://push.test/missing"],
        },
      },
    });
  });

  it("skips fan-out and pruning when the user has no subscriptions", async () => {
    mocks.findMany.mockResolvedValue([]);

    await sendPushNotification(3, payload);

    expect(mocks.sendNotification).not.toHaveBeenCalled();
    expect(mocks.deleteMany).not.toHaveBeenCalled();
  });
});

describe("chat push helpers", () => {
  it("filters out online recipients and de-duplicates ids", () => {
    const online = new Set([2]);
    expect(
      filterOfflineRecipientIds([1, 2, 3, 2], (id) => online.has(id)),
    ).toEqual([1, 3]);
  });

  it("builds localized direct and group payloads with truncated text", () => {
    const longText = "a".repeat(60);
    expect(
      buildChatPushPayload(
        {
          senderName: "أحمد",
          text: longText,
          roomId: 5,
          kind: "direct",
        },
        "ar",
      ),
    ).toEqual({
      title: "رسالة جديدة من أحمد",
      body: `${"a".repeat(47)}...`,
      url: "/ar/dashboard/chat?room=5",
    });

    expect(
      buildChatPushPayload(
        {
          senderName: "Sara",
          text: "Short",
          roomId: 9,
          kind: "group",
          roomTitle: "Math",
        },
        "en",
      ),
    ).toEqual({
      title: "Math: Sara",
      body: "Short",
      url: "/en/dashboard/chat?room=9&kind=group",
    });
  });
});
