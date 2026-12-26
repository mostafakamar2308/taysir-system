import { getTranslations, setRequestLocale } from "next-intl/server";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import FeaturesHero from "@/components/features/FeaturesHero";
import FeatureOverview from "@/components/features/FeatureOverview";
import FeatureRoles from "@/components/features/FeatureRoles";
import FeatureWorkflow from "@/components/features/FeatureWorkflow";
import FeatureOwnership from "@/components/features/FeatureOwnership";
import FeatureComparison from "@/components/pricing/FeatureComparison";
import FeaturesFinalCta from "@/components/features/FeaturesFinalCta";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({
    locale,
    namespace: "featuresPage.meta",
  });

  return {
    title: t("title"),
    description: t("description"),
  };
}

export default async function FeaturesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <div className="relative min-h-screen max-w-screen overflow-x-hidden">
      <Navbar />
      <main>
        <FeaturesHero />
        <FeatureOverview />
        <FeatureRoles />
        <FeatureWorkflow />
        <FeatureOwnership />
        <section id="comparison" className="py-16 md:py-24">
          <div className="container mx-auto px-4">
            <FeatureComparison />
          </div>
        </section>
        <FeaturesFinalCta />
      </main>
      <Footer />
    </div>
  );
}
