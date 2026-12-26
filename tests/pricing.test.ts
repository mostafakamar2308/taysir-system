import { describe, expect, it } from "vitest";
import {
  COMPARISON_CATEGORIES,
  PLAN_IDS,
  PRICING_PLANS,
  TRIAL_DURATION_DAYS,
  formatEgp,
  getFixedPlanPricing,
  parsePlanSelection,
} from "@/lib/pricing";
import { leadSchema } from "@/lib/schemas/lead";
import enMessages from "@/locales/en.json";
import arMessages from "@/locales/ar.json";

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

  });
});

describe("pricing plan configuration", () => {
  it("keeps the three public plan prices and removes white label", () => {
    expect(PLAN_IDS).toEqual(["management", "complete", "enterprise"]);
    expect(
      PRICING_PLANS.map((plan) => [plan.id, plan.monthlyPrice]),
    ).toEqual([
      ["management", 999],
      ["complete", 1499],
      ["enterprise", null],
    ]);
  });

  it("marks complete as featured and exposes only active plan columns", () => {
    expect(
      PRICING_PLANS.find((plan) => plan.id === "complete")?.featured,
    ).toBe(true);
    expect(Object.keys(enMessages.pricing.plans)).toEqual([
      "management",
      "complete",
      "enterprise",
    ]);
    expect(Object.keys(arMessages.pricing.plans)).toEqual([
      "management",
      "complete",
      "enterprise",
    ]);
    expect(Object.keys(enMessages.pricing.comparison.planHeader)).not.toContain(
      "whiteLabel",
    );
    expect(Object.keys(arMessages.pricing.comparison.planHeader)).not.toContain(
      "whiteLabel",
    );
  });

  it("keeps white-label-only comparison rows and categories out of public config", () => {
    const categoryIds = COMPARISON_CATEGORIES.map((category) => category.id);
    const featureIds = COMPARISON_CATEGORIES.flatMap((category) =>
      category.features.map((feature) => feature.id),
    );

    expect(categoryIds).not.toContain("brandingSupport");
    expect(categoryIds).toContain("supportAndOnboarding");
    expect(categoryIds).toContain("studentExperience");
    expect(featureIds).not.toContain("academyBranding");
    expect(featureIds).not.toContain("customDomain");
    expect(featureIds).not.toContain("removeBranding");
    expect(featureIds).not.toContain("customPwaIdentity");
    expect(featureIds).not.toContain("prioritySupport");
  });

  it("keeps the core tutor workspace in Management and labels the Complete enhancement", () => {
    const management = PRICING_PLANS.find((plan) => plan.id === "management");
    const complete = PRICING_PLANS.find((plan) => plan.id === "complete");
    const coreRow = COMPARISON_CATEGORIES.flatMap(
      (category) => category.features,
    ).find((feature) => feature.id === "coreTutorWorkspace");
    const enhancedRow = COMPARISON_CATEGORIES.flatMap(
      (category) => category.features,
    ).find((feature) => feature.id === "tutorWorkspace");

    expect(management?.cardFeatures).toContain("coreTutorWorkspace");
    expect(complete?.cardFeatures).toContain("tutorWorkspace");
    expect(coreRow?.availability).toEqual({
      management: "included",
      complete: "included",
      enterprise: "included",
    });
    expect(enhancedRow?.availability).toEqual({
      management: "notIncluded",
      complete: "included",
      enterprise: "included",
    });
    expect(enMessages.pricing.features.tutorWorkspace).toBe(
      "Enhanced tutor workspace (homework, reports & analytics)",
    );
    expect(arMessages.pricing.features.tutorWorkspace).toBe(
      "مساحة عمل معززة للمعلم (الواجبات، التقارير والتحليلات)",
    );
  });

  it("uses a fixed seven-day assisted trial duration", () => {
    expect(TRIAL_DURATION_DAYS).toBe(7);
    expect(enMessages.pricing.faq.items).toContainEqual(
      expect.objectContaining({
        question: "How does the trial work?",
      }),
    );
    const enTrial = enMessages.pricing.faq.items.find(
      (item) => item.question === "How does the trial work?",
    );
    const arTrial = arMessages.pricing.faq.items.find(
      (item) => item.question === "كيف تعمل التجربة؟",
    );
    expect(enTrial?.answer).toContain("7-day trial");
    expect(enTrial?.answer).toContain("read-only");
    expect(arTrial?.answer).toContain("7 أيام");
    expect(arTrial?.answer).toContain("قراءة فقط");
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

  it("rejects unknown, retired, or missing plans", () => {
    expect(parsePlanSelection("gold", "annual")).toBeNull();
    expect(parsePlanSelection("white-label", "annual")).toBeNull();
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

  it("strips the retired white-label plan from lead submissions", () => {
    const result = leadSchema.safeParse({
      ...baseLead,
      selectedPlan: "white-label",
      billingPeriod: "monthly",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.selectedPlan).toBeUndefined();
      expect(result.data.billingPeriod).toBe("monthly");
    }
  });
});
