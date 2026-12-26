import { getCurrentActor } from "@/lib/authorization";
import { redirect } from "next/navigation";
import SecurityClient from "@/components/dashboard/settings/security/viewer";

export default async function SecurityPage() {
  const actor = await getCurrentActor();
  if (!actor) redirect("/login");

  return <SecurityClient />;
}
