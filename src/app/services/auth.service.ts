import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, map, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthResponse, AuthSession, LoginRequest, RegisterRequest } from '../models/auth.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storageKey = 'chatfabric.session';
  private readonly sessionSubject = new BehaviorSubject<AuthSession | null>(this.readStoredSession());

  readonly session$ = this.sessionSubject.asObservable();

  login(payload: LoginRequest): Observable<AuthSession> {
    return this.http.post<AuthResponse>(`${environment.apiBaseUrl}/api/auth/login`, payload).pipe(
      map((response) => ({
        token: response.accessToken,
        userId: response.userId,
        username: response.username,
        expiresAt: Date.now() + response.expiresInSeconds * 1000,
      })),
      tap((session) => this.persistSession(session)),
    );
  }

  register(payload: RegisterRequest): Observable<any> {
    return this.http.post<any>(`${environment.apiBaseUrl}/api/users/register`, payload);
  }

  logout(): void {
    sessionStorage.removeItem(this.storageKey);
    this.sessionSubject.next(null);
  }

  getToken(): string | null {
    return this.getSessionSnapshot()?.token ?? null;
  }

  getSessionSnapshot(): AuthSession | null {
    const session = this.sessionSubject.value;

    if (!session) {
      return null;
    }

    if (session.expiresAt <= Date.now()) {
      this.logout();
      return null;
    }

    return session;
  }

  isAuthenticated(): boolean {
    return this.getSessionSnapshot() !== null;
  }

  private persistSession(session: AuthSession): void {
    sessionStorage.setItem(this.storageKey, JSON.stringify(session));
    this.sessionSubject.next(session);
  }

  private readStoredSession(): AuthSession | null {
    const raw = sessionStorage.getItem(this.storageKey);

    if (!raw) {
      return null;
    }

    try {
      const session = JSON.parse(raw) as AuthSession;
      return session.expiresAt > Date.now() ? session : null;
    } catch {
      return null;
    }
  }
}
