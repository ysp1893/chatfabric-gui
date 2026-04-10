import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  BehaviorSubject,
  EMPTY,
  Observable,
  catchError,
  combineLatest,
  concatMap,
  forkJoin,
  from,
  map,
  of,
  switchMap,
  tap,
  toArray,
} from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { E2eeService } from './e2ee.service';
import { NotificationService } from './notification.service';
import { WebsocketService } from './websocket.service';
import { Chat, ChatSummaryResponse } from '../models/chat.models';
import { ChatMessage, MessageBody, MessageDraft, MessageResponse } from '../models/message.models';
import { PresenceEvent, PresenceStatus, User } from '../models/user.models';

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly websocketService = inject(WebsocketService);
  private readonly e2eeService = inject(E2eeService);
  private readonly notificationService = inject(NotificationService);

  private readonly chatsSubject = new BehaviorSubject<Chat[]>([]);
  private readonly usersSubject = new BehaviorSubject<User[]>([]);
  private readonly messagesSubject = new BehaviorSubject<Record<number, ChatMessage[]>>({});
  private readonly presenceSubject = new BehaviorSubject<Record<number, PresenceStatus>>({});
  private readonly unreadSubject = new BehaviorSubject<Record<number, number>>({});
  private readonly activeChatIdSubject = new BehaviorSubject<number | null>(null);
  private readonly chatLoadingSubject = new BehaviorSubject<boolean>(true);
  private readonly messageLoadingSubject = new BehaviorSubject<Record<number, boolean>>({});
  private readonly composingSubject = new BehaviorSubject<Record<number, boolean>>({});
  private readonly warningSubject = new BehaviorSubject<string | null>(null);

  readonly chats$ = this.chatsSubject.asObservable();
  readonly users$ = this.usersSubject.asObservable();
  readonly messages$ = this.messagesSubject.asObservable();
  readonly presence$ = this.presenceSubject.asObservable();
  readonly unread$ = this.unreadSubject.asObservable();
  readonly activeChatId$ = this.activeChatIdSubject.asObservable();
  readonly isChatListLoading$ = this.chatLoadingSubject.asObservable();
  readonly isComposing$ = this.composingSubject.asObservable();
  readonly warning$ = this.warningSubject.asObservable();

  constructor() {
    this.websocketService.messages$
      .pipe(switchMap((message) => this.e2eeService.decryptMessage(message)))
      .subscribe((message) => this.ingestRealtimeMessage(message));

    this.websocketService.presence$.subscribe((event) => this.applyPresenceEvent(event));
  }

  initialize(): Observable<void> {
    const session = this.authService.getSessionSnapshot();

    if (!session) {
      return EMPTY;
    }

    this.websocketService.connect(session.token);

    return this.e2eeService.initializeForCurrentUser().pipe(
      catchError(() => {
        this.warningSubject.next(
          'Secure key setup could not be completed. Existing chats still load, but encrypted sending may be limited until keys are available.',
        );
        return of(null);
      }),
      switchMap(() => this.loadUsers().pipe(
        tap((users) => {
          this.usersSubject.next(users);
          this.presenceSubject.next(
            users.reduce(
              (presence, user) => ({
                ...presence,
                [user.id]: user.status ?? 'OFFLINE',
              }),
              this.presenceSubject.value,
            ),
          );
        }),
        switchMap(() => this.loadChats()),
      )),
      tap((chats) => {
        this.chatsSubject.next(chats);
        this.chatLoadingSubject.next(false);
        chats.forEach((chat) => this.websocketService.watchChat(chat.id));

        if (chats[0]) {
          this.openChat(chats[0].id);
        }
      }),
      map(() => void 0),
      catchError(() => {
        this.warningSubject.next(
          'Could not load users or chats from the backend. Please verify the API responses in the Network tab.',
        );
        this.chatLoadingSubject.next(false);
        return of(void 0);
      }),
    );
  }

  destroy(): void {
    this.websocketService.disconnect();
  }

  openChat(chatId: number): void {
    this.activeChatIdSubject.next(chatId);
    this.setUnread(chatId, 0);
    this.websocketService.watchChat(chatId);

    if (!this.messagesSubject.value[chatId]) {
      this.loadMessages(chatId).subscribe();
      return;
    }

    this.markActiveChatRead(chatId);
  }

  openOrCreateChatWithUser(user: User): Observable<number> {
    const session = this.authService.getSessionSnapshot();

    if (!session) {
      return of(0);
    }

    const existing = this.chatsSubject.value.find((chat) =>
      chat.participants.some((participant) => participant.userId === user.id),
    );

    if (existing) {
      this.openChat(existing.id);
      return of(existing.id);
    }

    return this.http
      .post<ChatSummaryResponse>(`${environment.apiBaseUrl}/api/chats`, {
        firstUserId: session.userId,
        secondUserId: user.id,
      })
      .pipe(
        map((chat) => this.normalizeChat(chat)),
        tap((chat) => {
          this.chatsSubject.next([chat, ...this.chatsSubject.value]);
          this.websocketService.watchChat(chat.id);
          this.openChat(chat.id);
        }),
        map((chat) => chat.id),
      );
  }

  sendMessage(chatId: number, draft: MessageDraft): Observable<void> {
    const session = this.authService.getSessionSnapshot();
    const chat = this.chatsSubject.value.find((item) => item.id === chatId);

    if (!session || !chat) {
      return of(void 0);
    }

    const recipient = chat.participants.find((participant) => participant.userId !== session.userId);

    if (!recipient) {
      return of(void 0);
    }

    const body: MessageBody = {
      clientMessageId: crypto.randomUUID(),
      text: draft.text.trim() || undefined,
      gif: draft.gif,
      emojis: draft.emojis,
      sentAt: new Date().toISOString(),
    };

    const optimisticMessage: ChatMessage = {
      chatId,
      senderId: session.userId,
      senderUsername: session.username,
      body,
      timestamp: body.sentAt,
      status: 'SENT',
      localStatus: 'SENDING',
      format: 'E2EE_V1',
      isEncrypted: true,
      signatureVerified: true,
      clientMessageId: body.clientMessageId,
      reactions: [],
    };

    this.upsertMessage(optimisticMessage);
    this.bumpChatPreview(chatId, optimisticMessage);

    return this.e2eeService.encryptMessage(chatId, recipient.userId, body).pipe(
      tap((payload) => this.websocketService.sendMessage(payload)),
      map(() => void 0),
      catchError(() => {
        this.patchLocalMessage(chatId, body.clientMessageId, {
          localStatus: 'FAILED',
          decryptError: 'Message failed to send.',
        });
        return of(void 0);
      }),
    );
  }

  setComposing(chatId: number, active: boolean): void {
    this.composingSubject.next({
      ...this.composingSubject.value,
      [chatId]: active,
    });
  }

  addReaction(chatId: number, messageId: string, emoji: string): void {
    const updatedMessages = (this.messagesSubject.value[chatId] ?? []).map((message) => {
      if (message.clientMessageId !== messageId && String(message.id) !== messageId) {
        return message;
      }

      const existingReaction = message.reactions.find((reaction) => reaction.emoji === emoji);
      const reactions = existingReaction
        ? message.reactions.map((reaction) =>
            reaction.emoji === emoji
              ? {
                  ...reaction,
                  reacted: !reaction.reacted,
                  count: reaction.reacted ? Math.max(0, reaction.count - 1) : reaction.count + 1,
                }
              : reaction,
          )
        : [...message.reactions, { emoji, count: 1, reacted: true }];

      return { ...message, reactions: reactions.filter((reaction) => reaction.count > 0) };
    });

    this.messagesSubject.next({
      ...this.messagesSubject.value,
      [chatId]: updatedMessages,
    });
  }

  activeChat$(): Observable<Chat | null> {
    return combineLatest([this.chats$, this.activeChatId$]).pipe(
      map(([chats, activeChatId]) => chats.find((chat) => chat.id === activeChatId) ?? null),
    );
  }

  messagesForActiveChat$(): Observable<ChatMessage[]> {
    return combineLatest([this.messages$, this.activeChatId$]).pipe(
      map(([messages, activeChatId]) => (activeChatId ? messages[activeChatId] ?? [] : [])),
    );
  }

  loadingForChat(chatId: number | null): Observable<boolean> {
    return this.messageLoadingSubject.pipe(
      map((state) => (chatId ? state[chatId] ?? false : false)),
    );
  }

  private loadUsers(): Observable<Array<User & { status?: PresenceStatus }>> {
    const session = this.authService.getSessionSnapshot();

    return this.http
      .get<Array<{ id?: number; userId?: number; username: string; status?: PresenceStatus }>>(
        `${environment.apiBaseUrl}/api/users`,
      )
      .pipe(
        map((users) => {
          const mapped = users.map((user) => ({
            id: user.id ?? user.userId ?? 0,
            username: user.username,
            avatarSeed: user.username,
            status: user.status,
          }));

          const filtered = mapped.filter((user) => user.id !== session?.userId);

          const uniqueUsers: Array<User & { status?: PresenceStatus }> = [];
          const seenKeys = new Set<string>();

          for (const user of filtered) {
            const key = `${user.id}:${user.username}`;

            if (seenKeys.has(key)) {
              continue;
            }

            seenKeys.add(key);
            uniqueUsers.push(user);
          }

          if (uniqueUsers.length !== filtered.length) {
            this.warningSubject.next(
              'Duplicate user entries were detected in the user list API response. Showing only the first occurrence of each user.',
            );
          }

          return uniqueUsers;
        }),
      );
  }

  private loadChats(): Observable<Chat[]> {
    const session = this.authService.getSessionSnapshot();

    if (!session) {
      return of([]);
    }

    return this.http
      .get<ChatSummaryResponse[]>(`${environment.apiBaseUrl}/api/chats/${session.userId}`)
      .pipe(
        map((chats) =>
          chats
            .map((chat) => this.normalizeChat(chat))
            .sort((left, right) =>
              (right.lastActivityAt ?? right.createdAt).localeCompare(
                left.lastActivityAt ?? left.createdAt,
              ),
            ),
        ),
      );
  }

  private loadMessages(chatId: number): Observable<ChatMessage[]> {
    this.messageLoadingSubject.next({
      ...this.messageLoadingSubject.value,
      [chatId]: true,
    });

    return this.http.get<MessageResponse[]>(`${environment.apiBaseUrl}/api/messages/${chatId}`).pipe(
      switchMap((messages) =>
        from(messages).pipe(
          concatMap((message) => this.e2eeService.decryptMessage(message)),
          toArray(),
        ),
      ),
      tap((messages) => {
        this.messagesSubject.next({
          ...this.messagesSubject.value,
          [chatId]: messages,
        });
        this.messageLoadingSubject.next({
          ...this.messageLoadingSubject.value,
          [chatId]: false,
        });
        this.markActiveChatRead(chatId);
      }),
      catchError(() => {
        this.messageLoadingSubject.next({
          ...this.messageLoadingSubject.value,
          [chatId]: false,
        });
        return of([]);
      }),
    );
  }

  private ingestRealtimeMessage(message: ChatMessage): void {
    const activeChatId = this.activeChatIdSubject.value;
    const session = this.authService.getSessionSnapshot();
    const isOwnMessage = session?.userId === message.senderId;

    this.upsertMessage({
      ...message,
      localStatus: isOwnMessage ? (activeChatId === message.chatId ? 'READ' : 'DELIVERED') : 'DELIVERED',
    });
    this.bumpChatPreview(message.chatId, message);

    if (!isOwnMessage && activeChatId !== message.chatId) {
      this.setUnread(message.chatId, (this.unreadSubject.value[message.chatId] ?? 0) + 1);
      this.notificationService.playIncomingSound();
      this.notificationService.notify(message.senderUsername, message.body.text ?? 'Sent a GIF');
    }

    if (activeChatId === message.chatId) {
      this.markActiveChatRead(message.chatId);
    }
  }

  private normalizeChat(chat: ChatSummaryResponse): Chat {
    const session = this.authService.getSessionSnapshot();
    const counterpart =
      chat.participants.find((participant) => participant.userId !== session?.userId) ??
      chat.participants[0];
    const presence = this.presenceSubject.value[counterpart.userId] === 'ONLINE';

    return {
      ...chat,
      title: counterpart.username,
      subtitle: presence ? 'Online now' : 'Tap to start secure chat',
      avatarSeed: counterpart.username,
      online: presence,
      unreadCount: this.unreadSubject.value[chat.id] ?? 0,
      lastActivityAt: chat.createdAt,
    };
  }

  private applyPresenceEvent(event: PresenceEvent): void {
    this.presenceSubject.next({
      ...this.presenceSubject.value,
      [event.userId]: event.status,
    });

    this.chatsSubject.next(
      this.chatsSubject.value.map((chat) => {
        const counterpart = chat.participants.find(
          (participant) => participant.userId !== this.authService.getSessionSnapshot()?.userId,
        );
        const online = counterpart
          ? this.presenceSubject.value[counterpart.userId] === 'ONLINE'
          : false;

        return {
          ...chat,
          online,
          subtitle: online ? 'Online now' : chat.lastMessagePreview || 'Away right now',
        };
      }),
    );
  }

  private setUnread(chatId: number, count: number): void {
    this.unreadSubject.next({
      ...this.unreadSubject.value,
      [chatId]: count,
    });

    this.chatsSubject.next(
      this.chatsSubject.value.map((chat) =>
        chat.id === chatId
          ? {
              ...chat,
              unreadCount: count,
            }
          : chat,
      ),
    );
  }

  private markActiveChatRead(chatId: number): void {
    const session = this.authService.getSessionSnapshot();

    if (!session) {
      return;
    }

    this.messagesSubject.next({
      ...this.messagesSubject.value,
      [chatId]: (this.messagesSubject.value[chatId] ?? []).map((message) => ({
        ...message,
        localStatus: message.senderId === session.userId ? 'READ' : 'READ',
      })),
    });

    this.setUnread(chatId, 0);
  }

  private upsertMessage(message: ChatMessage): void {
    const chatMessages = this.messagesSubject.value[message.chatId] ?? [];
    const existingIndex = chatMessages.findIndex(
      (item) =>
        item.clientMessageId === message.clientMessageId ||
        (item.id !== undefined && message.id !== undefined && item.id === message.id),
    );

    const nextMessages =
      existingIndex >= 0
        ? chatMessages.map((item, index) =>
            index === existingIndex
              ? {
                  ...item,
                  ...message,
                  reactions: item.reactions.length ? item.reactions : message.reactions,
                }
              : item,
          )
        : [...chatMessages, message];

    this.messagesSubject.next({
      ...this.messagesSubject.value,
      [message.chatId]: nextMessages.sort((left, right) => left.timestamp.localeCompare(right.timestamp)),
    });
  }

  private patchLocalMessage(
    chatId: number,
    clientMessageId: string,
    patch: Partial<ChatMessage>,
  ): void {
    this.messagesSubject.next({
      ...this.messagesSubject.value,
      [chatId]: (this.messagesSubject.value[chatId] ?? []).map((message) =>
        message.clientMessageId === clientMessageId ? { ...message, ...patch } : message,
      ),
    });
  }

  private bumpChatPreview(chatId: number, message: ChatMessage): void {
    const preview = message.body.gif && !message.body.text ? 'Sent a GIF' : message.body.text ?? 'New message';

    this.chatsSubject.next(
      this.chatsSubject.value
        .map((chat) =>
          chat.id === chatId
            ? {
                ...chat,
                lastActivityAt: message.timestamp,
                lastMessagePreview: preview,
                subtitle: preview,
              }
            : chat,
        )
        .sort((left, right) => (right.lastActivityAt ?? '').localeCompare(left.lastActivityAt ?? '')),
    );
  }
}
