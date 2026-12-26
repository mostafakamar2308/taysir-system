"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import LanguageSwitcher from "@/components/landing/LanguageSwitcher";
import { buildLocalizedHref, buildRegisterHref } from "@/lib/registerLinks";
import { cn } from "@/lib/utils";
import logo from "@/assets/logo-transparent-256.png";

const Navbar = () => {
  const t = useTranslations("nav");
  const locale = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathName = usePathname() || "/";
  const normalizedPath = pathName.replace(/\/+$/, "") || "/";

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const isHome =
    normalizedPath === `/${locale}` || normalizedPath === "/";
  const isFeatures = normalizedPath === `/${locale}/features`;
  const homeHref = buildLocalizedHref(locale, "/");
  const featuresHref = buildLocalizedHref(locale, "/features");
  const loginHref = buildLocalizedHref(locale, "/login");
  const registerHref = buildRegisterHref(locale);

  const navLinks = [
    { label: t("home"), href: homeHref, active: isHome },
    { label: t("features"), href: featuresHref, active: isFeatures },
    { label: t("pricing"), href: `${homeHref}#pricing`, active: false },
    {
      label: t("howItWorks"),
      href: `${homeHref}#how-it-works`,
      active: false,
    },
  ];

  const solidHeader = scrolled || isOpen || !isHome;

  return (
    <motion.header
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.5 }}
      className={cn(
        "fixed z-50 w-full transition-shadow",
        solidHeader ? "glass shadow-sm" : "bg-transparent",
      )}
    >
      <div className="container mx-auto px-4">
        <nav className="flex h-16 items-center justify-between gap-3 md:h-20">
          <Link href={homeHref} className="flex shrink-0 items-center gap-2">
            <Image
              loading="eager"
              src={logo}
              width={56}
              height={56}
              alt={t("brand")}
              className="h-12 w-12 sm:h-14 sm:w-14"
            />
            <div className="hidden sm:block">
              <span className="text-lg font-bold text-foreground">
                {t("brand")}
              </span>
            </div>
          </Link>

          <div className="hidden items-center gap-5 md:flex lg:gap-8">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={link.active ? "page" : undefined}
                className={cn(
                  "text-sm font-medium transition-colors hover:text-primary",
                  link.active ? "text-primary" : "text-muted-foreground",
                )}
              >
                {link.label}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher />

            <Link href={loginHref}>
              <Button
                size="sm"
                variant="outline"
                className="h-9 px-2.5 text-xs shadow-primary hover:opacity-90 sm:px-3 sm:text-sm"
              >
                {t("login")}
              </Button>
            </Link>

            <Link href={registerHref} className="hidden md:block">
              <Button
                size="sm"
                className="h-9 bg-primary text-primary-foreground shadow-primary hover:opacity-90"
              >
                {t("joinWaitlist")}
              </Button>
            </Link>

            <button
              type="button"
              onClick={() => setIsOpen((current) => !current)}
              className="-me-1 p-2 text-foreground md:hidden"
              aria-label={
                locale === "ar"
                  ? isOpen
                    ? "إغلاق القائمة"
                    : "فتح القائمة"
                  : isOpen
                    ? "Close menu"
                    : "Open menu"
              }
              aria-expanded={isOpen}
              aria-controls="mobile-menu"
            >
              {isOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </nav>
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="mobile-menu"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-t border-border md:hidden"
          >
            <div className="container mx-auto flex h-[calc(100dvh-4rem)] flex-col justify-between gap-3 px-4 py-4">
              <div className="flex flex-col gap-1 overflow-y-auto">
                {navLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setIsOpen(false)}
                    aria-current={link.active ? "page" : undefined}
                    className={cn(
                      "rounded-lg px-3 py-3 text-base font-medium transition-colors",
                      link.active
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {link.label}
                  </Link>
                ))}
              </div>

              <div className="flex flex-col gap-3 pb-6">
                <Link href={loginHref} onClick={() => setIsOpen(false)}>
                  <Button
                    size="sm"
                    className="h-11 w-full text-base"
                    variant="outline"
                  >
                    {t("login")}
                  </Button>
                </Link>
                <Link
                  href={registerHref}
                  onClick={() => setIsOpen(false)}
                >
                  <Button className="h-11 w-full bg-primary text-base text-primary-foreground">
                    {t("joinWaitlist")}
                  </Button>
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
};

export default Navbar;
