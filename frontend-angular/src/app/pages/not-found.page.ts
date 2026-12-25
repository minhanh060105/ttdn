import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({ selector: 'app-not-found-page', imports: [RouterLink], template: `<section class="auth-card"><p class="eyebrow">404</p><h1>Page not found</h1><p class="muted">The page may have moved or the address may be incorrect.</p><a class="button" routerLink="/">Back home</a></section>` })
export class NotFoundPage {}
