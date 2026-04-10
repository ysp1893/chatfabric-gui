import { CommonModule } from '@angular/common';
import { Component, DestroyRef, EventEmitter, Output, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import {
  debounceTime,
  distinctUntilChanged,
  finalize,
  startWith,
  switchMap,
} from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { GiphyService } from '../../services/giphy.service';
import { GifItem, MessageDraft } from '../../models/message.models';

const EMOJIS = ['😊', '🔥', '💬', '🎉', '🚀', '❤️', '😂', '👏'];

@Component({
  selector: 'app-message-input',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './message-input.component.html',
  styleUrl: './message-input.component.scss',
})
export class MessageInputComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly giphyService = inject(GiphyService);

  @Output() readonly sendMessage = new EventEmitter<MessageDraft>();
  @Output() readonly typingChange = new EventEmitter<boolean>();

  readonly emojiOptions = EMOJIS;
  readonly isLoadingGifs = signal(false);
  readonly gifs = signal<GifItem[]>([]);
  readonly selectedGif = signal<GifItem | null>(null);

  readonly form = this.fb.nonNullable.group({
    text: [''],
    gifSearch: [''],
  });

  constructor() {
    this.form.controls.text.valueChanges
      .pipe(startWith(''), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.typingChange.emit(Boolean(value?.trim())));

    this.form.controls.gifSearch.valueChanges
      .pipe(
        startWith(''),
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((query) => {
          this.isLoadingGifs.set(true);
          return this.giphyService.search(query).pipe(finalize(() => this.isLoadingGifs.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((gifs) => this.gifs.set(gifs));
  }

  appendEmoji(emoji: string): void {
    this.form.controls.text.setValue(`${this.form.controls.text.value}${emoji}`);
  }

  selectGif(gif: GifItem): void {
    this.selectedGif.set(gif);
  }

  clearGif(): void {
    this.selectedGif.set(null);
  }

  handleEnter(event: Event): void {
    const keyboardEvent = event as KeyboardEvent;
    if (keyboardEvent.shiftKey) {
      return;
    }

    keyboardEvent.preventDefault();
    this.submit();
  }

  submit(): void {
    const text = this.form.controls.text.value.trim();
    const gif = this.selectedGif();

    if (!text && !gif) {
      return;
    }

    this.sendMessage.emit({
      text,
      gif,
      emojis: this.extractEmojis(text),
    });

    this.form.controls.text.setValue('');
    this.form.controls.gifSearch.setValue('');
    this.selectedGif.set(null);
    this.typingChange.emit(false);
  }

  private extractEmojis(text: string): string[] {
    return this.emojiOptions.filter((emoji) => text.includes(emoji));
  }
}
