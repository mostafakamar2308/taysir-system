import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import enMessages from "@/locales/en.json";
import arMessages from "@/locales/ar.json";
import { constructWhatsAppMessage } from "@/lib/whatsapp-templates";

const bannedPublicClaims: Array<[string, RegExp]> = [
  ["White Label offer", /white.?label|باقة الهوية الكاملة/i],
  ["parent login or portal", /parent.{0,30}(login|portal)|(login|portal).{0,30}parent|بوابة.{0,20}(ولي|أولياء)|(ولي|أولياء).{0,20}(تسجيل الدخول|بوابة)/i],
  [
    "30-day trial",
    /30[- ]day (free )?trial|full 30[- ]day trial|trial (lasts|is|runs) 30 days|تجربة.{0,12}30 يوم|فترة تجريبية.{0,12}(شهر|30 يوم)/i,
  ],
  ["Smart Schedule auto-notify", /Smart Schedule|إشعارات.{0,20}تغيير.{0,20}الجدول|بيتحدث لحظياً/i],
  ["auto-registration and payment promise", /auto-registration link|تسجيل تلقائي|booking and payment confirmation|تأكيد الدفع خلال دقائق/i],
  ["infallible automation", /never errs|نظام آلي لا يخطئ/i],
  ["unverified finance dashboard claim", /LTV,\s*CAC,\s*Cashflow/i],
  [
    "absolute protection or immediacy",
    /protect(s|ing)? .{0,30}forever|يحمي.{0,30}للأبد|في ثواني|calculates teacher salaries instantly|ويحسب رواتب المعلمين فورياً/i,
  ],
  [
    "absolute monitoring or prevention promise",
    /fully supervised and monitored|preventing personal number exchanges and eliminating|تحت إشراف ومراقبة الإدارة تماماً|لمنع تبادل الأرقام الشخصية والقضاء على سرقة الطلاب للأبد/i,
  ],
];

function flattenStrings(value: unknown, path = ""): Array<[string, string]> {
  if (typeof value === "string") return [[path, value]];
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      flattenStrings(item, `${path}[${index}]`),
    );
  }
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) =>
      flattenStrings(child, path ? `${path}.${key}` : key),
    );
  }
  return [];
}

describe("public copy guardrails", () => {
  it.each([
    ["English", enMessages],
    ["Arabic", arMessages],
  ])("contains no prohibited public claims in %s locales", (_, messages) => {
    const violations = flattenStrings(messages).flatMap(([path, value]) =>
      bannedPublicClaims
        .filter(([, pattern]) => pattern.test(value))
        .map(([label]) => `${label}: ${path} => ${value}`),
    );

    expect(violations).toEqual([]);
  });

  it("keeps the public feature labels aligned with shipped behavior", () => {
    const enFeatures = enMessages.features.items;
    const enSchedule = enFeatures.find(
      (item) => item.title === "Organized Schedules & Reminders",
    );
    const arSchedule = arMessages.features.items.find(
      (item) => item.title === "جداول وتذكيرات منظمة",
    );
    const enReports = enFeatures.find(
      (item) => item.title === "Daily Report Reminders",
    );
    const arReports = arMessages.features.items.find(
      (item) => item.title === "تذكيرات يومية للتقارير",
    );

    expect(enSchedule?.description).toContain(
      "changes appear on the timetable",
    );
    expect(arSchedule?.description).toContain("تظهر التغييرات في الجدول");
    expect(enReports?.description).toContain("daily automatic reminder");
    expect(arReports?.description).toContain("تذكير يومي تلقائي");
    expect(enMessages.hero.after.items).not.toContain(
      "Organized communication automatically",
    );
    expect(arMessages.hero.after.items).not.toContain(
      "تواصل تلقائي مع أولياء الأمور",
    );
  });

  it("keeps 7-day assisted trial copy in English and Arabic", () => {
    const enTrial = enMessages.howItWorks.steps.find(
      (step) => step.title === "7-day assisted trial",
    );
    const arTrial = arMessages.howItWorks.steps.find(
      (step) => step.title === "تجربة 7 أيام بمساعدة الفريق",
    );

    expect(enTrial?.description).toContain("7-day trial");
    expect(enTrial?.description).toContain("payment is arranged manually");
    expect(enTrial?.description).toContain("read-only access");
    expect(arTrial?.description).toContain("7 أيام");
    expect(arTrial?.description).toContain("الدفع يدوياً");
    expect(arTrial?.description).toContain("قراءة فقط");
  });

  it("keeps sales WhatsApp templates truthful for every challenge", () => {
    const challenges = [
      "student-leakage",
      "financial-chaos",
      "schedule-chaos",
      "professional-appearance",
    ];
    const messages = [
      ...challenges.map((challenge) =>
        constructWhatsAppMessage("Test", challenge, "A"),
      ),
      constructWhatsAppMessage("Test", "financial-chaos", "C"),
    ];

    for (const message of messages) {
      for (const [label, pattern] of bannedPublicClaims) {
        expect(pattern.test(message), label).toBe(false);
      }
    }

    for (const message of messages.slice(0, -1)) {
      expect(message).toContain("تجربة 7 أيام بمساعدة الفريق");
    }
  });

  it("wires trial creation and admin wording to the 7-day policy", () => {
    const actionSource = readFileSync(
      resolve(process.cwd(), "actions/academy.ts"),
      "utf8",
    );
    const adminViewerSource = readFileSync(
      resolve(
        process.cwd(),
        "components/dashboard/admin/academies/viewer.tsx",
      ),
      "utf8",
    );

    expect(actionSource).toContain("dayjs().add(TRIAL_DURATION_DAYS, \"day\")");
    expect(actionSource).not.toContain(
      "dayjs().add(plan.billingPeriod, \"day\")",
    );
    expect(adminViewerSource).toContain("تجربة 7 أيام بمساعدة الفريق");
    expect(adminViewerSource).not.toContain("فترة تجريبية مجانية لمدة شهر");
  });
});
