"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Globe } from "lucide-react";
import { cn } from "@/lib/utils";

function switchLocaleInPath(pathname: string, targetLocale: string): string {
  const segments = pathname.split("/");

  if (segments[1] === "ar" || segments[1] === "en") {
    segments[1] = targetLocale;
    return segments.join("/") || `/${targetLocale}`;
  }

  return pathname === "/"
    ? `/${targetLocale}`
    : `/${targetLocale}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}

interface LanguageSwitcherProps {
  className?: string;
}

export default function LanguageSwitcher({
  className,
}: LanguageSwitcherProps) {
  const locale = useLocale();
  const pathname = usePathname() || "/";
  const t = useTranslations("nav");
  const [suffix, setSuffix] = useState("");

  useEffect(() => {
    const updateSuffix = () => {
      setSuffix(`${window.location.search}${window.location.hash}`);
    };

    updateSuffix();
    window.addEventListener("hashchange", updateSuffix);
    window.addEventListener("popstate", updateSuffix);

    return () => {
      window.removeEventListener("hashchange", updateSuffix);
      window.removeEventListener("popstate", updateSuffix);
    };
  }, [pathname]);

  const targetLocale = locale === "ar" ? "en" : "ar";
  const targetLabel =
    targetLocale === "ar" ? t("arabic") : t("english");
  const href = `${switchLocaleInPath(pathname, targetLocale)}${suffix}`;

  return (
    <Link
      href={href}
      hrefLang={targetLocale}
      lang={targetLocale}
      aria-label={`${t("switchLanguage")}: ${targetLabel}`}
      title={t("switchLanguage")}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-input bg-background px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className,
      )}
    >
      <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{targetLabel}</span>
    </Link>
  );
}
