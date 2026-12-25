import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, PostComment, PostSummary } from '../services/api.service';
import { AuthService } from '../services/auth.service';

interface FeedCategory { id: number; name: string; slug?: string; }

@Component({ selector: 'app-home-page', imports: [DatePipe, FormsModule, RouterLink], template: `
  <section class="hero"><p class="eyebrow">Independent writing</p><h1>Ideas worth reading.<br><span>People worth following.</span></h1><p>Discover stories from writers and publications in the TTDN community.</p><a class="button" routerLink="/register">Join TTDN</a></section>
  <div class="section-heading"><div><p class="eyebrow">Your reading list</p><h2>Stories</h2></div><a routerLink="/search">Explore all</a></div>
  <div class="filter-tabs" aria-label="Feed mode"><button type="button" [class.active]="mode === 'for_you'" (click)="selectMode('for_you')">For you</button><button type="button" [class.active]="mode === 'following'" (click)="selectMode('following')">Following</button></div>
  <div class="filter-tabs" aria-label="Categories"><button type="button" [class.active]="categoryId === null" (click)="selectCategory(null)">All</button>@for (category of categories; track category.id) { <button type="button" [class.active]="categoryId === category.id" (click)="selectCategory(category.id)">{{ category.name }}</button> }</div>
  @if (loading) { <p class="muted" role="status">Loading stories…</p> }
  @if (error) { <div class="notice error" role="alert">{{ error }} <button type="button" (click)="load()">Retry</button></div> }
  @if (!loading && posts.length === 0 && !error) { <p class="muted">No published stories yet.</p> }
  <div class="story-list">@for (post of posts; track post.id) { <article class="story-card"><p class="meta"><a [routerLink]="['/profile', post.author?.handle]">{{ post.author?.display_name || 'TTDN writer' }}</a> · {{ (post.published_at || post.created_at) | date:'mediumDate' }}</p><h3><a [routerLink]="['/post', post.slug]">{{ post.title }}</a></h3><p class="excerpt">{{ excerpt(post.content_html || post.content) }}</p><div class="row-actions"><button class="button secondary" type="button" (click)="react(post,'like')">{{ post['user_reaction'] === 'like' ? 'Liked' : 'Like' }} · {{ post.reactions_count || 0 }}</button><button class="button secondary" type="button" (click)="toggleComments(post)">Comments ({{ post.comments_count || 0 }})</button><button class="button secondary" type="button" (click)="saveAsNote(post)">Save as note</button><button class="button secondary" type="button" (click)="report(post)">Report</button></div>
    @if (commentPostId === String(post.id)) { <section class="comments"><form class="comment-form" (ngSubmit)="comment(post)"><label class="sr-only" [for]="'comment-' + post.id">Write a comment</label><textarea [id]="'comment-' + post.id" [name]="'comment-' + post.id" rows="2" maxlength="2000" [value]="commentDrafts[String(post.id)] || ''" (input)="setDraft(post.id,$event)" placeholder="Join the conversation"></textarea><button class="button" [disabled]="sending">Post comment</button></form>@for (item of comments[String(post.id)] || []; track item.id) { <div class="comment"><p class="meta">{{ item.author?.display_name || item.author?.handle || 'Reader' }}</p><p>{{ item.content }}</p></div> }</section> }
  </article> }</div>
  <section class="recommendations"><div class="section-heading"><div><p class="eyebrow">Community</p><h2>Writers to follow</h2></div></div><div class="screen-grid">@for (author of authors; track author.id) { <article class="story-card"><h3><a [routerLink]="['/profile',author.handle]">{{ author.display_name }}</a></h3><p class="meta">&#64;{{ author.handle }} · {{ author.posts_count || 0 }} stories · {{ author.followers_count || 0 }} followers</p><button class="button secondary" type="button" (click)="follow(author)">{{ author.is_following ? 'Following' : 'Follow' }}</button></article> }@empty { @if (!authorsLoading) { <p class="muted">No writer recommendations available.</p> } }</div></section>
  @if (popular.length) { <section class="recommendations"><div class="section-heading"><div><p class="eyebrow">Popular</p><h2>Trending stories</h2></div></div><div class="story-list">@for (post of popular; track post.id) { <article class="story-card"><h3><a [routerLink]="['/post',post.slug]">{{ post.title }}</a></h3><p class="meta">{{ post.reactions_count || 0 }} reactions · {{ post.comments_count || 0 }} comments</p></article> }</div></section> }
  @if (message) { <p class="notice" role="status">{{ message }}</p> }
` })
export class HomePage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  posts: PostSummary[] = [];
  categories: FeedCategory[] = [];
  authors: Array<{ id: string | number; display_name: string; handle: string; posts_count?: number; followers_count?: number; is_following?: boolean }> = [];
  popular: PostSummary[] = [];
  comments: Record<string, PostComment[]> = {};
  commentDrafts: Record<string, string> = {};
  mode: 'for_you' | 'following' = 'for_you';
  categoryId: number | null = null;
  commentPostId: string | null = null;
  loading = true; authorsLoading = true; sending = false; error = ''; message = '';
  ngOnInit(): void {
    this.api.categories().subscribe({ next: (response) => { this.categories = (response.data ?? []) as unknown as FeedCategory[]; } });
    this.api.suggestedAuthors().subscribe({ next: (response) => { this.authors = response.data ?? []; this.authorsLoading = false; }, error: () => { this.authorsLoading = false; } });
    this.api.trending({ limit: '5' }).subscribe({ next: (response) => { this.popular = response.data ?? []; } });
    this.load();
  }
  load(): void {
    this.loading = true; this.error = '';
    const params: Record<string, string> = { feed: this.mode };
    if (this.categoryId !== null) params['categoryIds'] = String(this.categoryId);
    this.api.posts(params).subscribe({ next: (response) => { this.posts = Array.isArray(response) ? response : response.data ?? []; this.loading = false; }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not load stories from the API.'; this.loading = false; } });
  }
  selectMode(mode: 'for_you' | 'following'): void { if (mode === 'following' && !this.auth.isAuthenticated()) { void this.router.navigate(['/login']); return; } this.mode = mode; this.load(); }
  selectCategory(id: number | null): void { this.categoryId = id; this.load(); }
  toggleComments(post: PostSummary): void {
    const id = String(post.id);
    this.commentPostId = this.commentPostId === id ? null : id;
    if (this.comments[id]) return;
    this.api.comments(post.id).subscribe({ next: (r) => { this.comments[id] = r.data ?? []; }, error: () => { this.error = 'Could not load comments.'; } });
  }
  setDraft(id: string | number, event: Event): void { this.commentDrafts[String(id)] = (event.target as HTMLTextAreaElement).value; }
  comment(post: PostSummary): void {
    const id = String(post.id); const content = (this.commentDrafts[id] || '').trim(); if (!content || this.sending) return;
    this.sending = true;
    this.api.createComment(post.id, content).subscribe({ next: () => { this.commentDrafts[id] = ''; this.sending = false; this.api.comments(post.id).subscribe({ next: (r) => { this.comments[id] = r.data ?? []; } }); }, error: (err: { error?: { message?: string } }) => { this.sending = false; this.error = err.error?.message || 'Sign in to comment.'; } });
  }
  react(post: PostSummary, type: string): void { this.api.toggleReaction(post.id, type).subscribe({ next: () => this.load(), error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Sign in to react.'; } }); }
  saveAsNote(post: PostSummary): void {
    const note = window.prompt('Add a note to save this story:'); if (note === null) return;
    const link = `${window.location.origin}/post/${encodeURIComponent(post.slug)}`;
    const content = `${note.trim()}\n\nSaved story: ${post.title}\n${link}`.trim();
    if (!content) return;
    this.api.createNote(content).subscribe({ next: () => { this.message = 'Saved to your notes.'; }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Sign in to save a note.'; } });
  }
  report(post: PostSummary): void {
    const reason = window.prompt('Why are you reporting this story?'); if (!reason?.trim()) return;
    this.api.report({ target_type: 'post', target_id: Number(post.id), reason: reason.trim() }).subscribe({ next: () => { this.message = 'Report submitted.'; }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not submit this report.'; } });
  }
  follow(author: { id: string | number; is_following?: boolean }): void { this.api.toggleFollow(author.id).subscribe({ next: (response) => { author.is_following = response.following ?? !author.is_following; this.message = author.is_following ? 'You are following this writer.' : 'You unfollowed this writer.'; }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Sign in to follow writers.'; } }); }
  excerpt(content?: string): string { return (content ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240); }
  String(value: string | number): string { return String(value); }
}
