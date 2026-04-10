import { CommonModule, DatePipe } from '@angular/common';
import {
  AfterViewChecked,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';

import { Chat } from '../../models/chat.models';
import { ChatMessage, MessageDraft } from '../../models/message.models';
import { MessageInputComponent } from '../message-input/message-input.component';

@Component({
  selector: 'app-chat-window',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    MatButtonModule,
    MatChipsModule,
    MatIconModule,
    MatMenuModule,
    MessageInputComponent,
  ],
  templateUrl: './chat-window.component.html',
  styleUrl: './chat-window.component.scss',
})
export class ChatWindowComponent implements AfterViewChecked {
  @Input() chat: Chat | null = null;
  @Input() currentUserId!: number;
  @Input() messages: ChatMessage[] = [];
  @Input() loading = false;
  @Input() isComposing = false;
  @Input() connectionState: string = 'DISCONNECTED';

  @Output() readonly sendMessage = new EventEmitter<MessageDraft>();
  @Output() readonly addReaction = new EventEmitter<{ messageId: string; emoji: string }>();
  @Output() readonly typingChange = new EventEmitter<boolean>();

  @ViewChild('scrollViewport') private scrollViewport?: ElementRef<HTMLDivElement>;

  private lastRenderedMessageCount = 0;

  ngAfterViewChecked(): void {
    if (this.messages.length !== this.lastRenderedMessageCount) {
      this.lastRenderedMessageCount = this.messages.length;
      const element = this.scrollViewport?.nativeElement;
      if (element) {
        element.scrollTop = element.scrollHeight;
      }
    }
  }

  isOwnMessage(message: ChatMessage): boolean {
    return message.senderId === this.currentUserId;
  }

  reactionTarget(message: ChatMessage): string {
    return message.clientMessageId || String(message.id ?? '');
  }
}
