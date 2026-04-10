import { CommonModule } from '@angular/common';
import { Component, ChangeDetectionStrategy, EventEmitter, Input, Output, TrackByFunction } from '@angular/core';
import { MatBadgeModule } from '@angular/material/badge';
import { MatIconModule } from '@angular/material/icon';

import { Chat } from '../../models/chat.models';
import { PresenceStatus, User } from '../../models/user.models';

@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [CommonModule, MatBadgeModule, MatIconModule],
  templateUrl: './user-list.component.html',
  styleUrl: './user-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserListComponent {
  @Input({ required: true }) users: User[] = [];
  @Input() chats: Chat[] = [];
  @Input() presence: Record<number, PresenceStatus> = {};
  @Output() readonly selectUser = new EventEmitter<User>();

  readonly trackByUserId: TrackByFunction<User> = (index, user) => user.id;

  hasChat(userId: number): boolean {
    return this.chats.some((chat) => chat.participants.some((participant) => participant.userId === userId));
  }

  getUnreadCount(userId: number): number {
    const chat = this.chats.find((c) => c.participants.some((p) => p.userId === userId));
    return chat?.unreadCount ?? 0;
  }
}
