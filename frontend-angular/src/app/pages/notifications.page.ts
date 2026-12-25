import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../services/api.service';

@Component({ selector: 'app-notifications-page', imports: [DatePipe, RouterLink], template: `
  <div class="section-heading"><div><p class="eyebrow">Activity</p><h1>Notifications</h1><p class="meta">{{ unread }} unread</p></div><button class="button secondary" type="button" [disabled]="unread === 0 || saving" (click)="markAll()">Mark all read</button></div>
  @if (error) { <p class="notice error" role="alert">{{ error }}</p> }@if (loading) { <p class="muted" role="status">Loading notifications…</p> }
  <div class="story-list">@for (item of items; track item['id']) { <article class="story-card" [class.notification-unread]="!item['is_read']"><div class="record-head"><div><p class="meta">{{ item['actor_name'] }} · {{ dateValue(item) | date:'medium' }}</p><p>{{ item['message'] }}</p></div>@if (!item['is_read']) { <button class="button secondary" type="button" (click)="markOne(item)">Mark read</button> }</div>@if (item['target_url']) { <a [routerLink]="target(item)">Open</a> }</article> }@empty { @if (!loading) { <p class="muted">You are all caught up.</p> } }</div>
` })
export class NotificationsPage implements OnInit {
  private readonly api = inject(ApiService);
  items: Record<string, unknown>[] = []; unread = 0; loading = true; saving = false; error = '';
  ngOnInit(): void { this.load(); }
  load(): void { this.loading = true; this.api.notifications().subscribe({ next: (r) => { this.items = r.data ?? []; this.unread = r.unread_count ?? this.items.filter((item) => !item['is_read']).length; this.loading = false; }, error: (err: { error?: { message?: string } }) => { this.loading = false; this.error = err.error?.message || 'Could not load notifications.'; } }); }
  markOne(item: Record<string, unknown>): void { const id = item['id']; if (id == null) return; this.api.markNotificationRead(String(id)).subscribe({ next: () => { item['is_read'] = true; this.unread = Math.max(0, this.unread - 1); }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not mark notification read.'; } }); }
  markAll(): void { this.saving = true; this.api.markAllNotificationsRead().subscribe({ next: () => { this.items = this.items.map((item) => ({ ...item, is_read: true })); this.unread = 0; this.saving = false; }, error: (err: { error?: { message?: string } }) => { this.saving = false; this.error = err.error?.message || 'Could not mark notifications read.'; } }); }
  target(item: Record<string, unknown>): string { const value = String(item['target_url'] ?? ''); return value.startsWith('/') ? value : `/${value}`; }
  dateValue(item: Record<string, unknown>): string | null { return typeof item['created_at'] === 'string' ? item['created_at'] : null; }
}
