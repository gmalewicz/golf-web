import { AlertService, AuthenticationService, HttpService } from '@/_services';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { AddTournamentComponent } from './add-tournament.component';
import { MimicBackendTournamentInterceptor } from '../_helpers/MimicBackendTournamentInterceptor';
import { alertServiceStub, authenticationServiceStub } from '@/_helpers/test.helper';
import { routing } from '@/app.routing';
import { PreloadAllModules, provideRouter, withPreloading } from '@angular/router';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { NgModule } from '@angular/core';
import { TournamentHttpService } from '../_services';
import { TeamSizeMode, TournamentType } from '../_models/tournamentType';

@NgModule()
export class FixNavigationTriggeredOutsideAngularZoneNgModule {
}

describe('AddTournamentComponent', () => {
  let component: AddTournamentComponent;
  let fixture: ComponentFixture<AddTournamentComponent>;

  const standardSetup = () => {
    fixture = TestBed.createComponent(AddTournamentComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
    imports: [AddTournamentComponent,
        BrowserAnimationsModule,
        FixNavigationTriggeredOutsideAngularZoneNgModule],
    providers: [HttpService,
        { provide: AuthenticationService, useValue: authenticationServiceStub },
        { provide: HTTP_INTERCEPTORS, useClass: MimicBackendTournamentInterceptor, multi: true },
        { provide: AuthenticationService, useValue: authenticationServiceStub },
        { provide: AlertService, useValue: alertServiceStub },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideRouter(routing, withPreloading(PreloadAllModules)), provideHttpClient(withXhr(), withInterceptorsFromDi()),]
})
    .compileComponents();
  }));

  it('should create', () => {
    standardSetup();
    expect(component).toBeTruthy();
  });

  it('should create but player not signed on', () => {
    spyOnProperty(authenticationServiceStub , 'currentPlayerValue', 'get').and.returnValue(null);
    standardSetup();
    expect(component).toBeTruthy();
  });

  it('should add tournament with valid data', () => {
    standardSetup();
    component.f.name.setValue('Test');
    component.f.startDate.setValue('2023/10/10');
    component.f.endDate.setValue('2023/10/10');
    component.f.bestRounds.setValue('0');
    component.onSubmit();
    expect(component.loading).toBeFalsy();
  });

  it('should add tournament with invalid form', () => {
    standardSetup();
    component.onSubmit();
    expect(component.submitted).toBeTruthy();
  });

  it('should add tournament with end date lower than start date', () => {
    standardSetup();
    component.f.name.setValue('Test');
    component.f.startDate.setValue('2023/10/10');
    component.f.endDate.setValue('2023/10/09');
    component.f.bestRounds.setValue('0');
    component.onSubmit();
    expect(component.submitted).toBeTruthy();
    expect(component.loading).toBeFalsy();
  });

  it('should send stroke play as the default tournament type', () => {
    standardSetup();
    const add = spyOn(fixture.debugElement.injector.get(TournamentHttpService), 'addTournament').and.callThrough();
    component.f.name.setValue('Test');
    component.f.startDate.setValue('2023/10/10');
    component.f.endDate.setValue('2023/10/10');
    component.onSubmit();
    expect(add).toHaveBeenCalledWith(jasmine.objectContaining({ type: TournamentType.STROKE_PLAY, teamSizeMode: undefined }));
  });

  it('should send the team size and fixed handicap parameters for a Texas Scramble tournament', () => {
    standardSetup();
    const add = spyOn(fixture.debugElement.injector.get(TournamentHttpService), 'addTournament').and.callThrough();
    component.f.name.setValue('Texas Cup');
    component.f.startDate.setValue('2023/10/10');
    component.f.endDate.setValue('2023/10/10');
    component.f.type.setValue(String(TournamentType.TEXAS_SCRAMBLE));
    component.f.teamSizeMode.setValue(String(TeamSizeMode.MIXED));
    // the hidden playing handicap parameters are not validated
    component.f.maxPlayHcp.setValue('abc');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#maxPlayHcp')).toBeNull();
    expect(fixture.nativeElement.querySelector('#teamSizeMode')).toBeTruthy();

    component.onSubmit();
    expect(add).toHaveBeenCalledWith(jasmine.objectContaining({
      type: TournamentType.TEXAS_SCRAMBLE, teamSizeMode: TeamSizeMode.MIXED, playHcpMultiplayer: 1, maxPlayHcp: 54 }));
  });

  afterEach(() => {
    localStorage.removeItem('currentPlayer');
  });

  afterAll(() => {
    TestBed.resetTestingModule();
  });
});
