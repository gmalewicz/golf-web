import { routing } from '@/app.routing';
import { MimicBackendAppInterceptor } from '@/_helpers/MimicBackendAppInterceptor';
import { authenticationServiceStub, rateLimited } from '@/_helpers/test.helper';
import { AuthenticationService } from '@/_services/authentication.service';
import { HttpService } from '@/_services/http.service';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';

import { UpdRoundHcpComponent } from './upd-round-hcp.component';
import { provideRouter, withPreloading, PreloadAllModules } from '@angular/router';

describe('UpdRoundHcpComponent', () => {
  let component: UpdRoundHcpComponent;
  let fixture: ComponentFixture<UpdRoundHcpComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [
        ReactiveFormsModule,
        UpdRoundHcpComponent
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
    fixture = TestBed.createComponent(UpdRoundHcpComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should try to update player round whs with incorrect data and failed', fakeAsync(() => {

    component.fupdRoundHcp.playerId.setValue('0');
    component.fupdRoundHcp.roundId.setValue('1');
    component.fupdRoundHcp.whs.setValue('11.1');
    const btnElement = fixture.debugElement.query(By.css('.btn-success'));
    btnElement.nativeElement.click();
    tick();
    expect(component.fupdRoundHcp.playerId.hasError).toBeTruthy();
  }));

  it('should clear loading when the update fails', () => {
    const updatePlayerRoundWHS = spyOn(TestBed.inject(HttpService), 'updatePlayerRoundWHS').and.returnValue(rateLimited());
    component.fupdRoundHcp.playerId.setValue('111');
    component.fupdRoundHcp.roundId.setValue('1');
    component.fupdRoundHcp.whs.setValue('11.1');
    component.onSubmitUpdRoundHcp();
    expect(updatePlayerRoundWHS).toHaveBeenCalled();
    expect(component.updRoundHcpLoading).toBeFalse();
  });

  it('should try to update player round whs', fakeAsync(() => {

    component.fupdRoundHcp.playerId.setValue('111');
    component.fupdRoundHcp.roundId.setValue('1');
    component.fupdRoundHcp.whs.setValue('11.1');
    const btnElement = fixture.debugElement.query(By.css('.btn-success'));
    btnElement.nativeElement.click();
    tick();
    expect(component.fupdRoundHcp.playerId.value).toMatch('111');
  }));
});
