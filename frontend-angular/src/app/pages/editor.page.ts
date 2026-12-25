import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { OnInit } from '@angular/core';
import { ApiService } from '../services/api.service';

@Component({ selector: 'app-editor-page', imports: [FormsModule], template: `
  <p class="eyebrow">Writing desk</p><h1>{{ editingId ? 'Edit post' : 'New post' }}</h1><form class="editor-form" (ngSubmit)="save()"><label>Title<input name="title" required maxlength="255" [(ngModel)]="title"></label><label>Story<textarea name="content" required rows="16" [(ngModel)]="content"></textarea></label><div class="editor-actions"><button class="button secondary" type="button" [disabled]="saving" (click)="save('draft')">Save draft</button><button class="button" type="submit" [disabled]="saving">{{ editingId ? 'Save changes' : 'Submit for review' }}</button></div></form>@if (message) { <p class="notice" role="status">{{ message }}</p> }@if (error) { <p class="notice error" role="alert">{{ error }}</p> }
` })
export class EditorPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  title = ''; content = ''; saving = false; message = ''; error = '';
  editingId: string | null = null;
  ngOnInit(): void {
    this.editingId = this.route.snapshot.queryParamMap.get('id');
    if (this.editingId) this.api.myPosts().subscribe({ next: (r) => { const posts = Array.isArray(r) ? r : r.data ?? []; const post = posts.find((item) => String(item.id) === this.editingId); if (!post) { this.error = 'Post was not found or cannot be edited.'; return; } this.title = post.title; this.content = post.content_html || post.content || ''; }, error: () => { this.error = 'Could not load this post.'; } });
  }
  save(status: 'draft' | 'pending' = 'pending'): void {
    if (!this.title.trim() || !this.content.trim()) return;
    this.saving = true; this.error = '';
    const input = { title: this.title.trim(), content: this.content, status };
    const request = this.editingId ? this.api.updatePost(this.editingId, input) : this.api.createPost(input);
    request.subscribe({ next: () => { this.saving = false; this.message = status === 'draft' ? 'Draft saved.' : (this.editingId ? 'Post updated.' : 'Post submitted for review.'); if (this.editingId) void this.router.navigate(['/my-posts']); }, error: (err: { error?: { message?: string } }) => { this.saving = false; this.error = err.error?.message || 'Could not save this post. Check that your account has author access.'; } });
  }
}
