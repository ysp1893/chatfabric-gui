import { PresenceStatus } from './user.models';

export interface ChatParticipant {
  userId: number;
  username: string;
  status?: PresenceStatus;
}

export interface ChatSummaryResponse {
  id: number;
  type: 'PRIVATE';
  createdAt: string;
  participants: ChatParticipant[];
}

export interface Chat {
  id: number;
  type: 'PRIVATE';
  createdAt: string;
  participants: ChatParticipant[];
  title: string;
  subtitle: string;
  avatarSeed: string;
  online: boolean;
  unreadCount: number;
  lastActivityAt?: string;
  lastMessagePreview?: string;
}
