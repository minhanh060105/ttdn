import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../services/api.service';

@Component({ selector: 'app-editor-page', imports: [FormsModule], template: `
  <p class="eyebrow">Writing desk</p><h1>New post</h1><form class="editor-form" (ngSubmit)="save()"><label>Title<input name="title" required maxlength="255" [(ngModel)]="title"></label><label>Story<textarea name="content" required rows="16" [(ngModel)]="content"></textarea></label><div class="editor-actions"><button class="button secondary" type="button" [disabled]="saving" (click)="save('draft')">Save draft</button><button class="button" type="submit" [disabled]="saving">Submit for review</button></div></form>@if (message) { <p class="notice" role="status">{{ message }}</p> }@if (error) { <p class="notice error" role="alert">{{ error }}</p> }
` })
export class EditorPage {
  private readonly api = inject(ApiService);
  title = ''; content = ''; saving = false; message = ''; error = '';
  save(status: 'draft' | 'pending' = 'pending'): void { if (!this.title.trim() || !this.content.trim()) return; this.saving = true; this.error = ''; this.api.createPost({ title: this.title.trim(), content: this.content, status }).subscribe({ next: () => { this.saving = false; this.message = status === 'draft' ? 'Draft saved.' : 'Post submitted for review.'; }, error: (err: { error?: { message?: string } }) => { this.saving = false; this.error = err.error?.message || 'Could not save this post. Check that your account has author access.'; } }); }
}
