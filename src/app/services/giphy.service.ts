import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, of } from 'rxjs';

import { environment } from '../../environments/environment';
import { GifItem } from '../models/message.models';

const FALLBACK_GIFS: GifItem[] = [
  {
    id: 'celebrate',
    title: 'Celebrate',
    url: 'https://media.giphy.com/media/l0HlQ7LRalQqdWfao/giphy.gif',
    previewUrl: 'https://media.giphy.com/media/l0HlQ7LRalQqdWfao/200w.gif',
  },
  {
    id: 'thumbs-up',
    title: 'Thumbs up',
    url: 'https://media.giphy.com/media/xT9IgG50Fb7Mi0prBC/giphy.gif',
    previewUrl: 'https://media.giphy.com/media/xT9IgG50Fb7Mi0prBC/200w.gif',
  },
  {
    id: 'fire',
    title: 'Fire',
    url: 'https://media.giphy.com/media/3o72FfM5HJydzafgUE/giphy.gif',
    previewUrl: 'https://media.giphy.com/media/3o72FfM5HJydzafgUE/200w.gif',
  },
];

@Injectable({ providedIn: 'root' })
export class GiphyService {
  private readonly http = inject(HttpClient);

  search(query: string): Observable<GifItem[]> {
    if (!environment.giphyApiKey) {
      return of(
        query
          ? FALLBACK_GIFS.filter((gif) =>
              gif.title.toLowerCase().includes(query.trim().toLowerCase()),
            )
          : FALLBACK_GIFS,
      );
    }

    const endpoint = query ? 'search' : 'trending';
    const url =
      endpoint === 'search'
        ? `https://api.giphy.com/v1/gifs/search?api_key=${environment.giphyApiKey}&limit=12&q=${encodeURIComponent(query)}`
        : `https://api.giphy.com/v1/gifs/trending?api_key=${environment.giphyApiKey}&limit=12`;

    return this.http.get<{ data: Array<Record<string, unknown>> }>(url).pipe(
      map((response) =>
        response.data.map((item) => {
          const images = item['images'] as Record<string, Record<string, string>>;

          return {
            id: String(item['id']),
            title: String(item['title'] || 'GIF'),
            url: images['downsized_large']?.['url'] ?? images['original']?.['url'],
            previewUrl: images['fixed_width_small']?.['url'] ?? images['preview_gif']?.['url'],
          };
        }),
      ),
    );
  }
}
