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
  status?: string;
  user_reaction?: string | null;
  thumbnail_url?: string | null;
  category_id?: number | null;
  language_id?: number;
  publication_id?: number | string;
  tags?: Array<{ id: number; name: string; slug: string }>;
}

export interface PostComment { id: string | number; content: string; created_at?: string; author?: { display_name?: string; handle?: string }; }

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
  trending(params: Record<string, string> = {}): Observable<ApiEnvelope<PostSummary[]>> {
    let query = new HttpParams();
    for (const [key, value] of Object.entries(params)) query = query.set(key, value);
    return this.http.get<ApiEnvelope<PostSummary[]>>(`${this.origin}/posts/trending`, { params: query });
  }
  tags(): Observable<unknown> { return this.http.get(`${this.origin}/tags`); }
  categories(): Observable<ApiEnvelope<Record<string, unknown>[]>> { return this.http.get<ApiEnvelope<Record<string, unknown>[]>>(`${this.api}/categories`); }
  languages(): Observable<ApiEnvelope<Record<string, unknown>[]>> { return this.http.get<ApiEnvelope<Record<string, unknown>[]>>(`${this.api}/translations/languages`); }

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
  unsubscribeFromPublication(id: string | number): Observable<Record<string, unknown>> {
    return this.http.delete<Record<string, unknown>>(`${this.api}/publications/${id}/subscribe`);
  }
  createPublication(body: { name: string; slug: string; description: string }): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.api}/publications`, body);
  }
  updatePublication(id: string | number, body: { name: string; slug: string; description: string }): Observable<Record<string, unknown>> {
    return this.http.put<Record<string, unknown>>(`${this.api}/publications/${id}`, body);
  }
  deletePublication(id: string | number): Observable<unknown> {
    return this.http.delete(`${this.api}/publications/${id}`);
  }
  notes(authorId?: string, page = 1, pageSize = 12): Observable<ApiEnvelope<Record<string, unknown>[]> & { meta?: { total?: number; page?: number; page_size?: number } }> {
    let params = new HttpParams();
    if (authorId) params = params.set('authorId', authorId);
    return this.http.get<ApiEnvelope<Record<string, unknown>[]> & { meta?: { total?: number; page?: number; page_size?: number } }>(`${this.api}/notes`, { params: params.set('page', page).set('pageSize', pageSize) });
  }
  createNote(content: string, image_url: string | null = null): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.api}/notes`, { content, image_url });
  }
  updateNote(id: string | number, content: string, image_url: string | null): Observable<Record<string, unknown>> {
    return this.http.patch<Record<string, unknown>>(`${this.api}/notes/${id}`, { content, image_url });
  }
  deleteNote(id: string | number): Observable<unknown> {
    return this.http.delete(`${this.api}/notes/${id}`);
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
  adminCreate(section: 'categories' | 'languages', body: Record<string, unknown>): Observable<unknown> {
    const path = section === 'languages' ? 'admin/languages' : 'categories';
    return this.http.post(`${this.api}/${path}`, body);
  }
  adminUpdate(section: 'categories' | 'languages', id: string | number, body: Record<string, unknown>): Observable<unknown> {
    const path = section === 'languages' ? `admin/languages/${id}` : `categories/${id}`;
    return this.http.patch(`${this.api}/${path}`, body);
  }
  adminDelete(section: 'categories' | 'languages', id: string | number): Observable<unknown> {
    const path = section === 'languages' ? `admin/languages/${id}` : `categories/${id}`;
    return this.http.delete(`${this.api}/${path}`);
  }
  createPost(input: { title: string; content: string; status: 'draft' | 'pending'; thumbnail_url?: string | null; category_id?: number | null; language_id?: number; publication_id?: number | string | null; tag_ids?: number[] }): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.origin}/posts`, input);
  }
  myPosts(status?: string): Observable<ApiEnvelope<PostSummary[]> | PostSummary[]> {
    let params = new HttpParams();
    if (status && status !== 'all') params = params.set('status', status);
    return this.http.get<ApiEnvelope<PostSummary[]> | PostSummary[]>(`${this.origin}/posts/mine`, { params });
  }
  updatePost(id: string | number, input: { title: string; content: string; status: 'draft' | 'pending'; thumbnail_url?: string | null; category_id?: number | null; language_id?: number; publication_id?: number | string | null; tag_ids?: number[] }): Observable<Record<string, unknown>> {
    return this.http.patch<Record<string, unknown>>(`${this.origin}/posts/${id}`, input);
  }
  deletePost(id: string | number): Observable<unknown> {
    return this.http.delete(`${this.origin}/posts/${id}`);
  }
  comments(postId: string | number): Observable<ApiEnvelope<PostComment[]>> {
    return this.http.get<ApiEnvelope<PostComment[]>>(`${this.api}/posts/${postId}/comments`);
  }
  createComment(postId: string | number, content: string): Observable<unknown> {
    return this.http.post(`${this.api}/posts/${postId}/comments`, { content });
  }
  reactions(postId: string | number): Observable<{ data?: { total?: number; counts?: Record<string, number>; user_reaction?: string | null; my_reaction?: string | null } }> {
    return this.http.get<{ data?: { total?: number; counts?: Record<string, number>; user_reaction?: string | null; my_reaction?: string | null } }>(`${this.api}/posts/${postId}/reactions`);
  }
  toggleReaction(postId: string | number, type: string): Observable<unknown> {
    return this.http.post(`${this.api}/posts/${postId}/reactions`, { type });
  }

  searchUsers(handle: string): Observable<unknown> {
    return this.http.get(`${this.api}/users/${encodeURIComponent(handle)}`);
  }
  suggestedAuthors(limit = 6): Observable<ApiEnvelope<Array<{ id: string | number; display_name: string; handle: string; avatar_url?: string | null; posts_count?: number; followers_count?: number }>>> {
    return this.http.get<ApiEnvelope<Array<{ id: string | number; display_name: string; handle: string; avatar_url?: string | null; posts_count?: number; followers_count?: number }>>>(`${this.api}/users/suggested-authors`, { params: new HttpParams().set('limit', limit) });
  }
  authorPosts(id: string | number): Observable<ApiEnvelope<PostSummary[]>> {
    return this.http.get<ApiEnvelope<PostSummary[]>>(`${this.origin}/posts/author/${id}`);
  }
  updateProfile(identifier: string, profile: { display_name: string; handle: string; bio: string }): Observable<{ user?: Record<string, unknown> }> {
    return this.http.put<{ user?: Record<string, unknown> }>(`${this.api}/users/${encodeURIComponent(identifier)}`, profile);
  }
  followStats(id: string | number): Observable<{ user_id?: string; followers_count?: number; following_count?: number; is_following?: boolean }> {
    return this.http.get<{ user_id?: string; followers_count?: number; following_count?: number; is_following?: boolean }>(`${this.origin}/follows/${id}/stats`);
  }
  toggleFollow(id: string | number): Observable<{ following?: boolean; data?: { followers_count?: number; following_count?: number; is_following?: boolean } }> {
    return this.http.post<{ following?: boolean; data?: { followers_count?: number; following_count?: number; is_following?: boolean } }>(`${this.origin}/follows/${id}/toggle`, {});
  }
  followers(id: string | number): Observable<ApiEnvelope<Record<string, unknown>[]>> { return this.http.get<ApiEnvelope<Record<string, unknown>[]>>(`${this.origin}/follows/${id}/followers`); }
  following(id: string | number): Observable<ApiEnvelope<Record<string, unknown>[]>> { return this.http.get<ApiEnvelope<Record<string, unknown>[]>>(`${this.origin}/follows/${id}/following`); }
  publicationPosts(id: string | number): Observable<ApiEnvelope<{ publication: Record<string, unknown>; posts: PostSummary[] }>> { return this.http.get<ApiEnvelope<{ publication: Record<string, unknown>; posts: PostSummary[] }>>(`${this.api}/publications/${id}/posts`); }
  report(body: { target_type: 'post' | 'comment' | 'note'; target_id: number; reason: string }): Observable<unknown> { return this.http.post(`${this.api}/reports`, body); }
  notifications(): Observable<ApiEnvelope<Record<string, unknown>[]> & { unread_count?: number }> { return this.http.get<ApiEnvelope<Record<string, unknown>[]> & { unread_count?: number }>(`${this.api}/notifications`); }
  markNotificationRead(id: string | number): Observable<unknown> { return this.http.patch(`${this.api}/notifications/${id}/read`, {}); }
  markAllNotificationsRead(): Observable<unknown> { return this.http.patch(`${this.api}/notifications/read-all`, {}); }
}
