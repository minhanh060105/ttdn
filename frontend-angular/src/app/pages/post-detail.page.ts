import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, PostSummary } from '../services/api.service';

@Component({ selector: 'app-post-detail-page', imports: [DatePipe, RouterLink], template: `
  @if (loading) { <p class="muted" role="status">Loading story…</p> }
  @if (error) { <div class="notice error" role="alert">{{ error }}</div> }
  @if (post) { <article class="detail"><a class="back-link" routerLink="/">← Back to stories</a><p class="eyebrow">{{ post.author?.display_name || 'TTDN writer' }} · {{ (post.published_at || post.created_at) | date:'longDate' }}</p><h1>{{ post.title }}</h1><div class="post-content">{{ post.content_html || post.content }}</div><p class="meta">{{ post.reactions_count || 0 }} reactions · {{ post.comments_count || 0 }} comments</p></article> }
` })
export class PostDetailPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  post: PostSummary | null = null;
  loading = true;
  error = '';
  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.api.postBySlug(slug).subscribe({ next: (response) => { this.post = response.data ?? null; this.error = this.post ? '' : 'Story not found.'; this.loading = false; }, error: (err: { status?: number }) => { this.error = err.status === 404 ? 'Story not found.' : 'Could not load this story.'; this.loading = false; } });
  }
}
