export type PresenceStatus = 'ONLINE' | 'OFFLINE';

export interface User {
  id: number;
  username: string;
  avatarSeed: string;
}

export interface PresenceEvent {
  userId: number;
  status: PresenceStatus;
}

export interface UserKeyRecord {
  userId?: number;
  keyVersion: number;
  publicEncryptionKey: string;
  publicSigningKey: string;
  createdAt?: string;
}
