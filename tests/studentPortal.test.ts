import { describe, expect, it } from "vitest";
import { SubscriptionStatus } from "@/types/subscription";
import {
  mapPortalSubscriptionData,
  selectActivePortalSubscriptions,
  type PortalMembershipRecord,
} from "@/lib/studentPortal";

const start = new Date("2026-01-01T00:00:00.000Z");

describe("student portal multi-group subscriptions", () => {
  it("keeps active subscriptions from every group and drops expired ones", () => {
    const memberships: PortalMembershipRecord[] = [
      {
        subscriptions: [
          {
            id: 1,
            status: SubscriptionStatus.active,
            price: 100,
            startDate: start,
            endDate: null,
            nextBillingDate: new Date("2026-02-01T00:00:00.000Z"),
            plan: {
              title: "Management",
              sessionCount: 8,
              price: 100,
              billingPeriod: 30,
              currency: { code: "EGP" },
            },
            currency: { code: "EGP" },
            payments: [],
          },
          {
            id: 2,
            status: SubscriptionStatus.expired,
            price: 50,
            startDate: start,
            endDate: start,
            nextBillingDate: null,
            plan: {
              title: "Old plan",
              sessionCount: 4,
              price: 50,
              billingPeriod: 30,
              currency: { code: "EGP" },
            },
            currency: { code: "EGP" },
            payments: [],
          },
        ],
      },
      {
        subscriptions: [
          {
            id: 3,
            status: SubscriptionStatus.active,
            price: 20,
            startDate: start,
            endDate: new Date("2026-03-01T00:00:00.000Z"),
            nextBillingDate: null,
            plan: {
              title: "Complete",
              sessionCount: 12,
              price: 20,
              billingPeriod: 30,
              currency: { code: "USD" },
            },
            currency: { code: "USD" },
            payments: [
              {
                amount: 20,
                status: 1,
                dueDate: start,
                method: 1,
                currency: { code: "USD" },
              },
            ],
          },
        ],
      },
    ];

    const active = selectActivePortalSubscriptions(memberships);
    expect(active.map((subscription) => subscription.id)).toEqual([1, 3]);

    const mapped = mapPortalSubscriptionData(active);
    expect(mapped).toHaveLength(2);
    expect(mapped[0]).toMatchObject({
      planTitle: "Management",
      planCurrency: "EGP",
      planSessionsPerWeek: 8,
    });
    expect(mapped[1]).toMatchObject({
      planTitle: "Complete",
      planCurrency: "USD",
      planSessionsPerWeek: 12,
    });
    expect(mapped[1].payments).toEqual([
      {
        amount: 20,
        currency: "USD",
        status: 1,
        date: start.toISOString(),
        method: 1,
      },
    ]);
  });
});
