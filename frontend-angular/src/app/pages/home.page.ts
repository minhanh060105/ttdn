import { Component, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService, PostSummary } from '../services/api.service';

@Component({ selector: 'app-home-page', imports: [DatePipe, RouterLink], template: `
  <section class="hero"><p class="eyebrow">Independent writing</p><h1>Ideas worth reading.<br><span>People worth following.</span></h1><p>Discover stories from writers and publications in the TTDN community.</p><a class="button" routerLink="/register">Join TTDN</a></section>
  <div class="section-heading"><div><p class="eyebrow">Your reading list</p><h2>Latest stories</h2></div><a routerLink="/search">Explore all</a></div>
  @if (loading) { <p class="muted" role="status">Loading stories…</p> }
  @if (error) { <div class="notice error" role="alert">{{ error }} <button type="button" (click)="load()">Retry</button></div> }
  @if (!loading && posts.length === 0 && !error) { <p class="muted">No published stories yet.</p> }
  <div class="story-list">@for (post of posts; track post.id) { <article class="story-card"><p class="meta">{{ post.author?.display_name || 'TTDN writer' }} · {{ (post.published_at || post.created_at) | date:'mediumDate' }}</p><h3><a [routerLink]="['/post', post.slug]">{{ post.title }}</a></h3><p class="excerpt">{{ excerpt(post.content_html || post.content) }}</p><p class="meta">{{ post.reactions_count || 0 }} reactions · {{ post.comments_count || 0 }} comments</p></article> }</div>
`, })
export class HomePage implements OnInit {
  private readonly api = inject(ApiService);
  posts: PostSummary[] = [];
  loading = true;
  error = '';
  ngOnInit(): void { this.load(); }
  load(): void {
    this.loading = true; this.error = '';
    this.api.posts().subscribe({ next: (response) => { this.posts = Array.isArray(response) ? response : response.data ?? []; this.loading = false; }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not load stories from the API.'; this.loading = false; } });
  }
  excerpt(content?: string): string { return (content ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240); }
}
