import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

@Component({ selector: 'app-onboarding-page', imports: [FormsModule], template: `
  <section class="auth-card"><p class="eyebrow">Finish setting up</p><h1>Your profile</h1><form (ngSubmit)="submit()"><label>Display name<input name="displayName" required maxlength="120" [(ngModel)]="displayName"></label><label>Handle<input name="handle" required minlength="2" maxlength="30" [(ngModel)]="handle"></label><label>Bio<textarea name="bio" rows="4" maxlength="1000" [(ngModel)]="bio"></textarea></label><button class="button" [disabled]="loading">{{ loading ? 'Saving…' : 'Save profile' }}</button></form>@if (error) { <p class="notice error" role="alert">{{ error }}</p> }</section>
` })
export class OnboardingPage {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  displayName = ''; handle = ''; bio = ''; loading = false; error = '';
  submit(): void {
    const email = sessionStorage.getItem('ttdn_pending_email') ?? '';
    if (!email) { this.error = 'The verified registration session is missing. Please sign in again.'; return; }
    this.loading = true; this.error = '';
    this.api.completeProfile({ email, display_name: this.displayName, handle: this.handle, bio: this.bio }).subscribe({
      next: (response) => { this.loading = false; try { this.auth.acceptSession(response); sessionStorage.removeItem('ttdn_pending_email'); void this.router.navigate(['/']); } catch { this.error = 'Profile saved but the session response was incomplete.'; } },
      error: (err: { error?: { message?: string } }) => { this.loading = false; this.error = err.error?.message || 'Could not save the profile.'; },
    });
  }
}
