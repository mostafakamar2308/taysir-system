import { user } from "@/lib/auth";
import { redirect, notFound } from "next/navigation";
import { Role } from "@/types/user";
import WhatsAppMessagesClient from "@/components/dashboard/waMessages/viewer";

export default async function WhatsAppMessagesPage() {
  const currentUser = await user();
  if (!currentUser || !currentUser.academyId) redirect("/login");
  if (currentUser.role !== Role.Admin) notFound();

  return (
    <div className="space-y-6">
      <WhatsAppMessagesClient scope="admin" />
    </div>
  );
}