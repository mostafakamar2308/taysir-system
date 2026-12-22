"use client";
import { useState, useMemo } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Search, Users, Lock, Plus } from "lucide-react";
import { Role } from "@/types/user";
import { RoomKind } from "@/wss/types";
import type { ChatRoom } from "./chatLayout";
import { canCreateChat } from "./chatUtils";

interface Props {
  chats: ChatRoom[];
  selectedChat: { id: number; kind: RoomKind } | null;
  onSelect: (id: number, kind: RoomKind) => void;
  onNewChat?: () => void;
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

type ChatFilter =
  | "all"
  | "group"
  | "private"
  | "admin"
  | "supervisor"
  | "tutor"
  | "student";

const FILTER_LABEL_KEYS: Record<ChatFilter, string> = {
  all: "filterAll",
  group: "filterGroups",
  private: "filterPrivate",
  admin: "filterAdmins",
  supervisor: "filterSupervisors",
  tutor: "filterTutors",
  student: "filterStudents",
};

const FILTER_ROLES: Partial<Record<ChatFilter, number>> = {
  admin: Role.Admin,
  supervisor: Role.Supervisor,
  tutor: Role.Tutor,
  student: Role.Student,
};

function getFiltersForRole(role: number): ChatFilter[] {
  if (role === Role.Student) {
    return ["all", "group", "private"];
  }
  if (role === Role.Tutor) {
    return ["all", "supervisor", "group", "private", "student", "admin"];
  }
  if (role === Role.Supervisor) {
    return ["all", "tutor", "group", "private", "student", "admin"];
  }
  if (role === Role.Admin) {
    return ["all", "supervisor", "tutor", "group", "private", "student"];
  }
  return ["all"];
}

export function ChatList({
  chats,
  selectedChat,
  onSelect,
  onNewChat,
  currentUser,
}: Props) {
  const t = useTranslations("Chat");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<ChatFilter>("all");

  const roleFilters = getFiltersForRole(currentUser.role);
  const canCreate = canCreateChat(currentUser.role);

  const filteredChats = useMemo(() => {
    const query = search.trim().toLowerCase();

    return chats.filter((chat) => {
      const matchesSearch =
        !query ||
        chat.title.toLowerCase().includes(query) ||
        chat.participants.some((participant) =>
          participant.name?.toLowerCase().includes(query),
        );

      const filterRole = FILTER_ROLES[roleFilter];
      const matchesFilter =
        roleFilter === "all" ||
        (roleFilter === "group" && chat.kind === "group") ||
        (roleFilter === "private" && chat.kind === "direct") ||
        (filterRole !== undefined &&
          chat.participants.some(
            (participant) => participant.role === filterRole,
          ));

      return matchesSearch && matchesFilter;
    });
  }, [chats, search, roleFilter]);

  const displayTitle = (chat: ChatRoom): string => {
    if (chat.kind === "group") return chat.title || t("unknown");
    const isParticipant = chat.participants.some(
      (participant) => participant.id === currentUser.id,
    );
    if (isParticipant) {
      const other = chat.participants.find(
        (participant) => participant.id !== currentUser.id,
      );
      return other?.name || t("unknown");
    }
    return (
      chat.participants
        .map((participant) => participant.name || t("unknown"))
        .join(` ${t("with")} `) || t("unknown")
    );
  };

  const displayAvatar = (chat: ChatRoom) => {
    if (chat.kind === "group") {
      return { src: null as string | null, name: chat.title || "?" };
    }
    const user =
      chat.participants.find(
        (participant) => participant.id !== currentUser.id,
      ) ?? chat.participants[0];
    return { src: user?.imageUrl || null, name: user?.name || "?" };
  };

  const isUnread = (chat: ChatRoom): boolean => {
    if (chat.messages.length === 0) return false;
    const last = chat.messages[chat.messages.length - 1];
    if (last.senderId === currentUser.id) return false;
    if (chat.kind === "group") {
      if (chat.lastReadMessageId == null) return !last.isRead;
      return last.id > chat.lastReadMessageId;
    }
    return !last.isRead;
  };

  return (
    <div className="flex flex-col h-full w-full">
      <div className="p-4 border-b border-border">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-semibold">{t("title")}</h2>
          {canCreate && onNewChat && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onNewChat}
              className="gap-1"
            >
              <Plus className="h-4 w-4" />
              {t("newChat")}
            </Button>
          )}
        </div>
        <div className="space-y-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t("searchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {roleFilters.map((filter) => (
              <Badge
                key={filter}
                variant={roleFilter === filter ? "default" : "outline"}
                className="cursor-pointer"
                onClick={() => setRoleFilter(filter)}
              >
                {t(FILTER_LABEL_KEYS[filter])}
              </Badge>
            ))}
          </div>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {filteredChats.length === 0 && (
          <div className="p-6 text-center text-sm text-muted-foreground">
            {t("noChatsFound")}
          </div>
        )}
        {filteredChats.map((chat) => {
          const avatar = displayAvatar(chat);
          const isSelected =
            selectedChat?.id === chat.id && selectedChat.kind === chat.kind;
          const unread = isUnread(chat);

          return (
            <button
              key={`${chat.kind}-${chat.id}`}
              onClick={() => onSelect(chat.id, chat.kind)}
              className={`w-full cursor-pointer p-4 md:max-w-xs flex gap-3 hover:bg-accent transition-colors ${
                isSelected ? "bg-accent" : ""
              }`}
            >
              <Avatar className="h-10 w-10">
                {chat.kind === "group" ? (
                  <AvatarFallback className="bg-primary/10 text-primary">
                    <Users className="h-5 w-5" />
                  </AvatarFallback>
                ) : (
                  <>
                    <AvatarImage src={avatar.src || undefined} />
                    <AvatarFallback>
                      {avatar.name?.charAt(0) || "?"}
                    </AvatarFallback>
                  </>
                )}
              </Avatar>
              <div className="flex flex-1 flex-col items-start gap-1 text-sm text-right">
                <div className="flex items-center gap-1.5 font-medium max-w-full">
                  <span className="truncate">{displayTitle(chat)}</span>
                  {chat.isClosed && (
                    <Badge
                      variant="outline"
                      className="text-[10px] px-1 py-0 shrink-0 gap-1"
                    >
                      <Lock className="h-3 w-3" />
                      {t("closed")}
                    </Badge>
                  )}
                </div>
                {chat.kind === "group" && (
                  <div className="text-xs text-muted-foreground">
                    {t("memberCount", { count: chat.participants.length })}
                  </div>
                )}
                <div className="text-muted-foreground w-full">
                  {chat.messages.length > 0
                    ? chat.messages[chat.messages.length - 1].content
                    : t("noMessagesYet")}
                </div>
              </div>
              {unread && (
                <div className="p-2 w-4 h-4 bg-primary rounded-full self-center text-white flex items-center justify-center" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
