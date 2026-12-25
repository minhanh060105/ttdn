import { Injectable, computed, inject, signal } from '@angular/core';
import { tap } from 'rxjs';
import { ApiService } from './api.service';

export interface SessionUser { id: string; role: string; handle?: string; display_name?: string; }

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly userState = signal<SessionUser | null>(this.readUser());
  readonly user = this.userState.asReadonly();
  readonly isAuthenticated = computed(() => this.userState() !== null);
  readonly isAdmin = computed(() => this.userState()?.role.toLowerCase() === 'admin');
  readonly canWrite = computed(() => ['blogger', 'admin'].includes(this.userState()?.role.toLowerCase() ?? ''));

  login(email: string, password: string) {
    return this.api.login(email, password).pipe(tap((response) => {
      this.acceptSession(response);
    }));
  }

  acceptSession(response: Record<string, unknown>): void {
    const token = String(response['token'] ?? response['accessToken'] ?? response['access_token'] ?? '');
    const user = (response['user'] ?? response['data']) as Partial<SessionUser> | undefined;
    if (!token || !user?.id || !user.role) throw new Error('API response did not include a valid session.');
    sessionStorage.setItem('ttdn_access_token', token);
    sessionStorage.setItem('ttdn_user', JSON.stringify(user));
    this.userState.set(user as SessionUser);
  }

  replaceAccessToken(token: string): void {
    sessionStorage.setItem('ttdn_access_token', token);
  }

  logout() {
    sessionStorage.removeItem('ttdn_access_token');
    sessionStorage.removeItem('ttdn_user');
    this.userState.set(null);
  }

  private readUser(): SessionUser | null {
    try { return JSON.parse(sessionStorage.getItem('ttdn_user') ?? 'null') as SessionUser | null; }
    catch { return null; }
  }
}
