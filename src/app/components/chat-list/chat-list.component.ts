import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatBadgeModule } from '@angular/material/badge';
import { MatIconModule } from '@angular/material/icon';

import { Chat } from '../../models/chat.models';

@Component({
  selector: 'app-chat-list',
  standalone: true,
  imports: [CommonModule, MatBadgeModule, MatIconModule],
  templateUrl: './chat-list.component.html',
  styleUrl: './chat-list.component.scss',
})
export class ChatListComponent {
  @Input({ required: true }) chats: Chat[] = [];
  @Input({ required: true }) activeChatId: number | null = null;
  @Input() loading = false;
  @Output() readonly selectChat = new EventEmitter<number>();

  trackByChatId(_: number, chat: Chat): number {
    return chat.id;
  }
}
