import { Component, inject, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService, PostSummary } from '../services/api.service';

interface LocalDraft { id: string; title: string; content: string; thumbnail_url: string; category_id: number | null; language_id: number; publication_id: string; tag_ids: number[]; updated_at: string; }

@Component({ selector: 'app-editor-page', imports: [DatePipe, FormsModule], template: `
  <p class="eyebrow">Writing desk</p><h1>{{ editingId ? 'Edit post' : 'New post' }}</h1>
  <div class="filter-tabs"><button type="button" [class.active]="view === 'write'" (click)="view = 'write'">Write</button><button type="button" [class.active]="view === 'preview'" (click)="view = 'preview'">Preview</button><button type="button" [class.active]="view === 'drafts'" (click)="view = 'drafts'">Local drafts ({{ drafts.length }})</button></div>
  @if (view === 'write') { <form class="editor-form" (ngSubmit)="save()"><label>Title<input name="title" required maxlength="255" [(ngModel)]="title"></label><label>Story<textarea name="content" required rows="16" [(ngModel)]="content"></textarea></label>
    <div class="editor-grid"><label>Language<select name="language" [(ngModel)]="languageId">@for (language of languages; track language['id']) { <option [ngValue]="number(language['id'])">{{ language['name'] }} ({{ language['code'] }})</option> }</select></label><label>Category<select name="category" [(ngModel)]="categoryId"><option [ngValue]="null">No category</option>@for (category of categories; track category['id']) { <option [ngValue]="number(category['id'])">{{ category['name'] }}</option> }</select></label><label>Publication<select name="publication" [(ngModel)]="publicationId"><option value="">My default publication</option>@for (publication of publications; track publication['id']) { <option [value]="publication['id']">{{ publication['name'] }}</option> }</select></label></div>
    <fieldset class="tag-picker"><legend>Tags</legend>@for (tag of tags; track tag.id) { <label class="check"><input type="checkbox" [checked]="selectedTagIds.includes(tag.id)" (change)="toggleTag(tag.id,$event)">#{{ tag.name }}</label> }</fieldset>
    <label>Cover image URL or choose an image<input name="thumbnail" [(ngModel)]="thumbnailUrl" placeholder="https://…" (change)="saveDrafts()"></label><input aria-label="Upload cover image" type="file" accept="image/*" (change)="selectImage($event)">@if (thumbnailUrl) { <img class="editor-cover" [src]="thumbnailUrl" alt="Cover image preview"> }
    <div class="editor-actions"><button class="button secondary" type="button" [disabled]="saving" (click)="saveLocalDraft()">Save local draft</button><button class="button secondary" type="button" [disabled]="saving" (click)="save('draft')">Save server draft</button><button class="button" type="submit" [disabled]="saving">{{ editingId ? 'Save changes' : 'Submit for review' }}</button></div></form> }
  @if (view === 'preview') { <article class="detail"><p class="eyebrow">{{ categoryName }} · {{ languageName }}</p><h2>{{ title || 'Untitled' }}</h2>@if (thumbnailUrl) { <img class="editor-cover" [src]="thumbnailUrl" alt="Cover image"> }<div class="post-content" [innerHTML]="content"></div><p class="meta">{{ selectedTags }}</p></article> }
  @if (view === 'drafts') { <div class="story-list">@for (draft of drafts; track draft.id) { <article class="story-card"><div class="record-head"><div><h2>{{ draft.title || 'Untitled draft' }}</h2><p class="meta">Saved {{ draft.updated_at | date:'medium' }}</p></div><div class="row-actions"><button class="button secondary" type="button" (click)="loadDraft(draft)">Open</button><button class="button danger" type="button" (click)="deleteDraft(draft.id)">Delete</button></div></div></article> } @empty { <p class="muted">No local drafts saved.</p> }</div> }
  @if (message) { <p class="notice" role="status">{{ message }}</p> }@if (error) { <p class="notice error" role="alert">{{ error }}</p> }
` })
export class EditorPage implements OnInit {
  private readonly api = inject(ApiService); private readonly route = inject(ActivatedRoute); private readonly router = inject(Router);
  title = ''; content = ''; thumbnailUrl = ''; saving = false; message = ''; error = ''; view: 'write' | 'preview' | 'drafts' = 'write';
  editingId: string | null = null; categoryId: number | null = null; languageId = 1; publicationId = ''; selectedTagIds: number[] = [];
  categories: Record<string, unknown>[] = []; languages: Record<string, unknown>[] = []; publications: Record<string, unknown>[] = []; tags: Array<{ id: number; name: string; slug: string }> = []; drafts: LocalDraft[] = [];
  get categoryName(): string { return String(this.categories.find((x) => this.number(x['id']) === this.categoryId)?.['name'] ?? ''); }
  get languageName(): string { return String(this.languages.find((x) => this.number(x['id']) === this.languageId)?.['name'] ?? ''); }
  get selectedTags(): string { return this.tags.filter((t) => this.selectedTagIds.includes(t.id)).map((t) => `#${t.name}`).join(' '); }
  ngOnInit(): void {
    this.editingId = this.route.snapshot.queryParamMap.get('id'); this.readDrafts();
    this.api.categories().subscribe({ next: (r) => { this.categories = r.data ?? []; } });
    this.api.languages().subscribe({ next: (r) => { this.languages = r.data ?? []; this.languageId = this.number(this.languages.find((x) => x['is_default'])?.['id'] ?? this.languages[0]?.['id'] ?? 1); } });
    this.api.publications().subscribe({ next: (r) => { const userId = this.apiUserId(); this.publications = (r.data ?? []).filter((x) => String(x['owner_id']) === userId); } });
    this.api.tags().subscribe({ next: (r) => { const result = r as { data?: Array<{ id: number; name: string; slug: string }> }; this.tags = result.data ?? []; } });
    if (this.editingId) this.api.myPosts().subscribe({ next: (r) => { const list = Array.isArray(r) ? r : r.data ?? []; const post = list.find((x) => String(x.id) === this.editingId); if (!post) { this.error = 'Post was not found or cannot be edited.'; return; } this.populate(post); }, error: () => { this.error = 'Could not load this post.'; } });
  }
  save(status: 'draft' | 'pending' = 'pending'): void {
    if (!this.title.trim() || !this.content.trim()) return; this.saving = true; this.error = '';
    const input = { title: this.title.trim(), content: this.content, status, thumbnail_url: this.thumbnailUrl.trim() || null, category_id: this.categoryId, language_id: this.languageId, publication_id: this.publicationId || null, tag_ids: this.selectedTagIds };
    const request = this.editingId ? this.api.updatePost(this.editingId, input) : this.api.createPost(input);
    request.subscribe({ next: () => { this.saving = false; this.message = status === 'draft' ? 'Draft saved.' : (this.editingId ? 'Post updated.' : 'Post submitted for review.'); if (this.editingId) void this.router.navigate(['/my-posts']); }, error: (err: { error?: { message?: string } }) => { this.saving = false; this.error = err.error?.message || 'Could not save this post. Check author access and API configuration.'; } });
  }
  saveLocalDraft(): void { if (!this.title.trim() && !this.content.trim()) return; const id = this.editingId ? `edit-${this.editingId}` : `draft-${Date.now()}`; const draft: LocalDraft = { id, title: this.title, content: this.content, thumbnail_url: this.thumbnailUrl, category_id: this.categoryId, language_id: this.languageId, publication_id: this.publicationId, tag_ids: [...this.selectedTagIds], updated_at: new Date().toISOString() }; this.drafts = [draft, ...this.drafts.filter((x) => x.id !== id)].slice(0, 10); this.saveDrafts(); this.message = 'Saved in this browser.'; }
  readDrafts(): void { try { const parsed = JSON.parse(localStorage.getItem('ttdn_editor_drafts') || '[]') as LocalDraft[]; this.drafts = Array.isArray(parsed) ? parsed : []; } catch { this.drafts = []; } }
  saveDrafts(): void { localStorage.setItem('ttdn_editor_drafts', JSON.stringify(this.drafts)); }
  loadDraft(draft: LocalDraft): void { this.title = draft.title; this.content = draft.content; this.thumbnailUrl = draft.thumbnail_url; this.categoryId = draft.category_id; this.languageId = draft.language_id; this.publicationId = draft.publication_id; this.selectedTagIds = [...draft.tag_ids]; this.view = 'write'; }
  deleteDraft(id: string): void { this.drafts = this.drafts.filter((x) => x.id !== id); this.saveDrafts(); }
  toggleTag(id: number, event: Event): void { const checked = (event.target as HTMLInputElement).checked; this.selectedTagIds = checked ? [...new Set([...this.selectedTagIds, id])] : this.selectedTagIds.filter((x) => x !== id); }
  selectImage(event: Event): void { const file = (event.target as HTMLInputElement).files?.[0]; if (!file) return; if (!file.type.startsWith('image/') || file.size > 3 * 1024 * 1024) { this.error = 'Choose an image under 3 MB.'; return; } const reader = new FileReader(); reader.onload = () => { this.thumbnailUrl = String(reader.result || ''); this.error = ''; }; reader.onerror = () => { this.error = 'Could not read the selected image.'; }; reader.readAsDataURL(file); }
  number(value: unknown): number { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; }
  private populate(post: PostSummary): void { this.title = post.title; this.content = post.content_html || post.content || ''; this.thumbnailUrl = post.thumbnail_url || ''; this.categoryId = post.category_id ?? null; this.languageId = post.language_id ?? 1; this.publicationId = post.publication_id == null ? '' : String(post.publication_id); this.selectedTagIds = (post.tags ?? []).map((tag) => tag.id); }
  private apiUserId(): string { try { return String(JSON.parse(sessionStorage.getItem('ttdn_user') || '{}').id ?? ''); } catch { return ''; } }
}
