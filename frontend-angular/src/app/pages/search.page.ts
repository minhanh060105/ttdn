import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, PostSummary } from '../services/api.service';

@Component({ selector: 'app-search-page', imports: [FormsModule, RouterLink], template: `
  <p class="eyebrow">Discover</p><h1>Search stories</h1>
  <form class="search-form" (ngSubmit)="search()"><label class="sr-only" for="query">Search posts</label><input id="query" name="query" [(ngModel)]="query" placeholder="Search titles and stories"><button class="button" type="submit" [disabled]="loading">{{ loading ? 'Searching…' : 'Search' }}</button></form>
  @if (error) { <p class="notice error" role="alert">{{ error }}</p> }
  @if (searched && !loading && posts.length === 0 && !error) { <p class="muted">No matching stories.</p> }
  <div class="story-list">@for (post of posts; track post.id) { <article class="story-card"><p class="meta">{{ post.author?.display_name || 'TTDN writer' }}</p><h2><a [routerLink]="['/post', post.slug]">{{ post.title }}</a></h2><p class="excerpt">{{ (post.content_html || post.content || '').replaceAll('<',' ').slice(0, 220) }}</p></article> }</div>
` })
export class SearchPage {
  private readonly api = inject(ApiService);
  query = '';
  posts: PostSummary[] = [];
  loading = false;
  searched = false;
  error = '';
  search(): void {
    if (!this.query.trim()) return;
    this.loading = true; this.searched = true; this.error = '';
    this.api.posts({ q: this.query.trim() }).subscribe({ next: (response) => { this.posts = Array.isArray(response) ? response : response.data ?? []; this.loading = false; }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Search is unavailable.'; this.loading = false; } });
  }
}
