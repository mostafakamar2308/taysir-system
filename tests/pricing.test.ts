import { describe, expect, it } from "vitest";
import {
  PRICING_PLANS,
  formatEgp,
  getFixedPlanPricing,
  parsePlanSelection,
} from "@/lib/pricing";
import { leadSchema } from "@/lib/schemas/lead";

describe("getFixedPlanPricing", () => {
  it("calculates rounded annual totals with a 20% discount", () => {
    expect(getFixedPlanPricing(999)).toEqual({
      monthlyPrice: 999,
      monthlyTotal: 11988,
      annualTotal: 9590,
      annualMonthlyEquivalent: 799,
      annualSavings: 2398,
    });

    expect(getFixedPlanPricing(1499)).toEqual({
      monthlyPrice: 1499,
      monthlyTotal: 17988,
      annualTotal: 14390,
      annualMonthlyEquivalent: 1199,
      annualSavings: 3598,
    });

    expect(getFixedPlanPricing(1999)).toEqual({
      monthlyPrice: 1999,
      monthlyTotal: 23988,
      annualTotal: 19190,
      annualMonthlyEquivalent: 1599,
      annualSavings: 4798,
    });
  });
});

describe("pricing plan configuration", () => {
  it("keeps the four fixed and enterprise plan prices", () => {
    expect(
      PRICING_PLANS.map((plan) => [plan.id, plan.monthlyPrice]),
    ).toEqual([
      ["management", 999],
      ["complete", 1499],
      ["white-label", 1999],
      ["enterprise", null],
    ]);
  });

  it("marks white label as available and complete as featured", () => {
    expect(
      PRICING_PLANS.find((plan) => plan.id === "white-label")?.availability,
    ).toBe("available");
    expect(
      PRICING_PLANS.find((plan) => plan.id === "complete")?.featured,
    ).toBe(true);
  });
});

describe("parsePlanSelection", () => {
  it("parses fixed plans with a valid billing period", () => {
    expect(parsePlanSelection("complete", "annual")).toEqual({
      plan: "complete",
      billing: "annual",
    });
    expect(parsePlanSelection("management", "monthly")).toEqual({
      plan: "management",
      billing: "monthly",
    });
  });

  it("keeps fixed plans when billing is missing or invalid", () => {
    expect(parsePlanSelection("management")).toEqual({
      plan: "management",
    });
    expect(parsePlanSelection("management", "weekly")).toEqual({
      plan: "management",
    });
  });

  it("never attaches billing to enterprise", () => {
    expect(parsePlanSelection("enterprise", "annual")).toEqual({
      plan: "enterprise",
    });
  });

  it("rejects unknown or missing plans", () => {
    expect(parsePlanSelection("gold", "annual")).toBeNull();
    expect(parsePlanSelection(undefined, "annual")).toBeNull();
    expect(parsePlanSelection(["management"], "annual")).toBeNull();
  });
});

describe("formatEgp", () => {
  it("always includes the currency for supported locales", () => {
    expect(formatEgp(999, "en")).toContain("999");
    expect(formatEgp(9590, "en")).toContain("9,590");
    expect(formatEgp(9590, "en")).not.toContain(".00");
    expect(formatEgp(999, "ar")).toContain("ج.م");
  });
});

describe("leadSchema plan selection", () => {
  const baseLead = {
    fullName: "Test Academy",
    countryCode: "SA",
    phoneNumber: "500000000",
    academyName: "Test Academy",
    studentCategory: "gulf" as const,
    teacherCount: "16-30" as const,
    currentMethod: "excel-whatsapp" as const,
    biggestChallenge: "student-leakage" as const,
  };

  it("preserves a valid plan and billing period", () => {
    const result = leadSchema.safeParse({
      ...baseLead,
      selectedPlan: "complete",
      billingPeriod: "annual",
    });

    expect(result.success && result.data.selectedPlan).toBe("complete");
    expect(result.success && result.data.billingPeriod).toBe("annual");
  });

  it("strips invalid plan and billing values without rejecting the lead", () => {
    const result = leadSchema.safeParse({
      ...baseLead,
      selectedPlan: "gold",
      billingPeriod: "weekly",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.selectedPlan).toBeUndefined();
      expect(result.data.billingPeriod).toBeUndefined();
    }
  });
});
