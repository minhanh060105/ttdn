import { HttpBackend, HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const rawHttp = new HttpClient(inject(HttpBackend));
  const origin = (window as Window & { API_ORIGIN?: string }).API_ORIGIN
    ?? (['localhost', '127.0.0.1'].includes(window.location.hostname)
      ? 'http://localhost:3000'
      : 'https://api.mikhangduong.id.vn');
  const token = sessionStorage.getItem('ttdn_access_token');
  const withToken = token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
  return next(withToken).pipe(catchError((error: unknown) => {
    if (!(error instanceof HttpErrorResponse) || error.status !== 401 || !token || request.url.includes('/api/auth/')) {
      return throwError(() => error);
    }
    return rawHttp.post<Record<string, unknown>>(`${origin.replace(/\/$/, '')}/api/auth/refresh`, {}, { withCredentials: true }).pipe(
      switchMap((response) => {
        const renewed = String(response['token'] ?? '');
        if (!renewed) { auth.logout(); return throwError(() => error); }
        auth.replaceAccessToken(renewed);
        return next(request.clone({ setHeaders: { Authorization: `Bearer ${renewed}` } }));
      }),
      catchError((refreshError: unknown) => { auth.logout(); return throwError(() => refreshError); }),
    );
  }));
};
