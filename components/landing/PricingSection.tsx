"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import BillingToggle from "@/components/pricing/BillingToggle";
import PricingCard from "@/components/pricing/PricingCard";
import PricingFAQ from "@/components/pricing/PricingFAQ";
import { PRICING_PLANS, type BillingPeriod } from "@/lib/pricing";
import { buildRegisterHref } from "@/lib/registerLinks";
import { cn } from "@/lib/utils";

export default function PricingSection() {
  const t = useTranslations("pricing");
  const locale = useLocale();
  const [billingPeriod, setBillingPeriod] =
    useState<BillingPeriod>("monthly");

  return (
    <section id="pricing" className="relative overflow-hidden py-20 md:py-28">
      <div className="pointer-events-none absolute inset-0 bg-muted/30" />
      <div className="pointer-events-none absolute -top-24 start-1/4 h-72 w-72 rounded-full bg-primary/5 blur-3xl" />
      <div className="pointer-events-none absolute bottom-20 end-1/4 h-80 w-80 rounded-full bg-primary/5 blur-3xl" />

      <div className="container relative z-10 mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mx-auto mb-10 max-w-3xl text-center"
        >
          <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
            {t("intro.title")}
          </h2>
          <div className="mx-auto mb-6 h-1 w-16 rounded-full bg-primary" />
          <p className="text-base leading-relaxed text-muted-foreground md:text-lg">
            {t("intro.description")}
          </p>
          <div className="mt-7">
            <BillingToggle
              value={billingPeriod}
              onChange={setBillingPeriod}
            />
          </div>
        </motion.div>

        <div className="grid items-stretch gap-6 pt-3 md:grid-cols-2 xl:grid-cols-4">
          {PRICING_PLANS.map((plan, index) => (
            <PricingCard
              key={plan.id}
              plan={plan}
              billingPeriod={billingPeriod}
              index={index}
            />
          ))}
        </div>

        <PricingFAQ />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mx-auto mt-20 max-w-4xl rounded-3xl border border-primary/20 bg-card p-8 text-center shadow-sm md:p-10"
        >
          <h3 className="mb-3 text-2xl font-bold text-foreground md:text-3xl">
            {t("finalCta.title")}
          </h3>
          <p className="mx-auto mb-7 max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            {t("finalCta.description")}
          </p>
          <Button
            asChild
            size="lg"
            className="h-12 rounded-xl bg-primary px-7 text-base font-semibold text-primary-foreground shadow-primary hover:bg-primary/90"
          >
            <Link href={buildRegisterHref(locale)}>
              {t("finalCta.button")}
              <ArrowLeft
                className={cn(
                  "h-4 w-4",
                  locale !== "ar" && "rotate-180",
                )}
                aria-hidden="true"
              />
            </Link>
          </Button>
        </motion.div>
      </div>
    </section>
  );
}
