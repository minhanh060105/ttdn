import { DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, PostSummary } from '../services/api.service';
import { AuthService } from '../services/auth.service';

interface ProfileData { id: string; handle: string; display_name: string; bio?: string | null; avatar_url?: string | null; role?: string; }

@Component({ selector: 'app-profile-page', imports: [DatePipe, FormsModule, RouterLink], template: `
  @if (loading) { <p class="muted" role="status">Loading profile…</p> }
  @if (error) { <p class="notice error" role="alert">{{ error }}</p> }
  @if (profile) { <section class="story-card profile-card"><p class="eyebrow">Writer profile</p><h1>{{ profile.display_name }}</h1><p class="meta">&#64;{{ profile.handle }} · {{ profile.role || 'member' }}</p><p class="excerpt">{{ profile.bio || 'No bio added yet.' }}</p><div class="profile-stats"><span>{{ followers }} followers</span><span>{{ following }} following</span></div>
    @if (isOwner && editing) { <form class="editor-form" (ngSubmit)="saveProfile()"><label>Display name<input name="displayName" required maxlength="120" [(ngModel)]="displayName"></label><label>Handle<input name="handle" required minlength="2" maxlength="30" [(ngModel)]="handle"></label><label>Bio<textarea name="bio" rows="4" maxlength="1000" [(ngModel)]="bio"></textarea></label><div class="row-actions"><button class="button secondary" type="button" (click)="editing = false">Cancel</button><button class="button" [disabled]="saving">{{ saving ? 'Saving…' : 'Save profile' }}</button></div></form> }
    @else { <div class="row-actions">@if (isOwner) { <button class="button secondary" type="button" (click)="startEditing()">Edit profile</button> } @else if (auth.isAuthenticated()) { <button class="button" type="button" (click)="toggleFollow()">{{ isFollowing ? 'Following' : 'Follow' }}</button> }</div> }
  </section>
  <div class="section-heading"><h2>Published posts</h2></div><div class="story-list">@for (post of posts; track post.id) { <article class="story-card"><p class="meta">{{ post.published_at || post.created_at | date:'mediumDate' }}</p><h3><a [routerLink]="['/post', post.slug]">{{ post.title }}</a></h3><p class="excerpt">{{ excerpt(post.content_html || post.content) }}</p></article> } @empty { @if (!postsLoading) { <p class="muted">No published posts yet.</p> } }</div>
  }
` })
export class ProfilePage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  profile: ProfileData | null = null; posts: PostSummary[] = [];
  loading = true; postsLoading = true; saving = false; editing = false; error = '';
  followers = 0; following = 0; isFollowing = false;
  displayName = ''; handle = ''; bio = '';
  get isOwner(): boolean { const user = this.auth.user(); return Boolean(user && this.profile && (String(user.id) === this.profile.id || user.handle === this.profile.handle)); }
  ngOnInit(): void {
    const identifier = this.route.snapshot.paramMap.get('handle') ?? '';
    this.api.searchUsers(identifier).subscribe({
      next: (response) => {
        const data = response as { user?: ProfileData; data?: ProfileData };
        this.profile = data.user ?? data.data ?? null;
        this.error = this.profile ? '' : 'Profile was not found.';
        this.loading = false;
        if (this.profile) { this.loadPosts(); this.loadFollowStats(); }
      },
      error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not load this profile.'; this.loading = false; this.postsLoading = false; },
    });
  }
  startEditing(): void { if (!this.profile) return; this.displayName = this.profile.display_name; this.handle = this.profile.handle; this.bio = this.profile.bio || ''; this.editing = true; }
  saveProfile(): void {
    if (!this.profile) return;
    this.saving = true; this.error = '';
    this.api.updateProfile(this.profile.handle, { display_name: this.displayName.trim(), handle: this.handle.trim(), bio: this.bio }).subscribe({ next: (r) => { const updated = r.user; if (updated) this.profile = { ...this.profile!, id: String(updated['id'] ?? this.profile!.id), handle: String(updated['handle'] ?? this.handle), display_name: String(updated['display_name'] ?? this.displayName), bio: String(updated['bio'] ?? this.bio) }; this.saving = false; this.editing = false; }, error: (err: { error?: { message?: string } }) => { this.saving = false; this.error = err.error?.message || 'Could not update the profile.'; } });
  }
  loadFollowStats(): void { if (!this.profile) return; this.api.followStats(this.profile.id).subscribe({ next: (s) => { this.followers = s.followers_count ?? 0; this.following = s.following_count ?? 0; this.isFollowing = s.is_following ?? false; } }); }
  toggleFollow(): void { if (!this.profile) return; this.api.toggleFollow(this.profile.id).subscribe({ next: (r) => { this.isFollowing = r.following ?? r.data?.is_following ?? false; this.followers = r.data?.followers_count ?? this.followers; this.following = r.data?.following_count ?? this.following; }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not update follow status.'; } }); }
  private loadPosts(): void { if (!this.profile) return; this.api.authorPosts(this.profile.id).subscribe({ next: (r) => { this.posts = r.data ?? []; this.postsLoading = false; }, error: () => { this.postsLoading = false; } }); }
  excerpt(content?: string): string { return (content ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220); }
}
