import { CommonModule } from '@angular/common';
import { Component, ChangeDetectionStrategy, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { combineLatest, map, switchMap } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { ChatService } from '../../services/chat.service';
import { AuthService } from '../../services/auth.service';
import { ThemeService } from '../../services/theme.service';
import { WebsocketService } from '../../services/websocket.service';
import { ChatListComponent } from '../chat-list/chat-list.component';
import { UserListComponent } from '../user-list/user-list.component';
import { ChatWindowComponent } from '../chat-window/chat-window.component';
import { MessageDraft } from '../../models/message.models';
import { User } from '../../models/user.models';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    ChatListComponent,
    UserListComponent,
    ChatWindowComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly chatService = inject(ChatService);
  private readonly authService = inject(AuthService);
  private readonly themeService = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly websocketService = inject(WebsocketService);

  readonly sidebarOpen = signal(true);
  readonly expandedSection = signal<'people' | 'chats'>('people');
  readonly currentUser = this.authService.getSessionSnapshot();
  readonly chats$ = this.chatService.chats$;
  readonly users$ = this.chatService.users$;
  readonly presence$ = this.chatService.presence$;
  readonly activeChatId$ = this.chatService.activeChatId$;
  readonly activeChat$ = this.chatService.activeChat$();
  readonly messages$ = this.chatService.messagesForActiveChat$();
  readonly chatLoading$ = this.chatService.isChatListLoading$;
  readonly theme$ = this.themeService.theme$;
  readonly connectionState$ = this.websocketService.connectionState$;
  readonly warning$ = this.chatService.warning$;
  readonly composing$ = this.chatService.activeChatId$.pipe(
    switchMap((chatId) => this.chatService.isComposing$.pipe(map((state) => (chatId ? state[chatId] ?? false : false)))),
  );
  readonly messageLoading$ = this.chatService.activeChatId$.pipe(
    switchMap((chatId) => this.chatService.loadingForChat(chatId)),
  );
  readonly vm$ = combineLatest({
    chats: this.chats$,
    users: this.users$,
    presence: this.presence$,
    activeChatId: this.activeChatId$,
    activeChat: this.activeChat$,
    messages: this.messages$,
    chatLoading: this.chatLoading$,
    messageLoading: this.messageLoading$,
    theme: this.theme$,
    connectionState: this.connectionState$,
    composing: this.composing$,
    warning: this.warning$,
  });

  constructor() {
    this.chatService
      .initialize()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  toggleSection(section: 'people' | 'chats'): void {
    this.expandedSection.set(this.expandedSection() === section ? section : section);
  }

  logout(): void {
    this.chatService.destroy();
    this.authService.logout();
    void this.router.navigateByUrl('/login');
  }

  openChat(chatId: number): void {
    this.chatService.openChat(chatId);
  }

  openUser(user: User): void {
    this.chatService.openOrCreateChatWithUser(user).subscribe();
  }

  sendMessage(chatId: number | null, draft: MessageDraft): void {
    if (!chatId) {
      return;
    }

    this.chatService.sendMessage(chatId, draft).subscribe();
  }

  setTyping(chatId: number | null, active: boolean): void {
    if (!chatId) {
      return;
    }

    this.chatService.setComposing(chatId, active);
  }

  react(chatId: number | null, payload: { messageId: string; emoji: string }): void {
    if (!chatId) {
      return;
    }

    this.chatService.addReaction(chatId, payload.messageId, payload.emoji);
  }
}
