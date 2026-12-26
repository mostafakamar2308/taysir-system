"use server";

import { withResult, fail } from "@/lib/action-result";
import {
  assertActorFeature,
  requireWritableAuthenticated,
} from "@/lib/authorization";
import {
  deletePushSubscription,
  isValidPushSubscription,
  upsertPushSubscription,
  type PushSubscriptionInput,
} from "@/lib/pushSubscriptions";

export const subscribeToPush = withResult(
  async (subscription: PushSubscriptionInput) => {
    const currentUser = await requireWritableAuthenticated();
    await assertActorFeature(currentUser, "pushNotifications");
    if (!isValidPushSubscription(subscription)) {
      return fail("بيانات الاشتراك غير صالحة");
    }

    await upsertPushSubscription(currentUser.id, subscription);
    return { success: true };
  },
);

export const unsubscribeFromPush = withResult(async (endpoint: string) => {
  const currentUser = await requireWritableAuthenticated();
  await assertActorFeature(currentUser, "pushNotifications");
  if (typeof endpoint !== "string" || endpoint.length === 0) {
    return fail("بيانات الاشتراك غير صالحة");
  }

  await deletePushSubscription(endpoint, currentUser.id);
  return { success: true };
});
