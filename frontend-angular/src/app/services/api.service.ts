import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  message?: string;
}

export interface PostSummary {
  id: string | number;
  slug: string;
  title: string;
  content?: string;
  content_html?: string;
  published_at?: string | null;
  created_at?: string | null;
  author?: { display_name?: string; handle?: string; avatar_url?: string | null } | null;
  reactions_count?: number;
  comments_count?: number;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly origin = (window as Window & { API_ORIGIN?: string }).API_ORIGIN
    ?? (['localhost', '127.0.0.1'].includes(window.location.hostname)
      ? 'http://localhost:3000'
      : 'https://api.mikhangduong.id.vn');
  private readonly api = `${this.origin.replace(/\/$/, '')}/api`;

  posts(params: Record<string, string> = {}): Observable<ApiEnvelope<PostSummary[]> | PostSummary[]> {
    let query = new HttpParams();
    for (const [key, value] of Object.entries(params)) query = query.set(key, value);
    return this.http.get<ApiEnvelope<PostSummary[]> | PostSummary[]>(`${this.origin}/posts`, { params: query });
  }

  postBySlug(slug: string): Observable<ApiEnvelope<PostSummary>> {
    return this.http.get<ApiEnvelope<PostSummary>>(`${this.origin}/posts/slug/${encodeURIComponent(slug)}`);
  }

  login(email: string, password: string): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.api}/auth/login`, { email, password }, { withCredentials: true });
  }

  register(email: string, password: string, preferred_language = 'vi'): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.api}/auth/register`, { email, password, preferred_language });
  }

  verifyEmail(email: string, otp: string): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.api}/auth/verify-email`, { email, otp }, { withCredentials: true });
  }

  completeProfile(profile: { email: string; display_name: string; handle: string; bio: string }): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.api}/auth/onboarding`, profile, { withCredentials: true });
  }

  publications(): Observable<ApiEnvelope<Record<string, unknown>[]>> {
    return this.http.get<ApiEnvelope<Record<string, unknown>[]>>(`${this.api}/publications`);
  }
  subscribeToPublication(id: string | number): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.api}/publications/${id}/subscribe`, {});
  }
  notes(authorId?: string): Observable<ApiEnvelope<Record<string, unknown>[]>> {
    let params = new HttpParams();
    if (authorId) params = params.set('authorId', authorId);
    return this.http.get<ApiEnvelope<Record<string, unknown>[]>>(`${this.api}/notes`, { params });
  }
  createNote(content: string): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.api}/notes`, { content });
  }
  adminResource(section: string): Observable<unknown> {
    const path: Record<string, string> = { users: 'admin/users', categories: 'categories', languages: 'admin/languages', reports: 'reports/admin', posts: 'admin/posts' };
    return this.http.get(`${this.api}/${path[section] ?? 'admin/users'}`);
  }
  adminAction(section: string, id: string | number, body: Record<string, unknown>): Observable<unknown> {
    if (section === 'users') return this.http.patch(`${this.api}/admin/users/${id}/ban`, body);
    if (section === 'posts') return this.http.post(`${this.api}/admin/posts/${id}/moderate`, body);
    if (section === 'reports') return this.http.patch(`${this.api}/reports/admin/${id}/handle`, body);
    return this.http.patch(`${this.api}/categories/${id}`, body);
  }
  createPost(input: { title: string; content: string; status: 'draft' | 'pending' }): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.origin}/posts`, input);
  }

  searchUsers(handle: string): Observable<unknown> {
    return this.http.get(`${this.api}/users/${encodeURIComponent(handle)}`);
  }
}
