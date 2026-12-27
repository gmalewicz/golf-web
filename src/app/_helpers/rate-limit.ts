import { HttpErrorResponse } from '@angular/common/http';

export function isRateLimited(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 429;
}

// seconds from the Retry-After header, null when the error is not a 429 or the header is missing
export function retryAfterSeconds(error: unknown): number | null {
  if (!(error instanceof HttpErrorResponse) || !isRateLimited(error)) {
    return null;
  }
  const header = error.headers.get('Retry-After');
  return header !== null && /^\d+$/.test(header) ? +header : null;
}

export function formatWaitingTime(seconds: number): string {
  if (seconds < 60) {
    return seconds + ' s';
  }
  return seconds < 3600 ? Math.ceil(seconds / 60) + ' min' : Math.ceil(seconds / 3600) + ' h';
}
