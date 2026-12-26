import db from "@/lib/prisma";

export interface PushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export async function upsertPushSubscription(
  userId: number,
  subscription: PushSubscriptionInput,
) {
  const { endpoint, keys } = subscription;
  return db.pushSubscription.upsert({
    where: { endpoint },
    update: { p256dh: keys.p256dh, auth: keys.auth, userId },
    create: {
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      userId,
    },
  });
}

export async function deletePushSubscription(
  endpoint: string,
  userId?: number,
) {
  return db.pushSubscription.deleteMany({
    where: { endpoint, ...(userId !== undefined ? { userId } : {}) },
  });
}

export function isValidPushSubscription(
  value: unknown,
): value is PushSubscriptionInput {
  if (!value || typeof value !== "object") return false;
  const candidate = value as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  };
  if (typeof candidate.endpoint !== "string") return false;
  if (candidate.endpoint.length === 0 || candidate.endpoint.length > 2048) {
    return false;
  }
  try {
    if (new URL(candidate.endpoint).protocol !== "https:") return false;
  } catch {
    return false;
  }
  if (!candidate.keys || typeof candidate.keys !== "object") return false;
  return (
    typeof candidate.keys.p256dh === "string" &&
    candidate.keys.p256dh.length > 0 &&
    typeof candidate.keys.auth === "string" &&
    candidate.keys.auth.length > 0
  );
}
