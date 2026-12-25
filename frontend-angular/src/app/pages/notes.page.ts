import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../services/api.service';

@Component({ selector: 'app-notes-page', imports: [DatePipe, FormsModule], template: `
  <p class="eyebrow">Your writing</p><h1>Notes</h1><form class="search-form" (ngSubmit)="create()"><label class="sr-only" for="note">Write a note</label><input id="note" name="note" [(ngModel)]="content" maxlength="2000" placeholder="Share a short thought"><button class="button" [disabled]="saving || !content.trim()">{{ saving ? 'Posting…' : 'Post note' }}</button></form>@if (error) { <p class="notice error" role="alert">{{ error }}</p> }
  <div class="story-list">@for (note of notes; track note['id']) { <article class="story-card"><div class="record-head"><div><p class="excerpt">{{ note['content'] }}</p><p class="meta">{{ dateValue(note) | date:'mediumDate' }}</p></div><button class="button danger" type="button" (click)="remove(note)">Delete</button></div></article> }</div>
` })
export class NotesPage implements OnInit {
  private readonly api = inject(ApiService);
  notes: Record<string, unknown>[] = []; content = ''; saving = false; error = '';
  ngOnInit(): void { this.load(); }
  load(): void { this.api.notes().subscribe({ next: (r) => { this.notes = r.data ?? []; }, error: () => { this.error = 'Could not load notes.'; } }); }
  create(): void { if (!this.content.trim()) return; this.saving = true; this.api.createNote(this.content.trim()).subscribe({ next: () => { this.content = ''; this.saving = false; this.load(); }, error: (err: { error?: { message?: string } }) => { this.saving = false; this.error = err.error?.message || 'Sign in to create a note.'; } }); }
  remove(note: Record<string, unknown>): void { const id = note['id']; if (id == null || !window.confirm('Delete this note?')) return; this.api.deleteNote(String(id)).subscribe({ next: () => this.load(), error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not delete this note.'; } }); }
  dateValue(note: Record<string, unknown>): string | null { return typeof note['created_at'] === 'string' ? note['created_at'] : null; }
}
