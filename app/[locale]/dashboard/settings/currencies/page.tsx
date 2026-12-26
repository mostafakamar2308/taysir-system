import { user } from "@/lib/auth";
import { redirect, notFound } from "next/navigation";
import { Role } from "@/types/user";
import { getAcademySettings } from "@/actions/academySettings";
import CurrenciesClient from "@/components/dashboard/settings/currencies/viewer";
import { getAcademyEntitlements } from "@/lib/entitlements";

export default async function CurrenciesPage() {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.Admin || !currentUser.academyId)
    redirect("/login");

  const entitlements = await getAcademyEntitlements(currentUser.academyId);
  if (!entitlements.features.has("multiCurrencySupport")) {
    return (
      <div className="p-6 text-center text-muted-foreground">
        تعدد العملات متاح في باقة Complete أو Enterprise. قم بالترقية لاستخدام
        هذه الميزة.
      </div>
    );
  }

  const settingsRes = await getAcademySettings(currentUser.academyId);
  if (!settingsRes.ok) notFound();
  const settings = settingsRes.data;

  return (
    <CurrenciesClient
      initialCurrencies={settings.currencies}
      defaultCurrencyId={settings.defaultCurrencyId}
      academyId={currentUser.academyId}
    />
  );
}
