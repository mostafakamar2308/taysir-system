import webpush from "web-push";
import db from "@/lib/prisma";
import { getVapidConfig } from "@/lib/push-config";

let lastConfigError: string | null = null;

function configureWebPush(): boolean {
  const { config, error } = getVapidConfig();
  if (!config) {
    if (lastConfigError !== error) {
      console.error(`Push notifications disabled: ${error}`);
      lastConfigError = error ?? "unknown configuration error";
    }
    return false;
  }

  lastConfigError = null;
  try {
    webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
    return true;
  } catch (err) {
    console.error("Push notifications disabled:", err);
    return false;
  }
}

export async function sendPushNotification(
  userId: number,
  payload: { title: string; body: string; icon?: string; url?: string },
) {
  if (!configureWebPush()) return;

  const subscriptions = await db.pushSubscription.findMany({
    where: { userId },
  });

  const results = await Promise.allSettled(
    subscriptions.map((sub) =>
      webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify(payload),
      ),
    ),
  );

  // A 404/410 means the browser dropped the subscription for good. Those rows
  // would otherwise linger forever and make every future send retry a dead
  // endpoint, so prune them as soon as we observe the failure.
  const deadEndpoints: string[] = [];

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      const statusCode = (result.reason as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        deadEndpoints.push(subscriptions[index].endpoint);
        return;
      }
      console.error("Push error:", result.reason);
    }
  });

  if (deadEndpoints.length > 0) {
    await db.pushSubscription.deleteMany({
      where: { userId, endpoint: { in: deadEndpoints } },
    });
  }
}
