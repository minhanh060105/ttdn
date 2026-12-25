import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({ selector: 'app-login-page', imports: [FormsModule, RouterLink], template: `
  <section class="auth-card"><p class="eyebrow">Welcome back</p><h1>Sign in</h1><form (ngSubmit)="submit()"><label>Email<input name="email" type="email" autocomplete="email" required [(ngModel)]="email"></label><label>Password<input name="password" type="password" autocomplete="current-password" required [(ngModel)]="password"></label><button class="button" [disabled]="loading">{{ loading ? 'Signing in…' : 'Sign in' }}</button></form>@if (error) { <p class="notice error" role="alert">{{ error }}</p> }<p class="muted">New to TTDN? <a routerLink="/register">Create an account</a>.</p></section>
` })
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  email = ''; password = ''; loading = false; error = '';
  submit(): void { this.loading = true; this.error = ''; this.auth.login(this.email, this.password).subscribe({ next: () => { this.loading = false; void this.router.navigate(['/']); }, error: (err: { error?: { message?: string } }) => { this.loading = false; this.error = err.error?.message || 'Sign in failed.'; } }); }
}
