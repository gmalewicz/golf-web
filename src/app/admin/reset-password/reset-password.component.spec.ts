import { routing } from '@/app.routing';
import { MimicBackendAppInterceptor } from '@/_helpers/MimicBackendAppInterceptor';
import { authenticationServiceStub, rateLimited } from '@/_helpers/test.helper';
import { AuthenticationService } from '@/_services';
import { HttpService } from '@/_services/http.service';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';

import { ResetPasswordComponent } from './reset-password.component';
import { provideRouter, withPreloading, PreloadAllModules } from '@angular/router';

describe('ResetPasswordComponent', () => {
  let component: ResetPasswordComponent;
  let fixture: ComponentFixture<ResetPasswordComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [
        ReactiveFormsModule,
        ResetPasswordComponent
    ],
    providers: [HttpService,
        { provide: HTTP_INTERCEPTORS, useClass: MimicBackendAppInterceptor, multi: true },
        { provide: AuthenticationService, useValue: authenticationServiceStub },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideRouter(routing, withPreloading(PreloadAllModules))]
})
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(ResetPasswordComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should try to reset password with incorrect data and failed', fakeAsync(() => {

    component.fReset.nick.setValue('test');
    component.fReset.password.setValue('test');
    const btnElement = fixture.debugElement.query(By.css('.btn-success'));
    btnElement.nativeElement.click();
    tick();
    expect(component.fReset.password.hasError).toBeTruthy();
  }));

  it('should clear loading when the reset fails', () => {
    const resetPassword = spyOn(TestBed.inject(HttpService), 'resetPassword').and.returnValue(rateLimited());
    component.fReset.nick.setValue('test');
    component.fReset.password.setValue('test12');
    component.onSubmitResetPassword();
    expect(resetPassword).toHaveBeenCalled();
    expect(component.resetLoading).toBeFalse();
  });

  it('should try to reset password', fakeAsync(() => {

    component.fReset.nick.setValue('test');
    component.fReset.password.setValue('test12');
    const btnElement = fixture.debugElement.query(By.css('.btn-success'));
    btnElement.nativeElement.click();
    tick();
    expect(component.fReset.nick.value).toMatch('test');
  }));
});
