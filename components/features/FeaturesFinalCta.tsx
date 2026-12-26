"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildRegisterHref } from "@/lib/registerLinks";
import { cn } from "@/lib/utils";

export default function FeaturesFinalCta() {
  const t = useTranslations("featuresPage.finalCta");
  const locale = useLocale();
  const isRTL = locale === "ar";

  return (
    <section className="relative overflow-hidden py-16 md:py-24">
      <div className="container mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="relative overflow-hidden rounded-3xl bg-primary px-6 py-12 text-center shadow-primary md:px-12 md:py-16"
        >
          <div
            className="pointer-events-none absolute -top-16 start-10 h-48 w-48 rounded-full bg-primary-foreground/10 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-20 end-10 h-56 w-56 rounded-full bg-primary-foreground/10 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 mx-auto max-w-2xl">
            <h2 className="mb-4 text-2xl font-bold text-primary-foreground md:text-4xl">
              {t("title")}
            </h2>
            <p className="mb-8 text-sm leading-relaxed text-primary-foreground/85 md:text-base">
              {t("description")}
            </p>
            <Button
              asChild
              size="lg"
              className="h-12 rounded-xl bg-primary-foreground px-7 text-base font-semibold text-primary hover:bg-primary-foreground/90"
            >
              <Link href={buildRegisterHref(locale)}>
                {t("primaryCta")}
                <ArrowLeft
                  className={cn("h-4 w-4", !isRTL && "rotate-180")}
                  aria-hidden="true"
                />
              </Link>
            </Button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
