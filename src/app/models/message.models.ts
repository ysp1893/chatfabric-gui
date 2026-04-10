export type BackendMessageStatus = 'SENT' | 'DELIVERED' | 'READ';
export type LocalMessageStatus = 'SENDING' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
export type MessageFormat = 'PLAINTEXT_V1' | 'E2EE_V1';

export interface GifItem {
  id: string;
  title: string;
  url: string;
  previewUrl: string;
}

export interface MessageBody {
  clientMessageId: string;
  text?: string;
  gif?: GifItem | null;
  emojis?: string[];
  sentAt: string;
}

export interface EncryptedMessagePayload {
  chatId: number;
  messageFormat: 'E2EE_V1';
  ciphertext: string;
  nonce: string;
  algorithm: string;
  encryptedMessageKey: string;
  signature: string;
  keyVersion: number;
}

export interface MessageResponse {
  id: number;
  chatId: number;
  senderId: number;
  senderUsername: string;
  content?: string | null;
  timestamp: string;
  status: BackendMessageStatus;
  messageFormat?: MessageFormat;
  ciphertext?: string | null;
  nonce?: string | null;
  algorithm?: string | null;
  encryptedMessageKey?: string | null;
  signature?: string | null;
  keyVersion?: number | null;
}

export interface MessageReactionSummary {
  emoji: string;
  count: number;
  reacted: boolean;
}

export interface ChatMessage {
  id?: number;
  chatId: number;
  senderId: number;
  senderUsername: string;
  body: MessageBody;
  timestamp: string;
  status: BackendMessageStatus;
  localStatus: LocalMessageStatus;
  format: MessageFormat;
  isEncrypted: boolean;
  signatureVerified: boolean | null;
  clientMessageId: string;
  reactions: MessageReactionSummary[];
  decryptError?: string | null;
}

export interface MessageDraft {
  text: string;
  gif: GifItem | null;
  emojis: string[];
}
