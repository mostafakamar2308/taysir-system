"use client";

import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import {
  Check,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  Users,
} from "lucide-react";
import SectionHeading from "@/components/features/SectionHeading";

const roleIcons = [
  LayoutDashboard,
  ClipboardCheck,
  GraduationCap,
  Users,
];

interface RoleItem {
  title: string;
  description: string;
  points: string[];
}

export default function FeatureRoles() {
  const t = useTranslations("featuresPage");
  const items = t.raw("roles.items") as RoleItem[];

  return (
    <section
      id="roles"
      className="border-y border-border bg-muted/30 py-16 md:py-24"
    >
      <div className="container mx-auto px-4">
        <SectionHeading
          eyebrow={t("roles.eyebrow")}
          title={t("roles.title")}
          description={t("roles.description")}
        />

        <div className="grid gap-6 md:grid-cols-2">
          {items.map((item, index) => {
            const Icon = roleIcons[index] || Users;

            return (
              <motion.article
                key={item.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: (index % 2) * 0.08 }}
                className="flex h-full flex-col rounded-2xl border border-border bg-card p-6 shadow-sm md:p-7"
              >
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-bold text-foreground md:text-xl">
                    {item.title}
                  </h3>
                </div>
                <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
                <ul className="mt-auto space-y-2.5">
                  {item.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2.5 text-sm leading-snug text-muted-foreground"
                    >
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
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
