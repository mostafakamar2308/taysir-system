import { user } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ChatLayout } from "@/components/dashboard/chat/chatLayout";
import { getChatsForUser } from "@/actions/chat";

export default async function ChatPage() {
  const currentUser = await user();
  if (!currentUser) redirect("/login");

  const chatsRes = await getChatsForUser();
  if (!chatsRes.ok) {
    return (
      <div className="p-6 text-center text-muted-foreground">
        {chatsRes.error || "المحادثات غير متاحة في باقتك الحالية."}
      </div>
    );
  }

  return <ChatLayout chats={chatsRes.data} currentUser={currentUser} />;
}
