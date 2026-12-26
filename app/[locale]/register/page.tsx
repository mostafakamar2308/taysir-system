import RegisterPageClient from "@/components/register/RegisterPageClient";
import { parsePlanSelection } from "@/lib/pricing";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const planSelection = parsePlanSelection(
    firstParam(params.plan),
    firstParam(params.billing),
  );

  return <RegisterPageClient planSelection={planSelection} />;
}
