"use client";

import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import { Info } from "lucide-react";
import SectionHeading from "@/components/features/SectionHeading";

interface WorkflowStep {
  title: string;
  description: string;
}

export default function FeatureWorkflow() {
  const t = useTranslations("featuresPage");
  const steps = t.raw("workflow.steps") as WorkflowStep[];

  return (
    <section id="workflow" className="py-16 md:py-24">
      <div className="container mx-auto px-4">
        <SectionHeading
          eyebrow={t("workflow.eyebrow")}
          title={t("workflow.title")}
          description={t("workflow.description")}
        />

        <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {steps.map((step, index) => (
            <motion.li
              key={step.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: (index % 3) * 0.06 }}
              className="relative rounded-2xl border border-border bg-card p-6 shadow-sm"
            >
              <div className="mb-4 flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground shadow-primary">
                  {index + 1}
                </span>
                <span
                  className="h-px flex-1 bg-gradient-to-r from-primary/30 to-transparent"
                  aria-hidden="true"
                />
              </div>
              <h3 className="mb-2 text-lg font-bold text-foreground">
                {step.title}
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {step.description}
              </p>
            </motion.li>
          ))}
        </ol>

        <div className="mt-6 flex items-start gap-3 rounded-xl border border-border bg-muted/50 p-4 text-start">
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <p className="text-xs leading-relaxed text-muted-foreground md:text-sm">
            {t("workflow.disclaimer")}
          </p>
        </div>
      </div>
    </section>
  );
}
