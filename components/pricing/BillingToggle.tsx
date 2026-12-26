"use client";

import { useTranslations } from "next-intl";
import type { BillingPeriod } from "@/lib/pricing";
import { cn } from "@/lib/utils";

interface BillingToggleProps {
  value: BillingPeriod;
  onChange: (value: BillingPeriod) => void;
}

export default function BillingToggle({
  value,
  onChange,
}: BillingToggleProps) {
  const t = useTranslations("pricing");

  return (
    <div className="flex flex-col items-center gap-2">
      <span id="billing-toggle-label" className="sr-only">
        {t("billing.label")}
      </span>
      <div
        role="group"
        aria-labelledby="billing-toggle-label"
        className="inline-flex items-center rounded-full border border-border bg-muted/70 p-1"
      >
        {(["monthly", "annual"] as const).map((period) => {
          const active = value === period;

          return (
            <button
              key={period}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(period)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                active
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(`billing.${period}`)}
              {period === "annual" && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                  {t("billing.save")}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
