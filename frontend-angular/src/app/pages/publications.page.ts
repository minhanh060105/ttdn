import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../services/auth.service';
import { ApiService } from '../services/api.service';
import { RouterLink } from '@angular/router';

@Component({ selector: 'app-publications-page', imports: [FormsModule, RouterLink], template: `
  <p class="eyebrow">Channels</p><div class="section-heading"><h1>Publications</h1>@if (auth.canWrite()) { <button class="button" type="button" (click)="newPublication()">Create publication</button> }</div>
  <form class="search-form" (ngSubmit)="$event.preventDefault()"><label class="sr-only" for="pubSearch">Search publications</label><input id="pubSearch" name="pubSearch" [(ngModel)]="query" placeholder="Search publications"><select name="categoryFilter" [(ngModel)]="categoryId"><option value="">All categories</option>@for (category of categories; track category['id']) { <option [value]="category['id']">{{ category['name'] }}</option> }</select></form>
  @if (message) { <p class="notice" role="status">{{ message }}</p> } @if (error) { <p class="notice error" role="alert">{{ error }}</p> }
  @if (showForm) { <form class="admin-form story-card" (ngSubmit)="save()"><h2>{{ editingId === null ? 'Create publication' : 'Edit publication' }}</h2><label>Name<input name="name" required maxlength="150" [(ngModel)]="name"></label><label>Slug<input name="slug" required maxlength="150" [(ngModel)]="slug"></label><label>Description<textarea name="description" rows="3" [(ngModel)]="description"></textarea></label><label>Logo URL<input name="logoUrl" maxlength="500" [(ngModel)]="logoUrl"></label><label>Cover URL<input name="coverUrl" maxlength="500" [(ngModel)]="coverUrl"></label><div class="row-actions"><button type="button" class="button secondary" (click)="cancel()">Cancel</button><button class="button" [disabled]="saving">{{ saving ? 'Saving…' : 'Save' }}</button></div></form> }
  @if (loading) { <p class="muted" role="status">Loading publications…</p> }<div class="story-list">@for (publication of visibleItems; track publication['id']) { <article class="story-card"><div class="record-head"><div class="pub-heading">@if (publication['logo_url']) { <img class="pub-logo" [src]="publication['logo_url']" alt=""> }<div><h2><button class="link-button" type="button" (click)="openDetail(publication)">{{ publication['name'] }}</button></h2><p class="meta">/{{ publication['slug'] }} · {{ publication['subscribers_count'] || 0 }} subscribers · {{ publication['posts_count'] || 0 }} posts</p></div></div><div class="row-actions">@if (!isOwner(publication)) { <button class="button" type="button" (click)="toggleSubscription(publication)">{{ publication['is_subscribed'] ? 'Unsubscribe' : 'Subscribe' }}</button> } @else { <button class="button secondary" type="button" (click)="edit(publication)">Edit</button><button class="button danger" type="button" (click)="remove(publication)">Delete</button> }</div></div><p class="excerpt">{{ publication['description'] || '' }}</p><div class="filter-tabs">@for (id of ids(publication); track id) { <span class="meta">{{ categoryName(id) }}</span> }</div></article> }</div>
  @if (!loading && visibleItems.length === 0) { <p class="muted">No matching publications.</p> }
  @if (detail) { <section class="story-card publication-detail">@if (detailLoading) { <p class="muted">Loading published stories…</p> }@if (detail['cover_url']) { <img class="editor-cover" [src]="detail['cover_url']" alt=""> }<div class="section-heading"><div><p class="eyebrow">Publication</p><h2>{{ detail['name'] }}</h2></div><button class="button secondary" type="button" (click)="detail = null">Close</button></div><p>{{ detail['description'] }}</p><div class="story-list">@for (post of detailPosts; track post.id) { <article><h3><a [routerLink]="['/post',post.slug]">{{ post.title }}</a></h3><p class="meta">{{ categoryName(number(post['category_id'])) }}</p></article> }@empty { @if (!detailLoading) { <p class="muted">No published stories yet.</p> } }</div></section> }
` })
export class PublicationsPage implements OnInit {
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  items: Record<string, unknown>[] = []; loading = true; saving = false; error = ''; message = '';
  categories: Record<string, unknown>[] = []; query = ''; categoryId = ''; detail: Record<string, unknown> | null = null; detailPosts: Array<Record<string, unknown> & { id: string | number; slug: string; title: string }> = []; detailLoading = false;
  showForm = false; editingId: string | number | null = null; name = ''; slug = ''; description = ''; logoUrl = ''; coverUrl = '';
  get visibleItems(): Record<string, unknown>[] { const query = this.query.trim().toLowerCase(); return this.items.filter((item) => { const matchesQuery = !query || `${item['name'] ?? ''} ${item['slug'] ?? ''} ${item['description'] ?? ''}`.toLowerCase().includes(query); const ids = this.ids(item); const matchesCategory = !this.categoryId || ids.includes(Number(this.categoryId)); return matchesQuery && matchesCategory; }); }
  ngOnInit(): void { this.load(); this.api.categories().subscribe({ next: (r) => { this.categories = r.data ?? []; } }); }
  load(): void { this.loading = true; this.api.publications().subscribe({ next: (r) => { this.items = r.data ?? []; this.loading = false; }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not load publications.'; this.loading = false; } }); }
  isOwner(item: Record<string, unknown>): boolean { return String(item['owner_id'] ?? '') === String(this.auth.user()?.id ?? ''); }
  newPublication(): void { this.reset(); this.showForm = true; }
  edit(item: Record<string, unknown>): void { this.editingId = item['id'] as string | number; this.name = String(item['name'] ?? ''); this.slug = String(item['slug'] ?? ''); this.description = String(item['description'] ?? ''); this.logoUrl = String(item['logo_url'] ?? ''); this.coverUrl = String(item['cover_url'] ?? ''); this.showForm = true; }
  save(): void {
    const body = { name: this.name.trim(), slug: this.slug.trim(), description: this.description.trim(), logo_url: this.logoUrl.trim() || null, cover_url: this.coverUrl.trim() || null };
    this.saving = true; this.error = '';
    const request = this.editingId === null ? this.api.createPublication(body) : this.api.updatePublication(this.editingId, body);
    request.subscribe({ next: () => { this.saving = false; this.showForm = false; this.message = 'Publication saved.'; this.reset(); this.load(); }, error: (err: { error?: { message?: string } }) => { this.saving = false; this.error = err.error?.message || 'Could not save publication.'; } });
  }
  toggleSubscription(item: Record<string, unknown>): void {
    const id = item['id'] as string | number | undefined; if (id == null) return;
    const request = item['is_subscribed'] ? this.api.unsubscribeFromPublication(id) : this.api.subscribeToPublication(id);
    request.subscribe({ next: () => this.load(), error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Sign in to manage subscriptions.'; } });
  }
  remove(item: Record<string, unknown>): void { const id = item['id'] as string | number | undefined; if (id == null || !window.confirm(`Delete publication “${String(item['name'])}”?`)) return; this.api.deletePublication(id).subscribe({ next: () => this.load(), error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not delete publication.'; } }); }
  openDetail(item: Record<string, unknown>): void { const id = item['id'] as string | number; this.detail = item; this.detailPosts = []; this.detailLoading = true; this.api.publicationPosts(id).subscribe({ next: (r) => { this.detail = r.data?.publication ?? item; this.detailPosts = (r.data?.posts ?? []) as Array<Record<string, unknown> & { id: string | number; slug: string; title: string }>; this.detailLoading = false; }, error: (err: { error?: { message?: string } }) => { this.detailLoading = false; this.error = err.error?.message || 'Could not load publication details.'; } }); }
  ids(item: Record<string, unknown>): number[] { const raw = item['category_ids']; if (typeof raw !== 'string' && typeof raw !== 'number') return []; return String(raw).split(',').map(Number).filter(Number.isFinite); }
  categoryName(id: number): string { return String(this.categories.find((c) => this.number(c['id']) === id)?.['name'] ?? ''); }
  number(value: unknown): number { return Number(value) || 0; }
  cancel(): void { this.showForm = false; this.reset(); }
  private reset(): void { this.editingId = null; this.name = ''; this.slug = ''; this.description = ''; this.logoUrl = ''; this.coverUrl = ''; }
}
