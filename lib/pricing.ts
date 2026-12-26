export const PLAN_IDS = [
  "management",
  "complete",
  "white-label",
  "enterprise",
] as const;

export type PlanId = (typeof PLAN_IDS)[number];

export const BILLING_PERIODS = ["monthly", "annual"] as const;

export type BillingPeriod = (typeof BILLING_PERIODS)[number];

export const ANNUAL_DISCOUNT_RATE = 0.2;
export const ANNUAL_MONTHS = 12;

export type PlanAvailability = "available" | "custom";

export interface PricingPlanConfig {
  id: PlanId;
  translationKey: "management" | "complete" | "whiteLabel" | "enterprise";
  monthlyPrice: number | null;
  featured: boolean;
  availability: PlanAvailability;
  includes?: PlanId;
  cardFeatures: string[];
  extraFeatures: string[];
  enterpriseExamples?: string[];
}

export const PRICING_PLANS: PricingPlanConfig[] = [
  {
    id: "management",
    translationKey: "management",
    monthlyPrice: 999,
    featured: false,
    availability: "available",
    cardFeatures: [
      "studentManagement",
      "tutorManagement",
      "recurringScheduling",
      "attendance",
      "sessionReports",
      "studentSubscriptionManagement",
      "tutorEarnings",
    ],
    extraFeatures: [
      "groupManagement",
      "scheduling",
      "revenueReports",
      "expenseManagement",
      "operationalDashboard",
      "whatsappReminders",
      "standardSupport",
    ],
  },
  {
    id: "complete",
    translationKey: "complete",
    monthlyPrice: 1499,
    featured: true,
    availability: "available",
    includes: "management",
    cardFeatures: [
      "studentPortal",
      "tutorWorkspace",
      "internalDirectChat",
      "homeworkAndAssignments",
      "studentLearningReports",
      "pwaInstallation",
      "advancedOperationalAnalytics",
    ],
    extraFeatures: [
      "pushNotifications",
      "multiCurrencySupport",
      "whatsappCommunicationManagement",
      "deliveryTracking",
    ],
  },
  {
    id: "white-label",
    translationKey: "whiteLabel",
    monthlyPrice: 1999,
    featured: false,
    availability: "available",
    includes: "complete",
    cardFeatures: [
      "customDomain",
      "removeBranding",
      "customPwaIdentity",
      "customStudentBranding",
      "prioritySupport",
      "dedicatedOnboarding",
    ],
    extraFeatures: [],
  },
  {
    id: "enterprise",
    translationKey: "enterprise",
    monthlyPrice: null,
    featured: false,
    availability: "custom",
    cardFeatures: [],
    extraFeatures: [],
    enterpriseExamples: [
      "customCapacityLimits",
      "customIntegrationReview",
      "multipleAcademyOperations",
      "dedicatedOnboardingImplementation",
      "specialCommercialArrangements",
    ],
  },
];

export const FIXED_PRICING_PLANS = PRICING_PLANS.filter(
  (plan): plan is PricingPlanConfig & { monthlyPrice: number } =>
    plan.monthlyPrice !== null,
);

export const ENTERPRISE_PLAN = PRICING_PLANS.find(
  (plan) => plan.id === "enterprise",
)!;

export type ComparisonAvailability =
  | "included"
  | "notIncluded"
  | "onRequest"
  | "custom";

export interface ComparisonFeatureConfig {
  id: string;
  availability: Record<PlanId, ComparisonAvailability>;
}

export interface ComparisonCategoryConfig {
  id: string;
  features: ComparisonFeatureConfig[];
}

const allIncluded: Record<PlanId, ComparisonAvailability> = {
  management: "included",
  complete: "included",
  "white-label": "included",
  enterprise: "included",
};

const completeAndAbove: Record<PlanId, ComparisonAvailability> = {
  management: "notIncluded",
  complete: "included",
  "white-label": "included",
  enterprise: "included",
};

const brandingAndSupport: Record<PlanId, ComparisonAvailability> = {
  management: "notIncluded",
  complete: "notIncluded",
  "white-label": "included",
  enterprise: "custom",
};

const onRequestAll: Record<PlanId, ComparisonAvailability> = {
  management: "onRequest",
  complete: "onRequest",
  "white-label": "onRequest",
  enterprise: "onRequest",
};

