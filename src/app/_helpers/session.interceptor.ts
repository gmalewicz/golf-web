import { Player } from '@/_models/player';
import { AuthenticationService } from '@/_services/authentication.service';
import { HttpService } from '@/_services/http.service';
import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, throwError } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { isRateLimited } from './rate-limit';

@Injectable()
export class SessionRecoveryInterceptor implements HttpInterceptor {
  private readonly httpService = inject(HttpService);
  private readonly authenticationService = inject(AuthenticationService);
  private readonly router = inject(Router);

  private _checkTokenExpiryErr(error: HttpErrorResponse): boolean {
    // RFC 6750: access token expired — server signals this via
    // 401 + WWW-Authenticate: Bearer error="token_expired"
    const wwwAuth = error.headers?.get('WWW-Authenticate') ?? '';
    return error?.status === 401 && wwwAuth.includes('token_expired');
  }

  private _readXsrfToken(): string | null {
    const match = /(?:^|;\s*)XSRF-TOKEN=([^;]+)/.exec(document.cookie);
    return match ? decodeURIComponent(match[1]) : null;
  }

  intercept(
    req: HttpRequest<unknown>,
    next: HttpHandler
  ): Observable<HttpEvent<unknown>> {
    if (req.url === 'rest/Authenticate' || req.url === 'rest/AddPlayer' || req.url.startsWith('rest/Refresh')
                                        || req.url.startsWith('signin') || req.url.startsWith('rest/GetSocialPlayer')) {
      return next.handle(req);
    } else {
      return next.handle(req).pipe(
        catchError((error) => {
          if (error instanceof HttpErrorResponse && this._checkTokenExpiryErr(error)) {
            const currentPlayer: Player = this.authenticationService.currentPlayerValue;
            return this.httpService.refresh(currentPlayer.id).pipe(
              switchMap(() => next.handle(req)),
              catchError((refreshError) => {
                // the session is still valid, the user only has to wait
                if (isRateLimited(refreshError)) {
                  return throwError(() => refreshError);
                }
                this.authenticationService.logout();
                this.router.navigate(['/login']).catch(e => console.log(e));
                return throwError(() => refreshError);
              })
            );
          }
          // the 403 response re-seeds the XSRF-TOKEN cookie; resend once with the fresh token
          if (error instanceof HttpErrorResponse && error.status === 403 && !req.headers.has('X-CSRF-Retry')) {
            const token = this._readXsrfToken();
            let retried = req.clone({ setHeaders: { 'X-CSRF-Retry': '1' } });
            if (token) {
              retried = retried.clone({ setHeaders: { 'X-XSRF-TOKEN': token } });
            }
            return next.handle(retried);
          }
          return throwError(() => error);
        })
      );
    }
  }
}
