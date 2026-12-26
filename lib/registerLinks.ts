import { getPathname } from "@/i18n/navigation";
import type { PlanSelection } from "@/lib/pricing";

export function buildRegisterHref(
  locale: string,
  selection?: PlanSelection | null,
): string {
  const query: Record<string, string> = {};

  if (!selection) {
    return getPathname({
      locale: locale as "ar" | "en",
      href: "/register",
    });
  }

  query.plan = selection.plan;
  if (selection.billing && selection.plan !== "enterprise") {
    query.billing = selection.billing;
  }

  return getPathname({
    locale: locale as "ar" | "en",
    href: {
      pathname: "/register",
      query,
    },
  });
}

export function buildLocalizedHref(
  locale: string,
  pathname: string,
  query?: Record<string, string>,
): string {
  return getPathname({
    locale: locale as "ar" | "en",
    href: query ? { pathname, query } : pathname,
  });
}
