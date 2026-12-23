import type { RoomKind } from "@/wss/types";

export interface ChatPushInput {
  senderName?: string | null;
  text: string;
  roomId: number;
  kind: RoomKind;
  roomTitle?: string | null;
}

export function filterOfflineRecipientIds(
  recipientIds: number[],
  isOnline: (userId: number) => boolean,
): number[] {
  return [...new Set(recipientIds)].filter((userId) => !isOnline(userId));
}

export function resolvePushLocale(preferredLanguage?: string | null): "ar" | "en" {
  return preferredLanguage === "en" ? "en" : "ar";
}

function truncatePushText(text: string): string {
  return text.length > 50 ? `${text.substring(0, 47)}...` : text;
}

export function buildChatPushPayload(
  input: ChatPushInput,
  preferredLanguage?: string | null,
) {
  const locale = resolvePushLocale(preferredLanguage);
  const senderName =
    input.senderName?.trim() || (locale === "ar" ? "مستخدم" : "User");

  const title =
    input.kind === "group"
      ? `${input.roomTitle?.trim() || (locale === "ar" ? "محادثة" : "Chat")}: ${senderName}`
      : locale === "ar"
        ? `رسالة جديدة من ${senderName}`
        : `New message from ${senderName}`;

  const query =
    input.kind === "group"
      ? `?room=${input.roomId}&kind=group`
      : `?room=${input.roomId}`;

  return {
    title,
    body: truncatePushText(input.text),
    url: `/${locale}/dashboard/chat${query}`,
  };
}
