import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../services/api.service';

interface ProfileData { id: string; handle: string; display_name: string; bio?: string | null; avatar_url?: string | null; role?: string; }

@Component({ selector: 'app-profile-page', template: `
  @if (loading) { <p class="muted" role="status">Loading profile…</p> }
  @if (error) { <p class="notice error" role="alert">{{ error }}</p> }
  @if (profile) { <section class="story-card"><p class="eyebrow">Writer profile</p><h1>{{ profile.display_name }}</h1><p class="meta">&#64;{{ profile.handle }}</p><p class="excerpt">{{ profile.bio || 'No bio added yet.' }}</p></section> }
` })
export class ProfilePage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  profile: ProfileData | null = null; loading = true; error = '';
  ngOnInit(): void {
    const handle = this.route.snapshot.paramMap.get('handle') ?? '';
    this.api.searchUsers(handle).subscribe({ next: (response) => { const data = response as { user?: ProfileData; data?: ProfileData }; this.profile = data.user ?? data.data ?? null; this.error = this.profile ? '' : 'Profile was not found.'; this.loading = false; }, error: (err: { error?: { message?: string } }) => { this.error = err.error?.message || 'Could not load this profile.'; this.loading = false; } });
  }
}
