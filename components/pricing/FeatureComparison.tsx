"use client";

import { Fragment } from "react";
import { useTranslations } from "next-intl";
import {
  Check,
  FileText,
  Minus,
  SlidersHorizontal,
} from "lucide-react";
import {
  COMPARISON_CATEGORIES,
  PLAN_IDS,
  PRICING_PLANS,
  type ComparisonAvailability,
} from "@/lib/pricing";
import { cn } from "@/lib/utils";

const PLAN_BY_ID = Object.fromEntries(
  PRICING_PLANS.map((plan) => [plan.id, plan]),
) as Record<(typeof PLAN_IDS)[number], (typeof PRICING_PLANS)[number]>;

export default function FeatureComparison() {
  const t = useTranslations("pricing");

  const availabilityLabel = (status: ComparisonAvailability) =>
    t(`comparison.legend.${status}`);

  const renderAvailability = (status: ComparisonAvailability) => {
    const label = availabilityLabel(status);

    if (status === "included") {
      return (
        <span
          className="inline-flex items-center justify-center"
          title={label}
        >
          <Check className="h-5 w-5 text-primary" aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </span>
      );
    }

    if (status === "notIncluded") {
      return (
        <span
          className="inline-flex items-center justify-center"
          title={label}
        >
          <Minus
            className="h-4 w-4 text-muted-foreground/60"
            aria-hidden="true"
          />
          <span className="sr-only">{label}</span>
        </span>
      );
    }

    if (status === "onRequest") {
      return (
        <span className="inline-flex items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground">
          <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
          {label}
        </span>
      );
    }

    return (
      <span className="inline-flex items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground">
        <SlidersHorizontal className="h-3 w-3 shrink-0" aria-hidden="true" />
        {label}
      </span>
    );
  };

  return (
    <div>
      <div className="mb-6 max-w-2xl">
        <h3 className="mb-2 text-2xl font-bold text-foreground md:text-3xl">
          {t("comparison.title")}
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground md:text-base">
          {t("comparison.description")}
        </p>
      </div>

      <div
        role="list"
        aria-label={t("comparison.legendLabel")}
        className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground"
      >
        <div role="listitem" className="inline-flex items-center gap-1.5">
          <Check className="h-4 w-4 text-primary" aria-hidden="true" />
          {availabilityLabel("included")}
        </div>
        <div role="listitem" className="inline-flex items-center gap-1.5">
          <Minus
            className="h-4 w-4 text-muted-foreground/60"
            aria-hidden="true"
          />
          {availabilityLabel("notIncluded")}
        </div>
        <div role="listitem" className="inline-flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          {availabilityLabel("onRequest")}
        </div>
        <div role="listitem" className="inline-flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          {availabilityLabel("custom")}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full min-w-[780px] border-collapse text-start text-sm">
          <caption className="sr-only">
            {t("comparison.title")} — {t("comparison.description")}
          </caption>
          <thead>
            <tr className="bg-muted/70">
              <th
                scope="col"
                className="sticky start-0 z-20 min-w-[240px] bg-muted px-4 py-3.5 text-start text-xs font-bold uppercase tracking-wide text-muted-foreground"
              >
                {t("comparison.featureColumn")}
              </th>
              {PLAN_IDS.map((planId) => (
                <th
                  key={planId}
                  scope="col"
                  className={cn(
                    "min-w-[120px] px-3 py-3.5 text-center text-xs font-bold text-foreground",
                    planId === "complete" && "text-primary",
                  )}
                >
                  {t(
                    `comparison.planHeader.${PLAN_BY_ID[planId].translationKey}`,
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMPARISON_CATEGORIES.map((category) => (
              <Fragment key={category.id}>
                <tr className="border-t border-border bg-muted/40">
                  <th
                    scope="colgroup"
                    colSpan={PLAN_IDS.length + 1}
                    className="px-4 py-2.5 text-start text-xs font-bold uppercase tracking-wide text-foreground"
                  >
                    {t(`comparison.categories.${category.id}`)}
                  </th>
                </tr>
                {category.features.map((feature) => (
                  <tr
                    key={feature.id}
                    className="border-t border-border/70 transition-colors hover:bg-muted/20"
                  >
                    <th
                      scope="row"
                      className="sticky start-0 z-10 bg-card px-4 py-3 text-start font-medium text-foreground"
                    >
                      {t(`features.${feature.id}`)}
                    </th>
                    {PLAN_IDS.map((planId) => (
                      <td
                        key={planId}
                        className="px-3 py-3 text-center align-middle"
                      >
                        {renderAvailability(feature.availability[planId])}
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
