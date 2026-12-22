"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ChatList } from "./chatList";
import { ChatWindow } from "./chatWindow";
import { NewChatDialog } from "./newChatDialog";
import { RoomKind, ServerEvent } from "@/wss/types";
import { cn } from "@/lib/utils";
import { useSearchParams } from "next/navigation";
import { useSocket } from "@/components/providers/socketProvider";
import type { ChatRoomView } from "@/types/chat";

export type ChatRoom = ChatRoomView;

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

type RoomSelection = { id: number; kind: RoomKind };

export function ChatLayout({ chats: initialChats, currentUser }: Props) {
  const t = useTranslations("Chat");
  const searchParams = useSearchParams();
  const { socket } = useSocket();

  const roomParam = searchParams.get("room");
  const kindParam = searchParams.get("kind");
  const initialRoomId = roomParam ? Number(roomParam) : null;
  const initialKind: RoomKind | null =
    kindParam === "group" ? "group" : kindParam ? "direct" : null;
  const initialSelected =
    initialRoomId && Number.isFinite(initialRoomId)
      ? initialChats.find(
          (chat) =>
            chat.id === initialRoomId &&
            (!initialKind || chat.kind === initialKind),
        )
      : undefined;
  const defaultSelected = initialSelected ?? initialChats[0] ?? null;

  const [chats, setChats] = useState<ChatRoom[]>(initialChats);
  const [selection, setSelection] = useState<RoomSelection | null>(
    defaultSelected
      ? { id: defaultSelected.id, kind: defaultSelected.kind }
      : null,
  );
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);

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

  const handleSelect = (id: number, kind: RoomKind) => {
    setSelection({ id, kind });
    setMobileChatOpen(true);
  };

  const handleChatCreated = (room: ChatRoom) => {
    setChats((prev) => {
      const exists = prev.some(
        (chat) => chat.id === room.id && chat.kind === room.kind,
      );
      if (!exists) return [room, ...prev];
      return prev.map((chat) =>
        chat.id === room.id && chat.kind === room.kind ? room : chat,
      );
    });
    setSelection({ id: room.id, kind: room.kind });
    setMobileChatOpen(true);
  };

  const handleBack = () => {
    setMobileChatOpen(false);
  };

  const selectedChat = selection
    ? chats.find(
        (chat) => chat.id === selection.id && chat.kind === selection.kind,
      )
    : undefined;

  return (
    <>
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
            selectedChat={selection}
            onSelect={handleSelect}
            onNewChat={() => setNewChatOpen(true)}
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
      <NewChatDialog
        open={newChatOpen}
        onOpenChange={setNewChatOpen}
        onCreated={handleChatCreated}
      />
    </>
  );
}
