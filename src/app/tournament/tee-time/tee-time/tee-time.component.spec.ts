import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';

import { TeeTimeComponent } from './tee-time.component';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { MatTabsModule } from '@angular/material/tabs';
import { ParametersComponent } from '../parameters/parameters.component';
import { PreviewComponent } from '../preview/preview.component';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { AuthenticationService } from '@/_services/authentication.service';
import { MatDialogMock, authenticationServiceStub, rateLimited } from '@/_helpers/test.helper';
import { TournamentNavigationService } from '@/tournament/_services/tournamentNavigation.service';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { MimicBackendTournamentInterceptor } from '@/tournament/_helpers/MimicBackendTournamentInterceptor';
import { MatDialog } from '@angular/material/dialog';
import { TournamentHttpService } from '@/tournament/_services/tournamentHttp.service';
import { of } from 'rxjs';

describe('TeeTimeComponent', () => {
  let component: TeeTimeComponent;
  let fixture: ComponentFixture<TeeTimeComponent>;
  const tournamentNavigationService: TournamentNavigationService = new TournamentNavigationService();
  const dialog = new MatDialogMock();

  const standardSetup = () => {
    tournamentNavigationService.teeTimesChecked.set(true);
    tournamentNavigationService.tournament.set({id: 1, name: 'test', startDate: '10/10/2020', endDate: '10/10/2020', bestRounds: 0, player: {id: 1}});
    fixture = TestBed.createComponent(TeeTimeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [TeeTimeComponent,
        CommonModule,
        ReactiveFormsModule,
        MatTabsModule,
        ParametersComponent,
        PreviewComponent,
        BrowserAnimationsModule],
    providers: [
        { provide: TournamentNavigationService, useValue: tournamentNavigationService },
        { provide: AuthenticationService, useValue: authenticationServiceStub },
        { provide: HTTP_INTERCEPTORS, useClass: MimicBackendTournamentInterceptor, multi: true },
        { provide: MatDialog, useValue: dialog },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
    ]
})
    .compileComponents();
  });

  it('should create', () => {
    standardSetup();
    expect(component).toBeTruthy();
  });

  it('should create but tee times not checked', () => {
    tournamentNavigationService.teeTimesChecked.set(false);
    tournamentNavigationService.tournament.set({id: 1, name: 'test', startDate: '10/10/2020', endDate: '10/10/2020', bestRounds: 0, player: {id: 1}});
    fixture = TestBed.createComponent(TeeTimeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should get players', () => {
    standardSetup();
    tournamentNavigationService.tournamentPlayers.set(undefined);
    component.getPlayers();
    expect(component).toBeTruthy();
  });

  it('should save tee times once after the confirmation', () => {
    standardSetup();
    dialog.setRetVal(true);
    const saveTeeTimes = spyOn(TestBed.inject(TournamentHttpService), 'saveTeeTimes').and.returnValue(of(undefined));
    component.saveTeeTimes();
    expect(saveTeeTimes).toHaveBeenCalledOnceWith(1, jasmine.objectContaining({ teeTimes: tournamentNavigationService.teeTimes() }));
  });

  it('should not save tee times when the user cancels it', () => {
    standardSetup();
    dialog.setRetVal(false);
    const saveTeeTimes = spyOn(TestBed.inject(TournamentHttpService), 'saveTeeTimes').and.returnValue(of(undefined));
    component.saveTeeTimes();
    expect(saveTeeTimes).not.toHaveBeenCalled();
  });

  it('should publish tee times', () => {
    standardSetup();
    dialog.setRetVal(true);
    fixture.detectChanges();
    component.publishTeeTimes();
    expect(component).toBeTruthy();
  });

  it('should publish tee times but user cancels it', () => {
    standardSetup();
    dialog.setRetVal(false);
    fixture.detectChanges();
    component.publishTeeTimes();
    expect(component).toBeTruthy();
  });

  it('should clear the progress when saving, publishing or deleting fails', fakeAsync(() => {
    standardSetup();
    dialog.setRetVal(true);
    const tournamentHttpService = TestBed.inject(TournamentHttpService);
    const saveTeeTimes = spyOn(tournamentHttpService, 'saveTeeTimes').and.returnValue(rateLimited());
    const deleteTeeTimes = spyOn(tournamentHttpService, 'deleteTeeTimes').and.returnValue(rateLimited());

    component.saveTeeTimes();
    component.publishTeeTimes();
    component.deleteTeeTimes();
    expect([component.saveInProgress(), component.publishInProgress(), component.deleteInProgress()]).toEqual([true, true, true]);
    tick();

    expect(saveTeeTimes).toHaveBeenCalledTimes(2);
    expect(deleteTeeTimes).toHaveBeenCalled();
    expect([component.saveInProgress(), component.publishInProgress(), component.deleteInProgress()]).toEqual([false, false, false]);
  }));

  it('should delete tee times', () => {
    standardSetup();
    dialog.setRetVal(true);
    fixture.detectChanges();
    component.deleteTeeTimes();
    expect(component).toBeTruthy();
  });

  it('should delete tee times but user cancels it', () => {
    standardSetup();
    dialog.setRetVal(false);
    fixture.detectChanges();
    component.deleteTeeTimes();
    expect(component).toBeTruthy();
  });
});
