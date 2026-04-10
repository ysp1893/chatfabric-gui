import { Injectable } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { Client, IMessage, StompSubscription } from '@stomp/stompjs';
import SockJS from 'sockjs-client';

import { environment } from '../../environments/environment';
import { EncryptedMessagePayload, MessageResponse } from '../models/message.models';
import { PresenceEvent } from '../models/user.models';

export type SocketConnectionState = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED';

@Injectable({ providedIn: 'root' })
export class WebsocketService {
  private client?: Client;
  private readonly messageSubject = new Subject<MessageResponse>();
  private readonly presenceSubject = new Subject<PresenceEvent>();
  private readonly connectionStateSubject = new BehaviorSubject<SocketConnectionState>('DISCONNECTED');
  private readonly chatSubscriptions = new Map<number, StompSubscription>();
  private presenceSubscribed = false;

  readonly messages$ = this.messageSubject.asObservable();
  readonly presence$ = this.presenceSubject.asObservable();
  readonly connectionState$ = this.connectionStateSubject.asObservable();

  connect(token: string): void {
    if (this.client?.active) {
      return;
    }

    this.connectionStateSubject.next('CONNECTING');
    this.presenceSubscribed = false;

    this.client = new Client({
      brokerURL: environment.useSockJs ? undefined : environment.wsUrl,
      connectHeaders: {
        Authorization: `Bearer ${token}`,
      },
      reconnectDelay: 5000,
      debug: () => undefined,
      webSocketFactory: environment.useSockJs
        ? () => new SockJS(environment.sockJsUrl) as unknown as WebSocket
        : undefined,
      onConnect: () => {
        this.connectionStateSubject.next('CONNECTED');
        this.subscribePresence();
      },
      onDisconnect: () => this.connectionStateSubject.next('DISCONNECTED'),
      onStompError: () => this.connectionStateSubject.next('DISCONNECTED'),
      onWebSocketClose: () => this.connectionStateSubject.next('DISCONNECTED'),
    });

    this.client.activate();
  }

  disconnect(): void {
    this.chatSubscriptions.forEach((subscription) => subscription.unsubscribe());
    this.chatSubscriptions.clear();
    this.client?.deactivate();
    this.client = undefined;
    this.connectionStateSubject.next('DISCONNECTED');
    this.presenceSubscribed = false;
  }

  watchChat(chatId: number): void {
    if (!this.client?.connected || this.chatSubscriptions.has(chatId)) {
      return;
    }

    const subscription = this.client.subscribe(`/topic/messages/${chatId}`, (frame) =>
      this.messageSubject.next(this.parseBody<MessageResponse>(frame)),
    );

    this.chatSubscriptions.set(chatId, subscription);
  }

  sendMessage(payload: EncryptedMessagePayload): void {
    if (!this.client?.connected) {
      throw new Error('WebSocket is not connected.');
    }

    this.client.publish({
      destination: '/app/chat.sendMessage',
      body: JSON.stringify(payload),
    });
  }

  private subscribePresence(): void {
    if (!this.client?.connected || this.presenceSubscribed) {
      return;
    }

    this.client.subscribe('/topic/presence', (frame) => {
      const payload = this.parseBody<PresenceEvent | PresenceEvent[]>(frame);
      (Array.isArray(payload) ? payload : [payload]).forEach((event) => this.presenceSubject.next(event));
    });

    this.presenceSubscribed = true;
  }

  private parseBody<T>(message: IMessage): T {
    return JSON.parse(message.body) as T;
  }
}
