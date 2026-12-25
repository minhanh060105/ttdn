import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, PostComment, PostSummary } from '../services/api.service';
import { AuthService } from '../services/auth.service';

@Component({ selector: 'app-post-detail-page', imports: [DatePipe, FormsModule, RouterLink], template: `
  @if (loading) { <p class="muted" role="status">Loading story…</p> }
  @if (error) { <div class="notice error" role="alert">{{ error }}</div> }
  @if (post) { <article class="detail"><a class="back-link" routerLink="/">← Back to stories</a><p class="eyebrow">{{ post.author?.display_name || 'TTDN writer' }} · {{ (post.published_at || post.created_at) | date:'longDate' }}</p><h1>{{ post.title }}</h1><div class="post-content">{{ post.content_html || post.content }}</div><div class="reaction-bar"><span>{{ reactions.total }} reactions</span><button class="button secondary" type="button" (click)="react('like')">{{ reactions.my_reaction === 'like' ? 'Liked' : 'Like' }}</button><button class="button secondary" type="button" (click)="react('love')">{{ reactions.my_reaction === 'love' ? 'Loved' : 'Love' }}</button><button class="button secondary" type="button" (click)="react('insightful')">Insightful</button><button class="button secondary" type="button" (click)="toggleBookmark()">{{ savedNoteId ? 'Remove saved note' : 'Save as note' }}</button><button class="button secondary" type="button" (click)="reportPost()">Report</button><button class="button secondary" type="button" (click)="copyLink()">Copy link</button>@if (post.author?.handle && auth.user()?.handle !== post.author?.handle) { <button class="button secondary" type="button" (click)="followAuthor()">{{ followingAuthor ? 'Following author' : 'Follow author' }}</button> }</div>
    <section class="comments"><h2>Comments ({{ comments.length }})</h2><form class="comment-form" (ngSubmit)="comment()"><label class="sr-only" for="comment">Write a comment</label><textarea id="comment" name="comment" rows="3" maxlength="2000" required [(ngModel)]="commentText" placeholder="Join the conversation"></textarea><button class="button" [disabled]="sending || !commentText.trim()">{{ sending ? 'Posting…' : 'Post comment' }}</button></form>@if (interactionError) { <p class="notice error" role="alert">{{ interactionError }}</p> }@for (item of comments; track item.id) { <article class="comment"><div class="record-head"><p class="meta">{{ item.author?.display_name || item.author?.handle || 'Reader' }} · {{ item.created_at | date:'mediumDate' }}</p><button class="button secondary" type="button" (click)="reportComment(item)">Report</button></div><p>{{ item.content }}</p></article> } @empty { <p class="muted">No comments yet.</p> }</section>
  </article> }
` })
export class PostDetailPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);
  post: PostSummary | null = null;
  loading = true;
  error = '';
  comments: PostComment[] = [];
  reactions: { total: number; my_reaction: string | null } = { total: 0, my_reaction: null };
  commentText = ''; sending = false; interactionError = '';
  savedNoteId: string | number | null = null;
  followingAuthor = false;
  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.api.postBySlug(slug).subscribe({ next: (response) => { this.post = response.data ?? null; this.error = this.post ? '' : 'Story not found.'; this.loading = false; if (this.post) { this.loadInteractions(); this.loadSavedNote(); } }, error: (err: { status?: number }) => { this.error = err.status === 404 ? 'Story not found.' : 'Could not load this story.'; this.loading = false; } });
  }
  loadInteractions(): void {
    if (!this.post) return;
    this.api.comments(this.post.id).subscribe({ next: (r) => { this.comments = r.data ?? []; }, error: () => { this.interactionError = 'Could not load comments.'; } });
    this.api.reactions(this.post.id).subscribe({ next: (r) => { this.reactions = { total: r.data?.total ?? 0, my_reaction: r.data?.my_reaction ?? r.data?.user_reaction ?? null }; }, error: () => { this.interactionError = 'Could not load reactions.'; } });
    if (this.post.author?.handle && this.auth.isAuthenticated()) this.api.searchUsers(this.post.author.handle).subscribe({ next: (raw) => { const result = raw as { user?: { id?: string | number }; data?: { id?: string | number } }; const id = result.user?.id ?? result.data?.id; if (id != null) this.api.followStats(id).subscribe({ next: (stats) => { this.followingAuthor = stats.is_following ?? false; } }); } });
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
  private loadSavedNote(): void {
    const userId = this.auth.user()?.id; if (!this.post || !userId) return;
    const link = `${window.location.origin}/post/${encodeURIComponent(this.post.slug)}`;
    this.api.notes(userId, 1, 50).subscribe({ next: (r) => { const found = (r.data ?? []).find((note) => typeof note['content'] === 'string' && (note['content'] as string).includes(link)); this.savedNoteId = found?.['id'] as string | number | undefined ?? null; } });
  }
  toggleBookmark(): void {
    if (!this.post) return;
    if (this.savedNoteId !== null) { this.api.deleteNote(this.savedNoteId).subscribe({ next: () => { this.savedNoteId = null; }, error: (err: { error?: { message?: string } }) => { this.interactionError = err.error?.message || 'Could not remove saved note.'; } }); return; }
    const note = window.prompt('Add a note to save this story:'); if (note === null) return;
    const link = `${window.location.origin}/post/${encodeURIComponent(this.post.slug)}`;
    this.api.createNote(`${note.trim()}\n\nSaved story: ${this.post.title}\n${link}`).subscribe({ next: (r) => { const data = r['data'] as Record<string, unknown> | undefined; this.savedNoteId = data?.['id'] as string | number ?? null; }, error: (err: { error?: { message?: string } }) => { this.interactionError = err.error?.message || 'Sign in to save this story.'; } });
  }
  reportPost(): void {
    if (!this.post) return; const reason = window.prompt('Why are you reporting this story?'); if (!reason?.trim()) return;
    this.api.report({ target_type: 'post', target_id: Number(this.post.id), reason: reason.trim() }).subscribe({ next: () => { this.interactionError = 'Report submitted.'; }, error: (err: { error?: { message?: string } }) => { this.interactionError = err.error?.message || 'Could not submit this report.'; } });
  }
  followAuthor(): void { if (!this.post?.author?.handle) return; this.api.searchUsers(this.post.author.handle).subscribe({ next: (raw) => { const result = raw as { user?: { id?: string | number }; data?: { id?: string | number } }; const id = result.user?.id ?? result.data?.id; if (id == null) return; this.api.toggleFollow(id).subscribe({ next: (r) => { this.followingAuthor = r.following ?? false; }, error: (err: { error?: { message?: string } }) => { this.interactionError = err.error?.message || 'Could not follow author.'; } }); }, error: () => { this.interactionError = 'Could not load author profile.'; } }); }
  reportComment(comment: PostComment): void { const reason = window.prompt('Why are you reporting this comment?'); if (!reason?.trim()) return; this.api.report({ target_type: 'comment', target_id: Number(comment.id), reason: reason.trim() }).subscribe({ next: () => { this.interactionError = 'Report submitted.'; }, error: (err: { error?: { message?: string } }) => { this.interactionError = err.error?.message || 'Could not submit this report.'; } }); }
  copyLink(): void { void navigator.clipboard.writeText(window.location.href).then(() => { this.interactionError = 'Link copied.'; }).catch(() => { this.interactionError = 'Could not copy link in this browser.'; }); }
}
