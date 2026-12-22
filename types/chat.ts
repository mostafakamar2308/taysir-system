import type { FullChatMessage, RoomKind } from "@/wss/types";

export interface ChatParticipant {
  id: number;
  name: string | null;
  imageUrl: string | null;
  role: number;
}

export interface ChatRoomView {
  id: number;
  kind: RoomKind;
  title: string;
  participants: ChatParticipant[];
  groupId?: number;
  lastReadMessageId?: number | null;
  messages: FullChatMessage[];
  isClosed: boolean;
  updatedAt: Date;
}

export interface ChatAccount {
  id: number;
  name: string | null;
  username: string | null;
  role: number;
  phone: string | null;
  groups: string[];
}
