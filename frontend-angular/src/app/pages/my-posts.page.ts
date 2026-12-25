import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, PostSummary } from '../services/api.service';

@Component({ selector: 'app-my-posts-page', imports: [DatePipe, RouterLink], template: `
  <p class="eyebrow">Writing desk</p><div class="section-heading"><h1>My posts</h1><a class="button" routerLink="/editor">Write a post</a></div>
  <div class="filter-tabs">@for (tab of tabs; track tab) { <button type="button" [class.active]="status === tab" (click)="filter(tab)">{{ tab }}</button> }</div>
  @if (error) { <p class="notice error" role="alert">{{ error }}</p> } @if (loading) { <p class="muted" role="status">Loading your posts…</p> }
  <div class="story-list">@for (post of posts; track post.id) { <article class="story-card"><div class="record-head"><div><p class="meta">{{ post.status || 'post' }} · {{ (post.created_at || post.published_at) | date:'mediumDate' }}</p><h2>{{ post.title }}</h2></div><div class="row-actions"><a class="button secondary" [routerLink]="['/editor']" [queryParams]="{ id: post.id }">Edit</a><button class="button danger" type="button" (click)="remove(post)">Delete</button></div></div><p class="excerpt">{{ excerpt(post.content_html || post.content) }}</p></article> } @empty { @if (!loading) { <p class="muted">No posts in this view.</p> } }</div>
` })
export class MyPostsPage implements OnInit {
  private readonly api = inject(ApiService);
  readonly tabs = ['all', 'draft', 'pending', 'published', 'rejected'];
  status = 'all'; posts: PostSummary[] = []; loading = true; error = '';
  ngOnInit(): void { this.load(); }
  filter(status: string): void { this.status = status; this.load(); }
  load(): void { this.loading = true; this.error = ''; this.api.myPosts(this.status).subscribe({ next: (response) => { this.posts = Array.isArray(response) ? response : response.data ?? []; this.loading = false; }, error: (err: { error?: { message?: string } }) => { this.loading = false; this.error = err.error?.message || 'Could not load your posts.'; } }); }
  remove(post: PostSummary): void { if (!window.confirm(`Delete “${post.title}”?`)) return; this.api.deletePost(post.id).subscribe({ next: () => this.load(), error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not delete this post.'; } }); }
  excerpt(content?: string): string { return (content ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220); }
}
