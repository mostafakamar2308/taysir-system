"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  formatEgp,
  getFixedPlanPricing,
  type BillingPeriod,
  type PricingPlanConfig,
} from "@/lib/pricing";
import { buildRegisterHref } from "@/lib/registerLinks";
import { cn } from "@/lib/utils";

interface PricingCardProps {
  plan: PricingPlanConfig;
  billingPeriod: BillingPeriod;
  index: number;
}

export default function PricingCard({
  plan,
  billingPeriod,
  index,
}: PricingCardProps) {
  const t = useTranslations("pricing");
  const locale = useLocale();
  const [showExtraFeatures, setShowExtraFeatures] = useState(false);

  const isFeatured = plan.featured;
  const isEnterprise = plan.id === "enterprise";
  const planKey = `plans.${plan.translationKey}`;

  const pricing =
    plan.monthlyPrice !== null
      ? getFixedPlanPricing(plan.monthlyPrice)
      : null;

  const registerHref = buildRegisterHref(locale, {
    plan: plan.id,
    ...(isEnterprise ? {} : { billing: billingPeriod }),
  });

  const featureLabel = (featureId: string) => t(`features.${featureId}`);

  return (
    <motion.article
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.06 }}
      className={cn(
        "relative flex h-full flex-col rounded-3xl border bg-card p-6 transition-all duration-300 xl:p-5 2xl:p-6",
        isFeatured
          ? "border-primary shadow-primary ring-1 ring-primary/25"
          : "border-border hover:border-primary/30 hover:shadow-md",
      )}
    >
      {isFeatured && (
        <div className="absolute -top-3 start-1/2 -translate-x-1/2 rtl:translate-x-1/2">
          <Badge className="gap-1 border-0 bg-primary px-3 py-1 text-primary-foreground shadow-primary">
            <Sparkles className="h-3 w-3" />
            {t("badges.mostPopular")}
          </Badge>
        </div>
      )}

      <div className="mb-4 flex min-h-7 flex-wrap items-center gap-2">
        {!isFeatured && (
          <Badge variant="secondary" className="font-semibold">
            {isEnterprise
              ? t("badges.enterprise")
              : t(`${planKey}.eyebrow`)}
          </Badge>
        )}
        {isFeatured && (
          <Badge variant="secondary" className="font-semibold">
            {t(`${planKey}.eyebrow`)}
          </Badge>
        )}
      </div>

      <h3 className="mb-2 text-2xl font-bold text-foreground">
        {t(`${planKey}.name`)}
      </h3>
      <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
        {t(`${planKey}.description`)}
      </p>

      <div className="mb-6">
        {isEnterprise || !pricing ? (
          <>
            <p className="text-3xl font-extrabold tracking-tight text-foreground">
              {t(`${planKey}.price`)}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {t(`${planKey}.priceNote`)}
            </p>
          </>
        ) : billingPeriod === "annual" ? (
          <>
            <div className="flex flex-wrap items-end gap-x-2 gap-y-1">
              <span className="text-3xl font-extrabold tracking-tight text-foreground 2xl:text-4xl">
                {formatEgp(pricing.annualTotal, locale)}
              </span>
              <span className="pb-1 text-sm text-muted-foreground">
                / {t("card.perYear")}
              </span>
            </div>
            <div className="mt-3 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
              <p>
                {t("card.monthlyEquivalent", {
                  amount: formatEgp(pricing.annualMonthlyEquivalent, locale),
                })}
              </p>
              <p>{t("card.billedAnnually")}</p>
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <span>{t("card.regularAnnual")}:</span>
                <span className="line-through decoration-muted-foreground/70">
                  {formatEgp(pricing.monthlyTotal, locale)}
                </span>
                <Badge className="border-0 bg-emerald-500/10 px-2 py-0 text-[11px] font-bold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300">
                  {t("card.save20")}
                </Badge>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-x-2 gap-y-1">
              <span className="text-3xl font-extrabold tracking-tight text-foreground 2xl:text-4xl">
                {formatEgp(pricing.monthlyPrice, locale)}
              </span>
              <span className="pb-1 text-sm text-muted-foreground">
                / {t("card.perMonth")}
              </span>
            </div>
          </>
        )}
      </div>

      <div className="flex-1">
        {plan.includes && (
          <p className="mb-3 text-xs font-semibold text-primary">
            {t(`${planKey}.includes`)}
          </p>
        )}

        {isEnterprise ? (
          <>
            <p className="mb-3 text-xs font-semibold text-foreground">
              {t(`${planKey}.examplesTitle`)}
            </p>
            <ul className="space-y-2.5">
              {plan.enterpriseExamples?.map((featureId) => (
                <li
                  key={featureId}
                  className="flex items-start gap-2.5 text-sm leading-snug text-muted-foreground"
                >
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>{featureLabel(featureId)}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <ul className="space-y-2.5">
              {plan.cardFeatures.map((featureId) => (
                <li
                  key={featureId}
                  className="flex items-start gap-2.5 text-sm leading-snug text-muted-foreground"
                >
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>{featureLabel(featureId)}</span>
                </li>
              ))}
              {showExtraFeatures &&
                plan.extraFeatures.map((featureId) => (
                  <li
                    key={featureId}
                    className="flex items-start gap-2.5 text-sm leading-snug text-muted-foreground"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>{featureLabel(featureId)}</span>
                  </li>
                ))}
            </ul>

            {plan.extraFeatures.length > 0 && (
              <button
                type="button"
                aria-expanded={showExtraFeatures}
                aria-controls={`extra-features-${plan.id}`}
                onClick={() => setShowExtraFeatures((current) => !current)}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary transition-colors hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {showExtraFeatures
                  ? t("card.hideAllFeatures")
                  : t("card.seeAllFeatures")}
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform",
                    showExtraFeatures && "rotate-180",
                  )}
                />
              </button>
            )}
          </>
        )}
      </div>

      <div className="mt-auto pt-6">
        <Button
          asChild
          className={cn(
            "h-11 w-full whitespace-normal px-4 text-center text-sm font-semibold leading-tight",
            isFeatured
              ? "bg-primary text-primary-foreground shadow-primary hover:bg-primary/90"
              : "border border-primary bg-transparent text-primary hover:bg-primary/5",
          )}
          variant={isFeatured ? "default" : "outline"}
        >
          <Link href={registerHref}>
            <span>{t(`${planKey}.cta`)}</span>
            <ArrowLeft
              className={cn("h-4 w-4 shrink-0", locale !== "ar" && "rotate-180")}
            />
          </Link>
        </Button>
      </div>
    </motion.article>
  );
}
