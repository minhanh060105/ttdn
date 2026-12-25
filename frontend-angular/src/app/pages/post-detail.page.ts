import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, PostComment, PostSummary } from '../services/api.service';

@Component({ selector: 'app-post-detail-page', imports: [DatePipe, FormsModule, RouterLink], template: `
  @if (loading) { <p class="muted" role="status">Loading story…</p> }
  @if (error) { <div class="notice error" role="alert">{{ error }}</div> }
  @if (post) { <article class="detail"><a class="back-link" routerLink="/">← Back to stories</a><p class="eyebrow">{{ post.author?.display_name || 'TTDN writer' }} · {{ (post.published_at || post.created_at) | date:'longDate' }}</p><h1>{{ post.title }}</h1><div class="post-content">{{ post.content_html || post.content }}</div><div class="reaction-bar"><span>{{ reactions.total }} reactions</span><button class="button secondary" type="button" (click)="react('like')">{{ reactions.my_reaction === 'like' ? 'Liked' : 'Like' }}</button><button class="button secondary" type="button" (click)="react('love')">{{ reactions.my_reaction === 'love' ? 'Loved' : 'Love' }}</button><button class="button secondary" type="button" (click)="react('insightful')">{{ reactions.my_reaction === 'insightful' ? 'Insightful' : 'Insightful' }}</button></div>
    <section class="comments"><h2>Comments ({{ comments.length }})</h2><form class="comment-form" (ngSubmit)="comment()"><label class="sr-only" for="comment">Write a comment</label><textarea id="comment" name="comment" rows="3" maxlength="2000" required [(ngModel)]="commentText" placeholder="Join the conversation"></textarea><button class="button" [disabled]="sending || !commentText.trim()">{{ sending ? 'Posting…' : 'Post comment' }}</button></form>@if (interactionError) { <p class="notice error" role="alert">{{ interactionError }}</p> }@for (item of comments; track item.id) { <article class="comment"><p class="meta">{{ item.author?.display_name || item.author?.handle || 'Reader' }} · {{ item.created_at | date:'mediumDate' }}</p><p>{{ item.content }}</p></article> } @empty { <p class="muted">No comments yet.</p> }</section>
  </article> }
` })
export class PostDetailPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  post: PostSummary | null = null;
  loading = true;
  error = '';
  comments: PostComment[] = [];
  reactions: { total: number; my_reaction: string | null } = { total: 0, my_reaction: null };
  commentText = ''; sending = false; interactionError = '';
  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.api.postBySlug(slug).subscribe({ next: (response) => { this.post = response.data ?? null; this.error = this.post ? '' : 'Story not found.'; this.loading = false; if (this.post) this.loadInteractions(); }, error: (err: { status?: number }) => { this.error = err.status === 404 ? 'Story not found.' : 'Could not load this story.'; this.loading = false; } });
  }
  loadInteractions(): void {
    if (!this.post) return;
    this.api.comments(this.post.id).subscribe({ next: (r) => { this.comments = r.data ?? []; }, error: () => { this.interactionError = 'Could not load comments.'; } });
    this.api.reactions(this.post.id).subscribe({ next: (r) => { this.reactions = { total: r.data?.total ?? 0, my_reaction: r.data?.my_reaction ?? r.data?.user_reaction ?? null }; }, error: () => { this.interactionError = 'Could not load reactions.'; } });
  }
  react(type: string): void {
    if (!this.post) return;
    this.api.toggleReaction(this.post.id, type).subscribe({ next: () => this.loadInteractions(), error: (err: { error?: { message?: string } }) => { this.interactionError = err.error?.message || 'Sign in to react.'; } });
  }
  comment(): void {
    if (!this.post || !this.commentText.trim()) return;
    this.sending = true; this.interactionError = '';
    this.api.createComment(this.post.id, this.commentText.trim()).subscribe({ next: () => { this.commentText = ''; this.sending = false; this.loadInteractions(); }, error: (err: { error?: { message?: string } }) => { this.sending = false; this.interactionError = err.error?.message || 'Sign in to comment.'; } });
  }
}
