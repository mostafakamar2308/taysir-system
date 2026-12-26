"use client";

import { useTranslations } from "next-intl";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

interface FaqItem {
  question: string;
  answer: string;
}

export default function PricingFAQ() {
  const t = useTranslations("pricing.faq");
  const items = t.raw("items") as FaqItem[];

  return (
    <div className="mx-auto mt-20 max-w-3xl">
      <h3 className="mb-6 text-center text-2xl font-bold text-foreground md:text-3xl">
        {t("title")}
      </h3>
      <div className="rounded-2xl border border-border bg-card px-5 shadow-sm md:px-8">
        <Accordion type="single" collapsible>
          {items.map((item, index) => (
            <AccordionItem
              key={index}
              value={`item-${index}`}
              className="last:border-b-0"
            >
              <AccordionTrigger className="py-5 text-start text-sm font-bold text-foreground hover:no-underline md:text-base">
                {item.question}
              </AccordionTrigger>
              <AccordionContent className="pb-5 text-sm leading-relaxed text-muted-foreground">
                {item.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </div>
  );
}
