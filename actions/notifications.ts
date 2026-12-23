"use server";

import { user } from "@/lib/auth";
import { withResult, fail } from "@/lib/action-result";
import {
  deletePushSubscription,
  isValidPushSubscription,
  upsertPushSubscription,
  type PushSubscriptionInput,
} from "@/lib/pushSubscriptions";

export const subscribeToPush = withResult(
  async (subscription: PushSubscriptionInput) => {
    const currentUser = await user();
    if (!currentUser) return fail("غير مصرح");
    if (!isValidPushSubscription(subscription)) {
      return fail("بيانات الاشتراك غير صالحة");
    }

    await upsertPushSubscription(currentUser.id, subscription);
    return { success: true };
  },
);

export const unsubscribeFromPush = withResult(async (endpoint: string) => {
  const currentUser = await user();
  if (!currentUser) return fail("غير مصرح");
  if (typeof endpoint !== "string" || endpoint.length === 0) {
    return fail("بيانات الاشتراك غير صالحة");
  }

  await deletePushSubscription(endpoint);
  return { success: true };
});
