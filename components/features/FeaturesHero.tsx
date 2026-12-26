"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarDays,
  ClipboardCheck,
  LayoutDashboard,
  MessageSquare,
  Smartphone,
  Sparkles,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildLocalizedHref, buildRegisterHref } from "@/lib/registerLinks";
import { cn } from "@/lib/utils";

const previewIcons = [
  LayoutDashboard,
  CalendarDays,
  Wallet,
  ClipboardCheck,
  MessageSquare,
  Smartphone,
];

interface OverviewSection {
  title: string;
  description: string;
  bullets: string[];
}

export default function FeaturesHero() {
  const t = useTranslations("featuresPage");
  const locale = useLocale();
  const isRTL = locale === "ar";
  const sections = t.raw("overview.sections") as OverviewSection[];
  const homeHref = buildLocalizedHref(locale, "/");

  return (
    <section className="relative overflow-hidden pb-16 pt-28 md:pb-24 md:pt-36">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-primary/10 via-background to-background" />
      <div className="pointer-events-none absolute -top-24 start-1/4 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 end-10 h-80 w-80 rounded-full bg-primary/5 blur-3xl" />

      <div className="container relative z-10 mx-auto px-4">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-start"
          >
            <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-4 py-1.5 text-sm font-semibold text-primary">
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t("hero.badge")}
            </span>
            <h1 className="mb-5 text-3xl font-extrabold leading-[1.25] tracking-tight text-foreground sm:text-4xl lg:text-5xl">
              {t("hero.title")}
            </h1>
            <p className="mb-8 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
              {t("hero.description")}
            </p>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-xl bg-primary px-7 text-base font-semibold text-primary-foreground shadow-primary hover:bg-primary/90"
              >
                <Link href={buildRegisterHref(locale)}>
                  {t("hero.primaryCta")}
                  <ArrowLeft
                    className={cn("h-4 w-4", !isRTL && "rotate-180")}
                    aria-hidden="true"
                  />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-12 rounded-xl border-primary/30 bg-card px-7 text-base font-semibold text-foreground hover:bg-primary/5"
              >
                <Link href={`${homeHref}#pricing`}>
                  {t("hero.secondaryCta")}
                </Link>
              </Button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="relative"
          >
            <div className="rounded-3xl border border-border bg-card/80 p-4 shadow-xl backdrop-blur-sm md:p-6">
              <div className="mb-4 flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-destructive/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-primary/70" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {sections.slice(0, 6).map((section, index) => {
                  const Icon = previewIcons[index] || LayoutDashboard;
                  return (
                    <div
                      key={section.title}
                      className="flex min-h-[112px] flex-col justify-between gap-3 rounded-2xl border border-border/80 bg-background/80 p-3.5 md:p-4"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <p className="text-xs font-bold leading-snug text-foreground md:text-sm">
                        {section.title}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
