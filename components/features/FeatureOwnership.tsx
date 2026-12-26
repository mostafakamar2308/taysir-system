"use client";

import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import SectionHeading from "@/components/features/SectionHeading";

const ownershipIcons = [FileSpreadsheet, Download, FileText];

interface OwnershipItem {
  title: string;
  description: string;
}

export default function FeatureOwnership() {
  const t = useTranslations("featuresPage");
  const items = t.raw("ownership.items") as OwnershipItem[];

  return (
    <section
      id="ownership"
      className="border-y border-border bg-muted/30 py-16 md:py-24"
    >
      <div className="container mx-auto px-4">
        <SectionHeading
          eyebrow={t("ownership.eyebrow")}
          title={t("ownership.title")}
          description={t("ownership.description")}
        />

        <div className="grid gap-6 md:grid-cols-3">
          {items.map((item, index) => {
            const Icon = ownershipIcons[index] || FileText;

            return (
              <motion.article
                key={item.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.06 }}
                className="rounded-2xl border border-border bg-card p-6 shadow-sm"
              >
                <div className="mb-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="mb-2 text-lg font-bold text-foreground">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