export const COMPARISON_CATEGORIES: ComparisonCategoryConfig[] = [
  {
    id: "academyOperations",
    features: [
      { id: "studentManagement", availability: allIncluded },
      { id: "tutorManagement", availability: allIncluded },
      { id: "supervisorManagement", availability: completeAndAbove },
      { id: "groupManagement", availability: allIncluded },
      { id: "scheduling", availability: allIncluded },
      { id: "recurringScheduling", availability: allIncluded },
      { id: "attendance", availability: allIncluded },
      { id: "sessionManagement", availability: allIncluded },
      { id: "sessionReports", availability: allIncluded },
      { id: "trialToSubscriptionPipeline", availability: allIncluded },
    ],
  },
  {
    id: "financialManagement",
    features: [
      { id: "studentSubscriptionManagement", availability: allIncluded },
      { id: "studentPaymentRecording", availability: allIncluded },
      { id: "overdueRevenueTracking", availability: allIncluded },
      { id: "revenueReports", availability: allIncluded },
      { id: "expenseManagement", availability: allIncluded },
      { id: "costCenters", availability: allIncluded },
      { id: "tutorEarnings", availability: allIncluded },
      { id: "teacherPaymentTracking", availability: allIncluded },
      { id: "financialKpis", availability: completeAndAbove },
      { id: "multiCurrencySupport", availability: completeAndAbove },
    ],
  },
  {
    id: "communicationAutomation",
    features: [
      { id: "internalDirectChat", availability: completeAndAbove },
      { id: "groupChat", availability: completeAndAbove },
      { id: "whatsappConnection", availability: allIncluded },
      { id: "whatsappReminders", availability: allIncluded },
      { id: "bulkMessages", availability: completeAndAbove },
      { id: "deliveryTracking", availability: completeAndAbove },
      { id: "automatedSessionReminders", availability: allIncluded },
      { id: "automatedReportReminders", availability: allIncluded },
      { id: "pushNotifications", availability: completeAndAbove },
    ],
  },
  {
    id: "studentParentExperience",
    features: [
      { id: "studentPortal", availability: completeAndAbove },
      { id: "scheduleVisibility", availability: completeAndAbove },
      { id: "paymentPlanVisibility", availability: completeAndAbove },
      { id: "portalSessionReports", availability: completeAndAbove },
      { id: "homework", availability: completeAndAbove },
      { id: "assignmentUploads", availability: completeAndAbove },
      { id: "recordingLinks", availability: completeAndAbove },
      { id: "pwaInstallation", availability: completeAndAbove },
    ],
  },
  {
    id: "analyticsData",
    features: [
      { id: "operationalDashboard", availability: allIncluded },
      { id: "tutorPerformanceMetrics", availability: completeAndAbove },
      { id: "sessionAnalytics", availability: completeAndAbove },
      { id: "revenueExpenseAnalytics", availability: completeAndAbove },
      { id: "retentionMetrics", availability: completeAndAbove },
      { id: "csvExports", availability: allIncluded },
      { id: "fullExcelExport", availability: onRequestAll },
    ],
  },
  {
    id: "brandingSupport",
    features: [
      { id: "standardAcademyExperience", availability: allIncluded },
      { id: "academyBranding", availability: brandingAndSupport },
      { id: "customDomain", availability: brandingAndSupport },
      { id: "removeBranding", availability: brandingAndSupport },
      { id: "customPwaIdentity", availability: brandingAndSupport },
      { id: "standardSupport", availability: allIncluded },
      {
        id: "prioritySupport",
        availability: brandingAndSupport,
      },
      { id: "onboardingMigrationAssistance", availability: allIncluded },
    ],
  },
];

export interface FixedPlanPricing {
  monthlyPrice: number;
  monthlyTotal: number;
  annualTotal: number;
  annualMonthlyEquivalent: number;
  annualSavings: number;
}

export function getFixedPlanPricing(monthlyPrice: number): FixedPlanPricing {
  const monthlyTotal = Math.round(monthlyPrice * ANNUAL_MONTHS);
  const annualTotal = Math.round(
    monthlyTotal * (1 - ANNUAL_DISCOUNT_RATE),
  );
  const annualMonthlyEquivalent = Math.round(
    annualTotal / ANNUAL_MONTHS,
  );
  const annualSavings = monthlyTotal - annualTotal;

  return {
    monthlyPrice,
    monthlyTotal,
    annualTotal,
    annualMonthlyEquivalent,
    annualSavings,
  };
}

export function formatEgp(amount: number, locale: string): string {
  const numberLocale = locale === "ar" ? "ar-EG" : "en-EG";
  const fractionDigits = Number.isInteger(amount) ? 0 : 2;

  return new Intl.NumberFormat(numberLocale, {
    style: "currency",
    currency: "EGP",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatNumber(amount: number, locale: string): string {
  const numberLocale = locale === "ar" ? "ar-EG" : "en-EG";
  return new Intl.NumberFormat(numberLocale, {
    maximumFractionDigits: 2,
  }).format(amount);
}

export function isPlanId(value: unknown): value is PlanId {
  return (
    typeof value === "string" &&
    (PLAN_IDS as readonly string[]).includes(value)
  );
}

export function isBillingPeriod(value: unknown): value is BillingPeriod {
  return (
    typeof value === "string" &&
    (BILLING_PERIODS as readonly string[]).includes(value)
  );
}

export interface PlanSelection {
  plan: PlanId;
  billing?: BillingPeriod;
}

export function parsePlanSelection(
  plan: unknown,
  billing?: unknown,
): PlanSelection | null {
  if (!isPlanId(plan)) return null;

  if (plan === "enterprise") {
    return { plan };
  }

  if (isBillingPeriod(billing)) {
    return { plan, billing };
  }

  return { plan };
}
