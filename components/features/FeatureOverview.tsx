"use client";

import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import {
  CalendarDays,
  Check,
  ClipboardCheck,
  LayoutDashboard,
  MessageSquare,
  Smartphone,
  Wallet,
} from "lucide-react";
import SectionHeading from "@/components/features/SectionHeading";

const sectionIcons = [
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

export default function FeatureOverview() {
  const t = useTranslations("featuresPage");
  const sections = t.raw("overview.sections") as OverviewSection[];

  return (
    <section id="overview" className="py-16 md:py-24">
      <div className="container mx-auto px-4">
        <SectionHeading
          eyebrow={t("overview.eyebrow")}
          title={t("overview.title")}
          description={t("overview.description")}
        />

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {sections.map((section, index) => {
            const Icon = sectionIcons[index] || LayoutDashboard;

            return (
              <motion.article
                key={section.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: (index % 3) * 0.06 }}
                className="flex h-full flex-col rounded-2xl border border-border bg-card p-6 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="mb-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="mb-2 text-lg font-bold text-foreground">
                  {section.title}
                </h3>
                <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
                  {section.description}
                </p>
                <ul className="mt-auto space-y-2.5">
                  {section.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex items-start gap-2.5 text-sm leading-snug text-muted-foreground"
                    >
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
