import db from "@/lib/prisma";
import { user } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Role } from "@/types/user";
import WhatsAppMessagesClient from "@/components/dashboard/waMessages/viewer";

export default async function AdminWhatsAppMessagesPage() {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.SuperAdmin) redirect("/login");

  const academies = await db.academy.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <WhatsAppMessagesClient scope="superadmin" academies={academies} />
    </div>
  );
}