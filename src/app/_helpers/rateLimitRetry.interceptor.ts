import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError, timer } from 'rxjs';
import { retry } from 'rxjs/operators';
import { retryAfterSeconds } from './rate-limit';

const MAX_WAIT_SECONDS = 5;

// Repeats a rate limited GET once when the wait is short. Other methods are never repeated, because the user would not
// know that the request is sent later. Must be the last interceptor, so that only the backend call is repeated.
@Injectable()
export class RateLimitRetryInterceptor implements HttpInterceptor {

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {

    if (request.method !== 'GET') {
      return next.handle(request);
    }

    return next.handle(request).pipe(
      retry({
        count: 1,
        delay: (error: unknown) => {
          const seconds = retryAfterSeconds(error);
          if (seconds === null || seconds > MAX_WAIT_SECONDS) {
            return throwError(() => error);
          }
          // the random part spreads requests that were rejected together
          return timer((seconds + Math.random()) * 1000); // NOSONAR - not used for security
        },
      }),
    );
  }
}
