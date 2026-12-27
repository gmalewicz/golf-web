import { routing } from '@/app.routing';
import { MimicBackendAppInterceptor } from '@/_helpers/MimicBackendAppInterceptor';
import { authenticationServiceStub, rateLimited } from '@/_helpers/test.helper';
import { AuthenticationService } from '@/_services/authentication.service';
import { HttpService } from '@/_services/http.service';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { UpdPlayerRndComponent } from './upd-player-rnd.component';
import { provideRouter, withPreloading, PreloadAllModules } from '@angular/router';

describe('UpdPlayerRndComponent', () => {
  let component: UpdPlayerRndComponent;
  let fixture: ComponentFixture<UpdPlayerRndComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [
        ReactiveFormsModule,
        UpdPlayerRndComponent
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
    fixture = TestBed.createComponent(UpdPlayerRndComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should try to swap player round whs with incorrect data and failed', fakeAsync(() => {

    component.fupdPlrRnd.oldPlrId.setValue('0');
    component.fupdPlrRnd.newPlrId.setValue('1');
    component.fupdPlrRnd.roundId.setValue('1');
    const btnElement = fixture.debugElement.query(By.css('.btn-success'));
    btnElement.nativeElement.click();
    tick();
    expect(component.fupdPlrRnd.oldPlrId.hasError('pattern')).toBeTrue();
  }));

  it('should clear loading when the swap fails', () => {
    const updatePlayerRnd = spyOn(TestBed.inject(HttpService), 'updatePlayerRnd').and.returnValue(rateLimited());
    component.fupdPlrRnd.oldPlrId.setValue('1');
    component.fupdPlrRnd.newPlrId.setValue('1');
    component.fupdPlrRnd.roundId.setValue('1');
    component.onSubmitUpdPlrRnd();
    expect(updatePlayerRnd).toHaveBeenCalled();
    expect(component.updPlrRndLoading).toBeFalse();
  });

  it('should try to swap player round', fakeAsync(() => {

    component.fupdPlrRnd.oldPlrId.setValue('1');
    component.fupdPlrRnd.newPlrId.setValue('1');
    component.fupdPlrRnd.roundId.setValue('1');
    const btnElement = fixture.debugElement.query(By.css('.btn-success'));
    btnElement.nativeElement.click();
    tick();
    expect(component.fupdPlrRnd.oldPlrId.value).toMatch('1');
  }));
});
