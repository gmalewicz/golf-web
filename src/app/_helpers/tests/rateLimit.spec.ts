import { AlertService } from '@/_services/alert.service';
import { AuthenticationService } from '@/_services/authentication.service';
import { HTTP_INTERCEPTORS, HttpClient, HttpErrorResponse, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ErrorInterceptor } from '../error.interceptor';
import { formatWaitingTime } from '../rate-limit';
import { RateLimitRetryInterceptor } from '../rateLimitRetry.interceptor';
import { SessionRecoveryInterceptor } from '../session.interceptor';

// uses the interceptors in the same order as main.ts
describe('rate limit handling', () => {

  let httpClient: HttpClient;
  let httpMock: HttpTestingController;
  let alertService: jasmine.SpyObj<AlertService>;
  let router: jasmine.SpyObj<Router>;
  let authenticationService: { currentPlayerValue: { id: number }; logout: jasmine.Spy };

  beforeEach(() => {
    alertService = jasmine.createSpyObj<AlertService>('AlertService', ['error']);
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    router.navigate.and.resolveTo(true);
    authenticationService = { currentPlayerValue: { id: 1 }, logout: jasmine.createSpy('logout') };

    TestBed.configureTestingModule({
      providers: [
        { provide: AlertService, useValue: alertService },
        { provide: Router, useValue: router },
        { provide: AuthenticationService, useValue: authenticationService },
        { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true },
        { provide: HTTP_INTERCEPTORS, useClass: SessionRecoveryInterceptor, multi: true },
        { provide: HTTP_INTERCEPTORS, useClass: RateLimitRetryInterceptor, multi: true },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    });
    httpClient = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function reject(url: string, retryAfter: string): void {
    httpMock.expectOne(url).flush({ error: '37', message: 'limit' },
      { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': retryAfter } });
  }

  it('should repeat a GET once after a short wait', fakeAsync(() => {
    let result: unknown;
    httpClient.get('rest/Cycle').subscribe((response) => (result = response));

    reject('rest/Cycle', '2');
    tick(1999);
    httpMock.expectNone('rest/Cycle');
    tick(1001);
    httpMock.expectOne('rest/Cycle').flush('ok');

    expect(result).toBe('ok');
    expect(alertService.error).not.toHaveBeenCalled();
  }));

  it('should stay on the page and show the waiting time after the second rejection', fakeAsync(() => {
    let error: unknown;
    httpClient.get('rest/Cycle').subscribe({ error: (err) => (error = err) });

    reject('rest/Cycle', '1');
    tick(2000);
    reject('rest/Cycle', '42');

    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect(alertService.error).toHaveBeenCalledOnceWith(jasmine.stringContaining('42 s'), false);
    expect(router.navigate).not.toHaveBeenCalled();
  }));

  it('should not repeat a GET when the wait is long or unknown', () => {
    httpClient.get('rest/Cycle').subscribe({ error: () => undefined });
    reject('rest/Cycle', '6');

    httpClient.get('rest/Cycle').subscribe({ error: () => undefined });
    httpMock.expectOne('rest/Cycle').flush(null, { status: 429, statusText: 'Too Many Requests' });

    expect(alertService.error).toHaveBeenCalledTimes(2);
  });

  it('should never repeat a POST', fakeAsync(() => {
    httpClient.post('rest/Authenticate', {}).subscribe({ error: () => undefined });
    reject('rest/Authenticate', '1');
    tick(5000);

    expect(alertService.error).toHaveBeenCalledTimes(1);
  }));

  it('should keep the session when the token refresh is rate limited', () => {
    let error: unknown;
    httpClient.get('rest/Cycle').subscribe({ error: (err) => (error = err) });
    httpMock.expectOne('rest/Cycle').flush(null, {
      status: 401, statusText: 'Unauthorized', headers: { 'WWW-Authenticate': 'Bearer error="token_expired"' },
    });
    reject('rest/Refresh/1', '30');

    expect((error as HttpErrorResponse).status).toBe(429);
    expect(authenticationService.logout).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(alertService.error).toHaveBeenCalledWith(jasmine.stringContaining('30 s'), false);
  });

  it('should round the waiting time up to minutes and hours', () => {
    expect(formatWaitingTime(59)).toBe('59 s');
    expect(formatWaitingTime(61)).toBe('2 min');
    expect(formatWaitingTime(3601)).toBe('2 h');
  });
});
