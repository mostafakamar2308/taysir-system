import { SubscriptionStatus } from "@/types/subscription";

export interface PortalSubscriptionRecord {
  id: number;
  status: number;
  price: number;
  startDate: Date;
  endDate: Date | null;
  nextBillingDate: Date | null;
  plan: {
    title: string;
    sessionCount: number;
    price: number;
    billingPeriod: number;
    currency: { code: string };
  } | null;
  currency: { code: string };
  payments: {
    amount: number;
    status: number;
    dueDate: Date;
    method: number | null;
    currency: { code: string };
  }[];
}

export interface PortalMembershipRecord {
  subscriptions: PortalSubscriptionRecord[];
}

export interface PortalSubscriptionData {
  id: number;
  planTitle: string;
  planSessionsPerWeek: number;
  planPrice: number;
  planCurrency: string;
  startDate: string;
  endDate: string | null;
  nextBillingDate: string | null;
  payments: {
    amount: number;
    currency: string;
    status: number;
    date: string;
    method: number | null;
  }[];
}

export function selectActivePortalSubscriptions(
  memberships: PortalMembershipRecord[],
): PortalSubscriptionRecord[] {
  return memberships.flatMap((membership) =>
    membership.subscriptions.filter(
      (subscription) => subscription.status === SubscriptionStatus.active,
    ),
  );
}

export function mapPortalSubscriptionData(
  subscriptions: PortalSubscriptionRecord[],
): PortalSubscriptionData[] {
  return subscriptions.map((subscription) => ({
    id: subscription.id,
    planTitle: subscription.plan?.title ?? "—",
    planSessionsPerWeek: subscription.plan?.sessionCount ?? 0,
    planPrice: subscription.price,
    planCurrency: subscription.currency.code,
    startDate: subscription.startDate.toISOString(),
    endDate: subscription.endDate?.toISOString() ?? null,
    nextBillingDate: subscription.nextBillingDate?.toISOString() ?? null,
    payments: subscription.payments.map((payment) => ({
      amount: payment.amount,
      currency: payment.currency.code,
      status: payment.status,
      date: payment.dueDate.toISOString(),
      method: payment.method,
    })),
  }));
}
