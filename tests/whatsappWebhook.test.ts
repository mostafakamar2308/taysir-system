import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import db from "@/lib/prisma";
import { POST } from "@/app/api/whatsapp/webhook/[academyId]/route";
import { setEvolutionWebhook } from "@/lib/evolution-api";
import { getWhatsAppWebhookToken } from "@/lib/whatsapp-webhook";
import { cleanupWorld, seed } from "./helpers/seed";
import type { TestWorld } from "./helpers/seed";

async function postWebhook(academyId: number, payload: unknown) {
  const secret = getWhatsAppWebhookToken(academyId);
  return POST(
    new NextRequest(
      `http://localhost/api/whatsapp/webhook/${academyId}?secret=${secret}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      },
    ),
    { params: Promise.resolve({ academyId: String(academyId) }) },
  );
}

describe("Evolution WhatsApp webhook", () => {
  let w: TestWorld;
  let instanceName: string;

  beforeEach(async () => {
    w = await seed();
    instanceName = `academy_${w.academyId}_webhook_test`;
    await db.academy.update({
      where: { id: w.academyId },
      data: { whatsappInstanceName: instanceName },
    });
  });

  afterEach(async () => {
    await db.whatsAppMessage.deleteMany({ where: { academyId: w.academyId } });
    w.logout();
    await cleanupWorld(w);
  });

  async function createMessage(
    overrides: {
      status?: string;
      messageId?: string;
      remoteJid?: string;
      deliveredAt?: Date | null;
      readAt?: Date | null;
      errorMessage?: string | null;
    } = {},
  ) {
    return db.whatsAppMessage.create({
      data: {
        academyId: w.academyId,
        messageId: "wa-message-1",
        remoteJid: "201000000000@s.whatsapp.net",
        type: "text",
        content: "hello",
        status: "sent",
        ...overrides,
      },
    });
  }

  function updatePayload(status: string) {
    return {
      event: "messages.update",
      instance: instanceName,
      data: { keyId: "wa-message-1", status },
    };
  }

  it("rejects webhook calls without a valid academy secret", async () => {
    const response = await POST(
      new NextRequest(
        `http://localhost/api/whatsapp/webhook/${w.academyId}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(updatePayload("READ")),
        },
      ),
      { params: Promise.resolve({ academyId: String(w.academyId) }) },
    );
    expect(response.status).toBe(401);
  });

  it("persists delivered and read statuses using Evolution keyId payloads", async () => {
    await createMessage();

    const deliveredResponse = await postWebhook(
      w.academyId,
      updatePayload("DELIVERY_ACK"),
    );
    expect(deliveredResponse.status).toBe(200);

    let row = await db.whatsAppMessage.findFirstOrThrow({
      where: { academyId: w.academyId, messageId: "wa-message-1" },
    });
    expect(row.status).toBe("delivered");
    expect(row.deliveredAt).toBeInstanceOf(Date);
    expect(row.readAt).toBeNull();
    const deliveredAt = row.deliveredAt!;

    await postWebhook(w.academyId, updatePayload("READ"));

    row = await db.whatsAppMessage.findFirstOrThrow({
      where: { id: row.id },
    });
    expect(row.status).toBe("read");
    expect(row.readAt).toBeInstanceOf(Date);
    expect(row.deliveredAt?.getTime()).toBe(deliveredAt.getTime());
  });

  it("ignores duplicate, out-of-order, and legacy key.id updates", async () => {
    const deliveredAt = new Date("2026-01-02T03:04:05.000Z");
    const readAt = new Date("2026-01-02T04:05:06.000Z");
    await createMessage({ status: "read", deliveredAt, readAt });

    await postWebhook(w.academyId, updatePayload("DELIVERY_ACK"));
    await postWebhook(w.academyId, updatePayload("READ"));
    await postWebhook(w.academyId, updatePayload("SERVER_ACK"));
    await postWebhook(w.academyId, updatePayload("PENDING"));
    await postWebhook(w.academyId, updatePayload("ERROR"));
    await postWebhook(w.academyId, {
      event: "messages.update",
      instance: instanceName,
      data: { key: { id: "wa-message-1" }, status: "READ" },
    });

    const row = await db.whatsAppMessage.findFirstOrThrow({
      where: { academyId: w.academyId, messageId: "wa-message-1" },
    });
    expect(row.status).toBe("read");
    expect(row.errorMessage).toBeNull();
    expect(row.deliveredAt?.getTime()).toBe(deliveredAt.getTime());
    expect(row.readAt?.getTime()).toBe(readAt.getTime());
  });

  it("handles uppercase events, failures, delivery recovery, and PLAYED", async () => {
    await createMessage({ status: "pending" });

    await postWebhook(w.academyId, {
      event: "MESSAGES_UPDATE",
      instance: instanceName,
      data: { keyId: "wa-message-1", status: "SERVER_ACK" },
    });
    let row = await db.whatsAppMessage.findFirstOrThrow({
      where: { academyId: w.academyId, messageId: "wa-message-1" },
    });
    expect(row.status).toBe("sent");

    await postWebhook(w.academyId, updatePayload("ERROR"));
    row = await db.whatsAppMessage.findFirstOrThrow({ where: { id: row.id } });
    expect(row.status).toBe("failed");
    expect(row.errorMessage).toBe("Delivery failed");

    await postWebhook(w.academyId, updatePayload("DELIVERY_ACK"));
    row = await db.whatsAppMessage.findFirstOrThrow({ where: { id: row.id } });
    expect(row.status).toBe("delivered");
    expect(row.errorMessage).toBeNull();
    expect(row.deliveredAt).toBeInstanceOf(Date);

    await createMessage({
      messageId: "wa-message-2",
      status: "sent",
      remoteJid: "201000000001@s.whatsapp.net",
    });
    await postWebhook(w.academyId, {
      event: "messages.update",
      instance: instanceName,
      data: { keyId: "wa-message-2", status: "PLAYED" },
    });
    const played = await db.whatsAppMessage.findFirstOrThrow({
      where: { academyId: w.academyId, messageId: "wa-message-2" },
    });
    expect(played.status).toBe("read");
    expect(played.deliveredAt).toBeInstanceOf(Date);
    expect(played.readAt).toBeInstanceOf(Date);
  });

  it("does not store messages.upsert events in the outbound log", async () => {
    const response = await postWebhook(w.academyId, {
      event: "messages.upsert",
      instance: instanceName,
      data: {
        key: {
          id: "inbound-message-1",
          remoteJid: "201000000000@s.whatsapp.net",
        },
        message: { conversation: "incoming" },
        messageTimestamp: "1766400000",
      },
    });

    expect(response.status).toBe(200);
    const count = await db.whatsAppMessage.count({
      where: { academyId: w.academyId },
    });
    expect(count).toBe(0);
  });

  it("scopes updates by academy and rejects a mismatched instance", async () => {
    const w2 = await seed();
    try {
      await createMessage({ messageId: "shared-message-id" });
      await db.whatsAppMessage.create({
        data: {
          academyId: w2.academyId,
          messageId: "shared-message-id",
          remoteJid: "201000000000@s.whatsapp.net",
          type: "text",
          content: "other academy",
          status: "sent",
        },
      });

      await postWebhook(w.academyId, {
        event: "messages.update",
        instance: instanceName,
        data: { keyId: "shared-message-id", status: "DELIVERY_ACK" },
      });

      const own = await db.whatsAppMessage.findFirstOrThrow({
        where: { academyId: w.academyId, messageId: "shared-message-id" },
      });
      const other = await db.whatsAppMessage.findFirstOrThrow({
        where: { academyId: w2.academyId, messageId: "shared-message-id" },
      });
      expect(own.status).toBe("delivered");
      expect(other.status).toBe("sent");

      const rejected = await postWebhook(w.academyId, {
        event: "messages.update",
        instance: "wrong-instance",
        data: { keyId: "shared-message-id", status: "READ" },
      });
      expect(rejected.status).toBe(400);

      const unchanged = await db.whatsAppMessage.findUniqueOrThrow({
        where: { id: own.id },
      });
      expect(unchanged.status).toBe("delivered");
    } finally {
      await db.whatsAppMessage.deleteMany({
        where: { academyId: w2.academyId },
      });
      await cleanupWorld(w2);
    }
  });
});

describe("Evolution webhook sync", () => {
  it("uses the Evolution webhook/set payload format", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    try {
      await setEvolutionWebhook("academy 1", "instance-token", {
        enabled: true,
        url: "https://app.example.com/api/whatsapp/webhook/1",
        byEvents: false,
        base64: false,
        events: ["QRCODE_UPDATED", "CONNECTION_UPDATE", "MESSAGES_UPDATE"],
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as unknown as [
        string,
        RequestInit,
      ];
      expect(url).toMatch(/\/webhook\/set\/academy%201$/);
      expect(init.method).toBe("POST");
      expect((init.headers as Record<string, string>).apikey).toBe(
        "instance-token",
      );
      expect(JSON.parse(String(init.body))).toEqual({
        webhook: {
          enabled: true,
          url: "https://app.example.com/api/whatsapp/webhook/1",
          byEvents: false,
          base64: false,
          events: ["QRCODE_UPDATED", "CONNECTION_UPDATE", "MESSAGES_UPDATE"],
        },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
