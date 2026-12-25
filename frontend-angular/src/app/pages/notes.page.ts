import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

@Component({ selector: 'app-notes-page', imports: [DatePipe, FormsModule], template: `
  <p class="eyebrow">Your writing</p><h1>Notes</h1>
  <form class="editor-form story-card" (ngSubmit)="save()"><label>Note<textarea name="content" rows="4" maxlength="5000" required [(ngModel)]="content" placeholder="Share a short thought"></textarea></label><label>Image URL (optional)<input type="url" name="imageUrl" maxlength="500" [(ngModel)]="imageUrl" placeholder="https://…"></label><div class="row-actions"><button class="button secondary" type="button" (click)="clearForm()" [disabled]="saving">{{ editingId ? 'Cancel edit' : 'Clear' }}</button><button class="button" [disabled]="saving || !content.trim()">{{ saving ? 'Saving…' : (editingId ? 'Save changes' : 'Post note') }}</button></div></form>
  @if (error) { <p class="notice error" role="alert">{{ error }}</p> }@if (message) { <p class="notice" role="status">{{ message }}</p> }
  <div class="story-list">@for (note of notes; track note['id']) { <article class="story-card"><div class="record-head"><div><p class="excerpt">{{ note['content'] }}</p><p class="meta">{{ dateValue(note) | date:'mediumDate' }}</p></div><div class="row-actions"><button class="button secondary" type="button" (click)="edit(note)">Edit</button><button class="button danger" type="button" (click)="remove(note)">Delete</button></div></div>@if (note['image_url']) { <img class="note-image" [src]="note['image_url']" alt="Note image" loading="lazy"> }</article> }</div>
  @if (total > pageSize) { <nav class="pagination" aria-label="Notes pages"><button class="button secondary" type="button" [disabled]="page <= 1" (click)="go(page - 1)">Previous</button><span class="meta">Page {{ page }} of {{ pageCount }}</span><button class="button secondary" type="button" [disabled]="page >= pageCount" (click)="go(page + 1)">Next</button></nav> }
` })
export class NotesPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  readonly pageSize = 12;
  notes: Record<string, unknown>[] = []; content = ''; imageUrl = ''; saving = false; error = ''; message = ''; page = 1; total = 0; editingId: string | number | null = null;
  get pageCount(): number { return Math.max(1, Math.ceil(this.total / this.pageSize)); }
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; const authorId = this.auth.user()?.id; this.api.notes(authorId, this.page, this.pageSize).subscribe({ next: (r) => { this.notes = r.data ?? []; this.total = r.meta?.total ?? this.notes.length; }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not load notes.'; } }); }
  go(page: number): void { this.page = page; this.load(); }
  save(): void {
    const value = this.content.trim(); if (!value || this.saving) return; this.saving = true; this.error = '';
    const image = this.imageUrl.trim() || null;
    const request = this.editingId === null ? this.api.createNote(value, image) : this.api.updateNote(this.editingId, value, image);
    request.subscribe({ next: () => { this.saving = false; this.message = this.editingId === null ? 'Note posted.' : 'Note updated.'; this.clearForm(); this.page = 1; this.load(); }, error: (err: { error?: { message?: string } }) => { this.saving = false; this.error = err.error?.message || 'Could not save note.'; } });
  }
  edit(note: Record<string, unknown>): void { this.editingId = note['id'] as string | number; this.content = String(note['content'] ?? ''); this.imageUrl = String(note['image_url'] ?? ''); this.message = ''; }
  clearForm(): void { this.editingId = null; this.content = ''; this.imageUrl = ''; }
  remove(note: Record<string, unknown>): void { const id = note['id']; if (id == null || !window.confirm('Delete this note?')) return; this.api.deleteNote(String(id)).subscribe({ next: () => { if (this.notes.length === 1 && this.page > 1) this.page -= 1; this.load(); }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not delete this note.'; } }); }
  dateValue(note: Record<string, unknown>): string | null { return typeof note['created_at'] === 'string' ? note['created_at'] : null; }
}
