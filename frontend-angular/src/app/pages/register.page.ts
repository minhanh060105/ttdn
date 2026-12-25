import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

@Component({ selector: 'app-register-page', imports: [FormsModule, RouterLink], template: `
  <section class="auth-card"><p class="eyebrow">Join TTDN</p><h1>{{ awaitingCode ? 'Verify your email' : 'Create your account' }}</h1>
  @if (!awaitingCode) { <form (ngSubmit)="submit()"><label>Email<input name="email" type="email" autocomplete="email" required [(ngModel)]="email"></label><label>Password<input name="password" type="password" minlength="8" autocomplete="new-password" required [(ngModel)]="password"></label><button class="button" [disabled]="loading">{{ loading ? 'Sending…' : 'Create account' }}</button></form> }
  @else { <form (ngSubmit)="verify()"><p class="muted">Enter the verification code sent to {{ email }}.</p><label>Verification code<input name="otp" inputmode="numeric" autocomplete="one-time-code" required [(ngModel)]="otp"></label><button class="button" [disabled]="loading">{{ loading ? 'Verifying…' : 'Verify email' }}</button></form> }
  @if (message) { <p class="notice" role="status">{{ message }}</p> } @if (error) { <p class="notice error" role="alert">{{ error }}</p> }<p class="muted">Already registered? <a routerLink="/login">Sign in</a>.</p></section>
` })
export class RegisterPage {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  email = ''; password = ''; otp = ''; loading = false; awaitingCode = false; message = ''; error = '';
  submit(): void {
    this.loading = true; this.error = ''; this.message = '';
    this.api.register(this.email, this.password).subscribe({
      next: (response) => { this.loading = false; this.awaitingCode = true; this.message = String(response['message'] ?? 'Check your email for the verification code.'); },
      error: (err: { error?: { message?: string } }) => { this.loading = false; this.error = err.error?.message || 'Registration failed.'; },
    });
  }
  verify(): void {
    this.loading = true; this.error = '';
    this.api.verifyEmail(this.email, this.otp).subscribe({
      next: (response) => { this.loading = false; try { this.auth.acceptSession(response); sessionStorage.setItem('ttdn_pending_email', this.email); void this.router.navigate(['/onboarding']); } catch { this.error = 'Email verified but session data was incomplete.'; } },
      error: (err: { error?: { message?: string } }) => { this.loading = false; this.error = err.error?.message || 'Email verification failed.'; },
    });
  }
}
