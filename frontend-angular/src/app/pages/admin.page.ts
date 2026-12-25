import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../services/api.service';

@Component({ selector: 'app-admin-page', imports: [FormsModule], template: `
  <p class="eyebrow">Administration</p><div class="section-heading"><h1>{{ title }}</h1>@if (section === 'categories' || section === 'languages') { <button class="button" type="button" (click)="newRecord()">Add {{ section === 'categories' ? 'category' : 'language' }}</button> }</div>
  @if (error) { <p class="notice error" role="alert">{{ error }}</p> } @if (message) { <p class="notice" role="status">{{ message }}</p> }
  @if (showForm) { <form class="admin-form story-card" (ngSubmit)="saveRecord()"><h2>{{ editingId === null ? 'Create' : 'Edit' }} {{ section === 'categories' ? 'category' : 'language' }}</h2><label>Name<input name="name" required maxlength="80" [(ngModel)]="name"></label>@if (section === 'categories') { <label>Slug<input name="slug" required maxlength="80" [(ngModel)]="slug"></label><label>Description<textarea name="description" rows="3" maxlength="300" [(ngModel)]="description"></textarea></label> } @else { <label>Code<input name="code" required maxlength="10" [(ngModel)]="code"></label><label class="check"><input type="checkbox" name="isDefault" [(ngModel)]="isDefault"> Default language</label> }<label class="check"><input type="checkbox" name="isActive" [(ngModel)]="isActive"> Active</label><div class="row-actions"><button class="button secondary" type="button" (click)="cancelForm()">Cancel</button><button class="button" [disabled]="saving">{{ saving ? 'Saving…' : 'Save' }}</button></div></form> }
  @if (loading) { <p class="muted" role="status">Loading records…</p> } @else { <div class="admin-list">@for (item of items; track item['id'] || item['code'] || $index) { <article class="story-card"><div class="record-head"><div><h2>{{ item['display_name'] || item['title'] || item['name'] || item['handle'] || item['email'] || item['code'] || ('Record ' + (item['id'] || $index + 1)) }}</h2><p class="meta">{{ item['email'] || item['handle'] || item['status'] || item['description'] || item['code'] || '' }}</p></div><div class="row-actions">@if (section === 'users' && item['id']) { <button class="button secondary" type="button" (click)="toggleUser(item)">{{ item['banned_at'] ? 'Unban' : 'Ban' }}</button> } @if (section === 'posts' && item['id']) { <button class="button" type="button" (click)="moderate(item, 'published')">Approve</button><button class="button danger" type="button" (click)="moderate(item, 'rejected')">Reject</button> } @if (section === 'reports' && item['id']) { <button class="button secondary" type="button" (click)="resolve(item)">Resolve</button> } @if ((section === 'categories' || section === 'languages') && item['id']) { <button class="button secondary" type="button" (click)="editRecord(item)">Edit</button><button class="button secondary" type="button" (click)="toggleActive(item)">{{ item['is_active'] === false || item['is_active'] === 0 ? 'Enable' : 'Disable' }}</button><button class="button danger" type="button" (click)="deleteRecord(item)">Delete</button> }</div></div><p class="excerpt">{{ item['content'] || item['reason'] || item['reject_reason'] || '' }}</p></article> } @empty { <p class="muted">No records.</p> }</div> }
` })
export class AdminPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  section = 'users'; title = ''; items: Record<string, unknown>[] = [];
  loading = true; saving = false; error = ''; message = ''; showForm = false;
  editingId: string | number | null = null;
  name = ''; slug = ''; code = ''; description = ''; isDefault = false; isActive = true;

  ngOnInit(): void {
    this.section = this.route.snapshot.paramMap.get('section') || String(this.route.snapshot.data['section'] || 'users');
    this.title = this.section === 'not-found' ? 'Page not found' : this.section[0].toUpperCase() + this.section.slice(1);
    if (this.section !== 'not-found') this.load(); else this.loading = false;
  }

  load(): void {
    this.loading = true; this.error = '';
    this.api.adminResource(this.section).subscribe({
      next: (response) => {
        const result = response as Record<string, unknown>;
        const raw = result['data'] ?? result['users'] ?? result['posts'] ?? result['reports'] ?? result['languages'];
        this.items = Array.isArray(raw) ? raw as Record<string, unknown>[] : [];
        this.loading = false;
      },
      error: (err: { error?: { message?: string } }) => { this.loading = false; this.error = err.error?.message || 'Could not load admin data.'; },
    });
  }

  newRecord(): void { this.resetForm(); this.showForm = true; }
  editRecord(item: Record<string, unknown>): void {
    this.editingId = item['id'] as string | number;
    this.name = String(item['name'] ?? ''); this.slug = String(item['slug'] ?? '');
    this.code = String(item['code'] ?? ''); this.description = String(item['description'] ?? '');
    this.isDefault = Boolean(item['is_default']); this.isActive = item['is_active'] !== false && item['is_active'] !== 0;
    this.showForm = true; this.error = '';
  }
  cancelForm(): void { this.showForm = false; this.resetForm(); }

  saveRecord(): void {
    if (!['categories', 'languages'].includes(this.section)) return;
    const body = this.section === 'categories'
      ? { name: this.name.trim(), slug: this.slug.trim(), description: this.description.trim(), is_active: this.isActive }
      : { name: this.name.trim(), code: this.code.trim(), is_default: this.isDefault, is_active: this.isActive };
    const section = this.section as 'categories' | 'languages';
    this.saving = true; this.error = '';
    const request = this.editingId === null
      ? this.api.adminCreate(section, body)
      : this.api.adminUpdate(section, this.editingId, body);
    request.subscribe({ next: () => { this.saving = false; this.message = 'Saved.'; this.cancelForm(); this.load(); }, error: (err: { error?: { message?: string } }) => { this.saving = false; this.error = err.error?.message || 'Save failed.'; } });
  }

  toggleActive(item: Record<string, unknown>): void {
    const id = item['id']; if (id == null || !['categories', 'languages'].includes(this.section)) return;
    const section = this.section as 'categories' | 'languages';
    const body = { is_active: item['is_active'] === false || item['is_active'] === 0 };
    this.api.adminUpdate(section, id as string | number, body).subscribe({ next: () => { this.message = 'Status updated.'; this.load(); }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not update status.'; } });
  }
  deleteRecord(item: Record<string, unknown>): void {
    const id = item['id']; if (id == null || !['categories', 'languages'].includes(this.section)) return;
    const section = this.section as 'categories' | 'languages';
    this.api.adminDelete(section, id as string | number).subscribe({ next: () => { this.message = 'Deleted.'; this.load(); }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Delete failed; this record may still be in use.'; } });
  }

  toggleUser(item: Record<string, unknown>): void { this.run(item, { action: item['banned_at'] ? 'unban' : 'ban', reason: 'Administrative action' }, 'Account status updated.'); }
  moderate(item: Record<string, unknown>, status: 'published' | 'rejected'): void { this.run(item, { status, rejection_reason: status === 'rejected' ? 'Please review the submission requirements.' : undefined }, `Post ${status}.`); }
  resolve(item: Record<string, unknown>): void { this.run(item, { status: 'resolved', action: 'resolve' }, 'Report resolved.'); }
  private run(item: Record<string, unknown>, body: Record<string, unknown>, success: string): void { const id = item['id']; if (id == null) return; this.api.adminAction(this.section, String(id), body).subscribe({ next: () => { this.message = success; this.load(); }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Action failed.'; } }); }
  private resetForm(): void { this.editingId = null; this.name = ''; this.slug = ''; this.code = ''; this.description = ''; this.isDefault = false; this.isActive = true; }
}
