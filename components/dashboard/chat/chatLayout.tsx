"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ChatList } from "./chatList";
import { ChatWindow } from "./chatWindow";
import { FullChatMessage, RoomKind, ServerEvent } from "@/wss/types";
import { cn } from "@/lib/utils";
import { useSearchParams } from "next/navigation";
import { useSocket } from "@/components/providers/socketProvider";

export interface ChatRoom {
  id: number;
  kind: RoomKind;
  tutor: { id: number; name: string | null; imageUrl: string | null };
  student: {
    id: number;
    name: string | null;
    imageUrl: string | null;
  } | null;
  groupId?: number;
  groupTitle?: string | null;
  members?: { id: number; name: string | null; imageUrl: string | null }[] | null;
  lastReadMessageId?: number | null;
  messages: FullChatMessage[];
  isClosed: boolean;
  updatedAt: Date;
}

interface Props {
  chats: ChatRoom[];
  currentUser: {
    id: number;
    email: string;
    name: string;
    role: number;
    academyId?: number;
    tutorId?: number;
    studentId?: number;
  };
}

export function ChatLayout({ chats: initialChats, currentUser }: Props) {
  const t = useTranslations("Chat");
  const searchParams = useSearchParams();
  const { socket } = useSocket();
  const roomIdParam = searchParams.get("room")
    ? Number(searchParams.get("room"))
    : null;

  const [chats, setChats] = useState<ChatRoom[]>(initialChats);
  const [selectedChatId, setSelectedChatId] = useState<number | null>(
    roomIdParam || (initialChats.length > 0 ? initialChats[0].id : null),
  );

  useEffect(() => {
    if (!socket) return;
    const handleRoomStatus = (payload: {
      roomId: number;
      kind: RoomKind;
      isClosed: boolean;
    }) => {
      setChats((prev) =>
        prev.map((chat) =>
          chat.id === payload.roomId && chat.kind === payload.kind
            ? { ...chat, isClosed: payload.isClosed }
            : chat,
        ),
      );
    };
    socket.on(ServerEvent.RoomStatusChanged, handleRoomStatus);
    return () => {
      socket.off(ServerEvent.RoomStatusChanged, handleRoomStatus);
    };
  }, [socket]);

  const [mobileChatOpen, setMobileChatOpen] = useState(false);

  const handleSelect = (id: number) => {
    setSelectedChatId(id);
    setMobileChatOpen(true);
  };

  const handleBack = () => {
    setMobileChatOpen(false);
  };

  const selectedChat = chats.find((c) => c.id === selectedChatId);

  return (
    <div
      dir="rtl"
      className="flex h-[calc(88vh)] md:h-[calc(100vh-4rem)] bg-background"
    >
      <div
        className={cn(
          "flex flex-col border-r border-border bg-card h-full",
          "md:w-80 md:flex",
          mobileChatOpen ? "hidden md:flex" : "flex flex-1 md:flex-none",
        )}
      >
        <ChatList
          chats={chats}
          selectedChatId={selectedChatId}
          onSelect={handleSelect}
          currentUser={currentUser}
        />
      </div>
      <div
        className={cn(
          "flex-1 flex flex-col border-l border-border",
          mobileChatOpen ? "flex" : "hidden md:flex",
        )}
      >
        {selectedChat ? (
          <ChatWindow
            roomId={selectedChat.id}
            kind={selectedChat.kind}
            userId={currentUser.id}
            chat={selectedChat}
            currentUser={currentUser}
            onBack={handleBack}
            showBackButton={true}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            {t("selectChatPlaceholder")}
          </div>
        )}
      </div>
    </div>
  );
}
