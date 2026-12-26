import { createHmac, timingSafeEqual } from "crypto";

export const WHATSAPP_WEBHOOK_EVENTS = [
  "QRCODE_UPDATED",
  "CONNECTION_UPDATE",
  "MESSAGES_UPDATE",
] as const;

export type WhatsAppMessageStatus =
  | "pending"
  | "sent"
  | "delivered"
  | "read"
  | "failed";

export interface WhatsAppMessageStatusState {
  status: string;
  deliveredAt: Date | null;
  readAt: Date | null;
  errorMessage: string | null;
}

export interface WhatsAppMessageStatusUpdate {
  status?: WhatsAppMessageStatus;
  deliveredAt?: Date;
  readAt?: Date;
  errorMessage?: string | null;
}

export interface EvolutionMessageUpdate {
  messageId: string;
  status: string;
}

const STATUS_RANK: Record<string, number> = {
  failed: -1,
  pending: 0,
  sent: 1,
  delivered: 2,
  read: 3,
};

export function normalizeWhatsAppEvent(event: unknown): string | null {
  if (typeof event !== "string") return null;

  const normalized = event
    .trim()
    .toLowerCase()
    .replace(/[.\-\s]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();

  return normalized || null;
}

export function parseEvolutionMessageUpdate(
  data: unknown,
): EvolutionMessageUpdate | null {
  if (!data || typeof data !== "object") return null;

  const record = data as Record<string, unknown>;
  if (typeof record.keyId !== "string" || !record.keyId.trim()) return null;
  if (typeof record.status !== "string" || !record.status.trim()) return null;

  return {
    messageId: record.keyId.trim(),
    status: record.status.trim().toUpperCase(),
  };
}

export function getWhatsAppStatusUpdate(
  current: WhatsAppMessageStatusState,
  evolutionStatus: string,
  receivedAt: Date,
): WhatsAppMessageStatusUpdate {
  const currentRank = STATUS_RANK[current.status] ?? -1;
  const status = evolutionStatus.trim().toUpperCase();

  switch (status) {
    case "PENDING":
      return {};

    case "SERVER_ACK": {
      if (currentRank >= STATUS_RANK.sent) return {};
      return {
        status: "sent",
        ...(current.errorMessage !== null ? { errorMessage: null } : {}),
      };
    }

    case "DELIVERY_ACK": {
      if (currentRank >= STATUS_RANK.delivered) return {};
      return {
        status: "delivered",
        deliveredAt: current.deliveredAt ?? receivedAt,
        ...(current.errorMessage !== null ? { errorMessage: null } : {}),
      };
    }

    case "READ":
    case "PLAYED": {
      if (currentRank >= STATUS_RANK.read) {
        const patch: WhatsAppMessageStatusUpdate = {};
        if (!current.deliveredAt) patch.deliveredAt = receivedAt;
        if (!current.readAt) patch.readAt = receivedAt;
        if (current.errorMessage !== null) patch.errorMessage = null;
        return patch;
      }

      return {
        status: "read",
        deliveredAt: current.deliveredAt ?? receivedAt,
        readAt: current.readAt ?? receivedAt,
        ...(current.errorMessage !== null ? { errorMessage: null } : {}),
      };
    }

    case "ERROR": {
      if (currentRank >= STATUS_RANK.delivered || current.status === "failed") {
        return {};
      }
      return {
        status: "failed",
        errorMessage: current.errorMessage ?? "Delivery failed",
      };
    }

    default:
      return {};
  }
}


function getWebhookSigningSecret(): string | null {
  return (
    process.env.WHATSAPP_WEBHOOK_SECRET ||
    process.env.JWT_SECRET ||
    process.env.ENCRYPTION_KEY ||
    null
  );
}

export function getWhatsAppWebhookToken(academyId: number): string | null {
  const secret = getWebhookSigningSecret();
  if (!secret) return null;
  return createHmac("sha256", secret)
    .update(`whatsapp-webhook:${academyId}`)
    .digest("hex");
}

export function isValidWhatsAppWebhookToken(
  academyId: number,
  token: string | null,
): boolean {
  const expected = getWhatsAppWebhookToken(academyId);
  if (!expected || !token) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function buildWhatsAppWebhookUrl(academyId: number): string | null {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  const token = getWhatsAppWebhookToken(academyId);
  if (!baseUrl || !token) return null;
  return `${baseUrl}/api/whatsapp/webhook/${academyId}?secret=${token}`;
}
