import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../services/api.service';

@Component({ selector: 'app-admin-page', template: `
  <p class="eyebrow">Administration</p><h1>{{ title }}</h1>@if (error) { <p class="notice error" role="alert">{{ error }}</p> }@if (message) { <p class="notice" role="status">{{ message }}</p> }
  @if (loading) { <p class="muted" role="status">Loading records…</p> }@else { <div class="admin-list">@for (item of items; track item['id'] || item['code'] || $index) { <article class="story-card"><div class="record-head"><div><h2>{{ item['display_name'] || item['title'] || item['name'] || item['handle'] || item['email'] || item['code'] || ('Record ' + (item['id'] || $index + 1)) }}</h2><p class="meta">{{ item['email'] || item['handle'] || item['status'] || item['description'] || '' }}</p></div>@if (section === 'users' && item['id']) { <button class="button secondary" type="button" (click)="toggleUser(item)">{{ item['is_active'] === false ? 'Unban' : 'Ban' }}</button> }@if (section === 'posts' && item['id']) { <div class="row-actions"><button class="button" type="button" (click)="moderate(item, 'published')">Approve</button><button class="button danger" type="button" (click)="moderate(item, 'rejected')">Reject</button></div> }@if (section === 'reports' && item['id']) { <button class="button secondary" type="button" (click)="resolve(item)">Resolve</button> }</div><p class="excerpt">{{ item['content'] || item['reason'] || item['reject_reason'] || '' }}</p></article> } @empty { <p class="muted">No records.</p> }</div> }
` })
export class AdminPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  section = 'users'; title = ''; items: Record<string, unknown>[] = []; loading = true; error = ''; message = '';
  ngOnInit(): void { this.section = this.route.snapshot.paramMap.get('section') || String(this.route.snapshot.data['section'] || 'users'); this.title = this.section === 'not-found' ? 'Page not found' : this.section[0].toUpperCase() + this.section.slice(1); if (this.section !== 'not-found') this.load(); else this.loading = false; }
  load(): void { this.loading = true; this.api.adminResource(this.section).subscribe({ next: (response) => { const data = response as { data?: unknown; users?: unknown; posts?: unknown; reports?: unknown }; const raw = data.data ?? data.users ?? data.posts ?? data.reports ?? response; this.items = Array.isArray(raw) ? raw as Record<string, unknown>[] : []; this.loading = false; }, error: (err: { error?: { message?: string } }) => { this.loading = false; this.error = err.error?.message || 'Could not load admin data.'; } }); }
  toggleUser(item: Record<string, unknown>): void { this.run(item, { action: item['is_active'] === false ? 'unban' : 'ban', reason: 'Administrative action' }, 'Account status updated.'); }
  moderate(item: Record<string, unknown>, status: 'published' | 'rejected'): void { this.run(item, { status, rejection_reason: status === 'rejected' ? 'Please review the submission requirements.' : undefined }, `Post ${status}.`); }
  resolve(item: Record<string, unknown>): void { this.run(item, { status: 'resolved', action: 'resolve' }, 'Report resolved.'); }
  private run(item: Record<string, unknown>, body: Record<string, unknown>, success: string): void { const id = item['id']; if (id == null) return; this.api.adminAction(this.section, String(id), body).subscribe({ next: () => { this.message = success; this.load(); }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Action failed.'; } }); }
}
