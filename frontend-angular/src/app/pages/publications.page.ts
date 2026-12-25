import { Component, OnInit, inject } from '@angular/core';
import { ApiService } from '../services/api.service';

@Component({ selector: 'app-publications-page', template: `
  <p class="eyebrow">Channels</p><h1>Publications</h1>@if (message) { <p class="notice" role="status">{{ message }}</p> }@if (error) { <p class="notice error" role="alert">{{ error }}</p> }
  <div class="story-list">@for (publication of items; track publication['id']) { <article class="story-card"><h2>{{ publication['name'] || 'Publication' }}</h2><p class="excerpt">{{ publication['description'] || 'A publication from the TTDN community.' }}</p><button class="button" type="button" (click)="subscribe(publication['id'])">Subscribe</button></article> }</div>
  @if (!loading && items.length === 0 && !error) { <p class="muted">No publications available.</p> }
` })
export class PublicationsPage implements OnInit {
  private readonly api = inject(ApiService);
  items: Record<string, unknown>[] = []; loading = true; error = ''; message = '';
  ngOnInit(): void { this.load(); }
  load(): void { this.loading = true; this.api.publications().subscribe({ next: (r) => { this.items = r.data ?? []; this.loading = false; }, error: () => { this.error = 'Could not load publications.'; this.loading = false; } }); }
  subscribe(id: unknown): void { if (id == null) return; this.message = ''; this.api.subscribeToPublication(String(id)).subscribe({ next: () => { this.message = 'Subscription saved.'; }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Sign in to subscribe.'; } }); }
}
