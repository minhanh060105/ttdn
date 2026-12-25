import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { ApiService, PostSummary } from '../services/api.service';

interface TagRecord { id?: string | number; name?: string; slug?: string; }

@Component({ selector: 'app-tag-page', imports: [RouterLink], template: `
  <p class="eyebrow">Explore</p><h1>{{ heading }}</h1><div class="filter-tabs"><a routerLink="/tag" [queryParams]="{ slug: 'trending' }">Trending</a>@for (tag of tags; track tag.id || tag.slug) { <a routerLink="/tag" [queryParams]="{ slug: tag.slug }" [class.active]="selected === tag.slug"># {{ tag.name }}</a> }</div>
  @if (error) { <p class="notice error" role="alert">{{ error }}</p> } @if (loading) { <p class="muted" role="status">Loading stories…</p> }
  <div class="story-list">@for (post of filteredPosts; track post.id) { <article class="story-card"><p class="meta">{{ post.author?.display_name || 'TTDN writer' }} · {{ post.published_at || post.created_at }}</p><h2><a [routerLink]="['/post', post.slug]">{{ post.title }}</a></h2><p class="excerpt">{{ excerpt(post.content_html || post.content) }}</p></article> } @empty { @if (!loading) { <p class="muted">No matching stories.</p> } }</div>
` })
export class TagPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  tags: TagRecord[] = []; posts: PostSummary[] = []; selected = 'trending'; loading = true; error = '';
  get heading(): string { return this.tags.find((tag) => tag.slug === this.selected)?.name || (this.selected === 'trending' ? 'Trending stories' : `#${this.selected}`); }
  get filteredPosts(): PostSummary[] { return this.selected === 'trending' ? this.posts : this.posts.filter((post) => (post as PostSummary & { tags?: TagRecord[] }).tags?.some((tag) => tag.slug === this.selected)); }
  ngOnInit(): void { this.route.queryParamMap.subscribe((params) => { this.selected = params.get('slug') || 'trending'; this.load(); }); }
  load(): void {
    this.loading = true; this.error = '';
    this.api.tags().subscribe({ next: (response) => { const result = response as { data?: TagRecord[] }; this.tags = Array.isArray(result) ? result : result.data ?? []; }, error: () => { this.error = 'Could not load tags.'; } });
    const request = this.selected === 'trending' ? this.api.trending() : this.api.posts({ tag: this.selected });
    request.subscribe({ next: (response) => { this.posts = Array.isArray(response) ? response : response.data ?? []; this.loading = false; }, error: (err: { error?: { message?: string } }) => { this.loading = false; this.error = err.error?.message || 'Could not load stories for this tag.'; } });
  }
  excerpt(content?: string): string { return (content ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220); }
}
