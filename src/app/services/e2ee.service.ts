import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Observable,
  catchError,
  forkJoin,
  from,
  map,
  of,
  switchMap,
  tap,
  firstValueFrom,
} from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import {
  ChatMessage,
  EncryptedMessagePayload,
  MessageBody,
  MessageResponse,
} from '../models/message.models';
import { UserKeyRecord } from '../models/user.models';

interface LocalKeyBundle {
  encryptionPrivateJwk: JsonWebKey;
  encryptionPublicJwk: JsonWebKey;
  signingPrivateJwk: JsonWebKey;
  signingPublicJwk: JsonWebKey;
}

interface WrappedKeyPackage {
  algorithm: string;
  recipients: Array<{
    userId: number;
    keyVersion: number;
    wrappedKey: string;
  }>;
}

@Injectable({ providedIn: 'root' })
export class E2eeService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly encoder = new TextEncoder();
  private readonly decoder = new TextDecoder();
  private readonly keyStoragePrefix = 'chatfabric.e2ee.keys';
  private readonly publicKeyCache = new Map<string, UserKeyRecord>();

  initializeForCurrentUser(): Observable<UserKeyRecord | null> {
    if (!environment.enableE2ee) {
      return of(null);
    }

    const session = this.authService.getSessionSnapshot();

    if (!session) {
      return of(null);
    }

    return this.fetchActiveKey(session.userId).pipe(
      switchMap((activeKey) => {
        if (!activeKey) {
          return this.generateAndRegister(session.userId, 1);
        }

        return this.readLocalBundle(session.userId, activeKey.keyVersion)
          ? of(activeKey)
          : this.generateAndRegister(session.userId, activeKey.keyVersion + 1);
      }),
    );
  }

  encryptMessage(chatId: number, recipientId: number, body: MessageBody): Observable<EncryptedMessagePayload> {
    const session = this.authService.getSessionSnapshot();

    if (!session) {
      throw new Error('Missing authenticated session.');
    }

    return forkJoin([this.fetchActiveKey(session.userId), this.fetchActiveKey(recipientId)]).pipe(
      switchMap(([senderKey, recipientKey]) => {
        if (!senderKey || !recipientKey) {
          throw new Error('Unable to resolve participant keys for encrypted messaging.');
        }

        const localBundle = this.readLocalBundle(session.userId, senderKey.keyVersion);

        if (!localBundle) {
          throw new Error('Missing local private keys for the active account.');
        }

        return from(
          this.buildEncryptedPayload(
            chatId,
            session.userId,
            senderKey,
            recipientId,
            recipientKey,
            localBundle,
            body,
          ),
        );
      }),
    );
  }

  decryptMessage(message: MessageResponse): Observable<ChatMessage> {
    if (!environment.enableE2ee || message.messageFormat !== 'E2EE_V1') {
      return of(this.mapPlaintextMessage(message));
    }

    const session = this.authService.getSessionSnapshot();

    if (!session || !message.encryptedMessageKey || !message.ciphertext || !message.nonce) {
      return of(this.mapEncryptedFallback(message, 'Encrypted payload is incomplete.'));
    }

    return from(this.decryptEncryptedMessage(message, session.userId)).pipe(
      catchError(() =>
        of(
          this.mapEncryptedFallback(
            message,
            'Unable to decrypt on this device. The required private key is not available.',
          ),
        ),
      ),
    );
  }

  fetchActiveKey(userId: number): Observable<UserKeyRecord | null> {
    const cacheKey = `${userId}:active`;
    const cached = this.publicKeyCache.get(cacheKey);

    if (cached) {
      return of(cached);
    }

    return this.http
      .get<UserKeyRecord>(`${environment.apiBaseUrl}/api/keys/${userId}/active`)
      .pipe(
        tap((key) => this.publicKeyCache.set(cacheKey, key)),
        catchError(() => of(null)),
      );
  }

  fetchKeyByVersion(userId: number, version: number): Observable<UserKeyRecord | null> {
    const cacheKey = `${userId}:${version}`;
    const cached = this.publicKeyCache.get(cacheKey);

    if (cached) {
      return of(cached);
    }

    return this.http
      .get<UserKeyRecord>(`${environment.apiBaseUrl}/api/keys/${userId}/versions/${version}`)
      .pipe(
        tap((key) => this.publicKeyCache.set(cacheKey, key)),
        catchError(() => of(null)),
      );
  }

  private async buildEncryptedPayload(
    chatId: number,
    senderId: number,
    senderKey: UserKeyRecord,
    recipientId: number,
    recipientKey: UserKeyRecord,
    localBundle: LocalKeyBundle,
    body: MessageBody,
  ): Promise<EncryptedMessagePayload> {
    const senderPublicEncryption = await this.importRsaPublicKey(senderKey.publicEncryptionKey);
    const recipientPublicEncryption = await this.importRsaPublicKey(recipientKey.publicEncryptionKey);
    const signingPrivateKey = await crypto.subtle.importKey(
      'jwk',
      localBundle.signingPrivateJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign'],
    );

    const aesKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
      'encrypt',
      'decrypt',
    ]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = this.encoder.encode(JSON.stringify(body));
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, plaintext);
    const rawAesKey = await crypto.subtle.exportKey('raw', aesKey);

    const [wrappedForSender, wrappedForRecipient] = await Promise.all([
      crypto.subtle.encrypt({ name: 'RSA-OAEP' }, senderPublicEncryption, rawAesKey),
      crypto.subtle.encrypt({ name: 'RSA-OAEP' }, recipientPublicEncryption, rawAesKey),
    ]);

    const wrappedPackage: WrappedKeyPackage = {
      algorithm: 'RSA-OAEP-256',
      recipients: [
        {
          userId: senderId,
          keyVersion: senderKey.keyVersion,
          wrappedKey: this.arrayBufferToBase64(wrappedForSender),
        },
        {
          userId: recipientId,
          keyVersion: recipientKey.keyVersion,
          wrappedKey: this.arrayBufferToBase64(wrappedForRecipient),
        },
      ],
    };

    const basePayload = {
      chatId,
      ciphertext: this.arrayBufferToBase64(ciphertext),
      nonce: this.uint8ToBase64(iv),
      encryptedMessageKey: this.stringToBase64(JSON.stringify(wrappedPackage)),
      keyVersion: senderKey.keyVersion,
    };

    const signature = await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      signingPrivateKey,
      this.encoder.encode(JSON.stringify(basePayload)),
    );

    return {
      chatId,
      messageFormat: 'E2EE_V1',
      ciphertext: basePayload.ciphertext,
      nonce: basePayload.nonce,
      algorithm: 'AES-GCM/RSA-OAEP-256/ECDSA-P256',
      encryptedMessageKey: basePayload.encryptedMessageKey,
      signature: this.arrayBufferToBase64(signature),
      keyVersion: senderKey.keyVersion,
    };
  }

  private async decryptEncryptedMessage(
    message: MessageResponse,
    currentUserId: number,
  ): Promise<ChatMessage> {
    const wrappedPackage = JSON.parse(this.base64ToString(message.encryptedMessageKey ?? '')) as WrappedKeyPackage;
    const recipientWrap = wrappedPackage.recipients.find((entry) => entry.userId === currentUserId);

    if (!recipientWrap) {
      throw new Error('No encrypted message key found for the current user.');
    }

    const localBundle = this.readLocalBundle(currentUserId, recipientWrap.keyVersion);

    if (!localBundle) {
      throw new Error('Private encryption key missing for this version.');
    }

    const privateEncryptionKey = await crypto.subtle.importKey(
      'jwk',
      localBundle.encryptionPrivateJwk,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      true,
      ['decrypt'],
    );

    const rawAesKey = await crypto.subtle.decrypt(
      { name: 'RSA-OAEP' },
      privateEncryptionKey,
      this.base64ToArrayBuffer(recipientWrap.wrappedKey),
    );

    const aesKey = await crypto.subtle.importKey('raw', rawAesKey, { name: 'AES-GCM' }, true, [
      'decrypt',
    ]);

    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: this.toArrayBuffer(this.base64ToUint8Array(message.nonce ?? '')) },
      aesKey,
      this.base64ToArrayBuffer(message.ciphertext ?? ''),
    );

    const body = JSON.parse(this.decoder.decode(plaintext)) as MessageBody;
    const senderKey = message.keyVersion
      ? await firstValueFrom(this.fetchKeyByVersion(message.senderId, message.keyVersion))
      : null;
    const signatureVerified = senderKey
      ? await this.verifySignature(message, senderKey.publicSigningKey)
      : null;

    return {
      id: message.id,
      chatId: message.chatId,
      senderId: message.senderId,
      senderUsername: message.senderUsername,
      body,
      timestamp: message.timestamp,
      status: message.status,
      localStatus: message.status,
      format: 'E2EE_V1',
      isEncrypted: true,
      signatureVerified,
      clientMessageId: body.clientMessageId,
      reactions: [],
    };
  }

  private async verifySignature(
    message: MessageResponse,
    publicSigningKey: string,
  ): Promise<boolean | null> {
    if (!message.signature || !message.keyVersion) {
      return null;
    }

    try {
      const key = await crypto.subtle.importKey(
        'jwk',
        JSON.parse(this.base64ToString(publicSigningKey)) as JsonWebKey,
        { name: 'ECDSA', namedCurve: 'P-256' },
        true,
        ['verify'],
      );

      return crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        key,
        this.base64ToArrayBuffer(message.signature),
        this.encoder.encode(
          JSON.stringify({
            chatId: message.chatId,
            ciphertext: message.ciphertext,
            nonce: message.nonce,
            encryptedMessageKey: message.encryptedMessageKey,
            keyVersion: message.keyVersion,
          }),
        ),
      );
    } catch {
      return null;
    }
  }

  private mapPlaintextMessage(message: MessageResponse): ChatMessage {
    const body: MessageBody = {
      clientMessageId: `${message.id}-${message.timestamp}`,
      text: message.content ?? '',
      gif: null,
      emojis: [],
      sentAt: message.timestamp,
    };

    return {
      id: message.id,
      chatId: message.chatId,
      senderId: message.senderId,
      senderUsername: message.senderUsername,
      body,
      timestamp: message.timestamp,
      status: message.status,
      localStatus: message.status,
      format: 'PLAINTEXT_V1',
      isEncrypted: false,
      signatureVerified: null,
      clientMessageId: body.clientMessageId,
      reactions: [],
    };
  }

  private mapEncryptedFallback(message: MessageResponse, reason: string): ChatMessage {
    const body: MessageBody = {
      clientMessageId: `${message.id}-${message.timestamp}`,
      text: reason,
      gif: null,
      emojis: [],
      sentAt: message.timestamp,
    };

    return {
      id: message.id,
      chatId: message.chatId,
      senderId: message.senderId,
      senderUsername: message.senderUsername,
      body,
      timestamp: message.timestamp,
      status: message.status,
      localStatus: message.status,
      format: 'E2EE_V1',
      isEncrypted: true,
      signatureVerified: null,
      clientMessageId: body.clientMessageId,
      reactions: [],
      decryptError: reason,
    };
  }

  private generateAndRegister(userId: number, keyVersion: number): Observable<UserKeyRecord> {
    return from(this.generateKeyBundle()).pipe(
      switchMap((bundle) => {
        this.writeLocalBundle(userId, keyVersion, bundle);

        return this.http.post<UserKeyRecord>(`${environment.apiBaseUrl}/api/keys/register`, {
          publicEncryptionKey: this.stringToBase64(JSON.stringify(bundle.encryptionPublicJwk)),
          publicSigningKey: this.stringToBase64(JSON.stringify(bundle.signingPublicJwk)),
          keyVersion,
        });
      }),
      tap((record) => {
        this.publicKeyCache.set(`${userId}:active`, record);
        this.publicKeyCache.set(`${userId}:${record.keyVersion}`, record);
      }),
    );
  }

  private async generateKeyBundle(): Promise<LocalKeyBundle> {
    const encryptionKeys = await crypto.subtle.generateKey(
      {
        name: 'RSA-OAEP',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['encrypt', 'decrypt'],
    );
    const signingKeys = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify'],
    );

    return {
      encryptionPrivateJwk: await crypto.subtle.exportKey('jwk', encryptionKeys.privateKey),
      encryptionPublicJwk: await crypto.subtle.exportKey('jwk', encryptionKeys.publicKey),
      signingPrivateJwk: await crypto.subtle.exportKey('jwk', signingKeys.privateKey),
      signingPublicJwk: await crypto.subtle.exportKey('jwk', signingKeys.publicKey),
    };
  }

  private async importRsaPublicKey(encoded: string): Promise<CryptoKey> {
    return crypto.subtle.importKey(
      'jwk',
      JSON.parse(this.base64ToString(encoded)) as JsonWebKey,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      true,
      ['encrypt'],
    );
  }

  private writeLocalBundle(userId: number, version: number, bundle: LocalKeyBundle): void {
    localStorage.setItem(`${this.keyStoragePrefix}.${userId}.${version}`, JSON.stringify(bundle));
  }

  private readLocalBundle(userId: number, version: number): LocalKeyBundle | null {
    const raw = localStorage.getItem(`${this.keyStoragePrefix}.${userId}.${version}`);

    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as LocalKeyBundle;
    } catch {
      return null;
    }
  }

  private base64ToString(value: string): string {
    return this.decoder.decode(this.base64ToUint8Array(value));
  }

  private stringToBase64(value: string): string {
    return this.uint8ToBase64(this.encoder.encode(value));
  }

  private uint8ToBase64(bytes: Uint8Array): string {
    let binary = '';
    bytes.forEach((byte) => {
      binary += String.fromCharCode(byte);
    });
    return btoa(binary);
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    return this.uint8ToBase64(new Uint8Array(buffer));
  }

  private base64ToArrayBuffer(value: string): ArrayBuffer {
    return this.toArrayBuffer(this.base64ToUint8Array(value));
  }

  private base64ToUint8Array(value: string): Uint8Array {
    const binary = atob(value);
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  }

  private toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  }
}
