"use client";
import { useTranslations } from "next-intl";
import { useChat } from "@/hooks/use-chat";
import { ChatMessageItem } from "./chatMessageItem";
import { ChatInput } from "./chatInput";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Users, ArrowRight, Lock, Unlock, MoreVertical } from "lucide-react";
import { Role } from "@/types/user";
import { AcknowledgeCode, RoomKind } from "@/wss/types";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import type { ChatRoom } from "./chatLayout";
import { chatRoleKey } from "./chatUtils";

interface Props {
  roomId: number;
  kind: RoomKind;
  userId: number;
  chat: ChatRoom;
  currentUser: {
    id: number;
    email: string;
    name: string;
    role: number;
    academyId?: number;
    tutorId?: number;
    studentId?: number;
  };
  onBack?: () => void;
  showBackButton?: boolean;
}

export function ChatWindow({
  roomId,
  kind,
  userId,
  chat,
  currentUser,
  onBack,
  showBackButton,
}: Props) {
  const t = useTranslations("Chat");
  const { toast } = useToast();
  const {
    messages,
    loading,
    typingUsers,
    sendMessage,
    updateMessage,
    deleteMessage,
    markAsRead,
    sendTyping,
    setRoomClosed,
  } = useChat({ roomId, kind, userId, userRole: currentUser.role });

  const isAdmin = currentUser.role === Role.Admin;
  const isClosed = chat.isClosed;
  const isGroup = kind === "group";
  const isParticipant = chat.participants.some(
    (participant) => participant.id === userId,
  );
  const otherParticipant = isParticipant
    ? chat.participants.find((participant) => participant.id !== userId)
    : null;
  const [closeDialogOpen, setCloseDialogOpen] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);

  const handleSetClosed = async (closed: boolean) => {
    setStatusLoading(true);
    try {
      const res = await setRoomClosed(closed);
      if (res.code !== AcknowledgeCode.Success) {
        throw new Error(res.message || t(closed ? "closeError" : "reopenError"));
      }
      toast({
        title: closed ? t("closeSuccess") : t("reopenSuccess"),
      });
      setCloseDialogOpen(false);
    } catch (err) {
      toast({
        title: closed ? t("closeError") : t("reopenError"),
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setStatusLoading(false);
    }
  };

  const headerTitle = (() => {
    if (isGroup) return chat.title || t("unknown");
    if (isParticipant) return otherParticipant?.name || t("unknown");
    return (
      chat.participants
        .map((participant) => participant.name || t("unknown"))
        .join(` ${t("with")} `) || t("unknown")
    );
  })();

  const headerAvatar = (() => {
    if (isGroup) {
      return {
        group: true as const,
        src: null as string | null,
        name: chat.title || "?",
      };
    }
    const user = isParticipant ? otherParticipant : chat.participants[0];
    return {
      group: false as const,
      src: user?.imageUrl || null,
      name: user?.name || "?",
    };
  })();

  const directBadge = (() => {
    if (isGroup) {
      return t("memberCount", { count: chat.participants.length });
    }
    if (isParticipant && otherParticipant) {
      return t(`roles.${chatRoleKey(otherParticipant.role)}`);
    }
    return t("filterPrivate");
  })();

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
  }, [messages.length, loading]);

  return (
    <>
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-border flex items-center gap-3 bg-card">
        {showBackButton && (
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={onBack}
          >
            <ArrowRight className="h-5 w-5" />
          </Button>
        )}
        {headerAvatar.group ? (
          <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <Users className="h-5 w-5" />
          </div>
        ) : (
          <Avatar className="h-10 w-10">
            <AvatarImage src={headerAvatar.src || undefined} />
            <AvatarFallback>
              {headerAvatar.name?.charAt(0) || "?"}
            </AvatarFallback>
          </Avatar>
        )}
        <div>
          <div className="font-semibold">{headerTitle}</div>
          <div className="flex gap-2 items-center">
            <Badge variant="outline" className="text-xs">
              {directBadge}
            </Badge>
            {isClosed && (
              <Badge variant="destructive" className="text-xs gap-1">
                <Lock className="h-3 w-3" />
                {t("closed")}
              </Badge>
            )}
            {typingUsers.size > 0 && (
              <span className="text-xs text-muted-foreground">
                {t("typingIndicator")}
              </span>
            )}
          </div>
        </div>
        {isAdmin && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="ms-auto">
                <MoreVertical className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {isClosed ? (
                <DropdownMenuItem
                  className="gap-2"
                  disabled={statusLoading}
                  onClick={() => void handleSetClosed(false)}
                >
                  <Unlock className="h-4 w-4" />
                  {t("reopenConversation")}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  className="gap-2"
                  onClick={() => setCloseDialogOpen(true)}
                >
                  <Lock className="h-4 w-4" />
                  {t("closeConversation")}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {isClosed && (
        <div className="px-4 py-2 border-b border-border bg-muted/50 text-xs text-muted-foreground flex items-center gap-2">
          <Lock className="h-3.5 w-3.5" />
          <span>
            {isAdmin ? t("closedAdminHint") : t("conversationClosed")}
          </span>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {loading ? (
          <div className="text-center text-muted-foreground">
            {t("loadingMessages")}
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center text-muted-foreground">
            {t("noMessages")}
          </div>
        ) : (
          messages.map((msg) => (
            <ChatMessageItem
              key={msg.id}
              message={msg}
              isOwn={msg.senderId === userId}
              onMarkRead={() => markAsRead(msg.id)}
              onEdit={(text) => updateMessage(msg.id, text)}
              onDelete={() => deleteMessage(msg.id)}
            />
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <ChatInput
        onSend={sendMessage}
        onTyping={sendTyping}
        disabled={isClosed && !isAdmin}
      />
    </div>
    <AlertDialog open={closeDialogOpen} onOpenChange={setCloseDialogOpen}>
      <AlertDialogContent dir="rtl">
        <AlertDialogHeader>
          <AlertDialogTitle>{t("closeConfirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("closeConfirmDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={statusLoading}>
            {t("cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={statusLoading}
            onClick={(e) => {
              e.preventDefault();
              void handleSetClosed(true);
            }}
          >
            {statusLoading ? t("closing") : t("confirmClose")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
