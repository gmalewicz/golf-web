import { AlertService, AuthenticationService } from '@/_services';
import { ConfirmationDialogComponent } from '@/confirmation-dialog/confirmation-dialog.component';
import { Component, OnInit, WritableSignal, signal, inject, ChangeDetectionStrategy } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { firstValueFrom, map, mergeMap } from 'rxjs';
import { TournamentHttpService, TournamentNavigationService } from '../_services';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { LoadingDirective } from '@/_helpers/directives/LoadingDirective';

@Component({
    selector: 'app-notification',
    imports: [ReactiveFormsModule,
    LoadingDirective],
    changeDetection: ChangeDetectionStrategy.Eager,
    templateUrl: './notification.component.html'
})
export class NotificationComponent implements OnInit {
  private readonly tournamentHttpService = inject(TournamentHttpService);
  private readonly router = inject(Router);
  private readonly alertService = inject(AlertService);
  private readonly dialog = inject(MatDialog);
  navigationService = inject(TournamentNavigationService);
  private readonly authenticationService = inject(AuthenticationService);
  private readonly formBuilder = inject(FormBuilder);


  loadingSubscribe: WritableSignal<boolean>;
  loadingUnsubscribe: WritableSignal<boolean>;
  loadingNotify: WritableSignal<boolean>;
  playerId: number;
  notificationForm: FormGroup;

  ngOnInit(): void {
    this.loadingSubscribe = signal(false);
    this.loadingUnsubscribe = signal(false);
    this.loadingNotify = signal(false);
    this.playerId = this.authenticationService.currentPlayerValue.id;

    this.notificationForm = this.formBuilder.group({
      sort: [String(this.navigationService.typeConfig().defaultNotificationSort), Validators.required]
    });
  }

  onSubscribe(): void {

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      disableClose: false
    });
    dialogRef.componentInstance.confirmMessage = $localize`:@@notifications-NotifyConf:Are you sure you want to be notified about tournament changes? Make sure you provided email address in account settings.`;
    dialogRef.afterClosed()
      .pipe(
        mergeMap((result: boolean) => {
          if (result) {
            return firstValueFrom(this.tournamentHttpService.subscribe(this.navigationService.tournament().id).pipe(map(() => true)));
          }
          return Promise.resolve(false);
        })
      ).subscribe((status: boolean) => {
        if (status === true) {
          this.alertService.success($localize`:@@notifications-NotifyMsg:You will be nofified about tournament changes via emails`, true);
          this.router.navigate(['/tournaments']).catch(error => console.log(error));
        }
    });
  }

  onUnsubscribe(): void {

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      disableClose: false
    });
    dialogRef.componentInstance.confirmMessage = $localize`:@@notifications-UnsubscribeConf:Are you sure you want to unsubscribe from notifications?`;
    dialogRef.afterClosed()
      .pipe(
        mergeMap((result: boolean) => {
          if (result) {
            this.loadingUnsubscribe.set(true);
            return firstValueFrom(this.tournamentHttpService.unsubscribe(this.navigationService.tournament().id).pipe(map(() => true)))
              .catch(() => {
                this.loadingUnsubscribe.set(false);
                return false;
              });
          }
          return Promise.resolve(false);
        })
      ).subscribe((status: boolean) => {
        if (status === true) {
          this.alertService.success($localize`:@@notifications-UnsubscribeMsg:You will not be nofified about tournament changes`, true);
          this.router.navigate(['/tournaments']).catch(error => console.log(error));
        }
    });
  }

   // convenience getter for easy access to form fields
  get f() {
    return this.notificationForm.controls;
  }

  sendNotification(): void {

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      disableClose: false
    });
    dialogRef.componentInstance.confirmMessage = $localize`:@@notifications-PublishConf:Are you sure you want to send notifications to subscribers?`;
    dialogRef.afterClosed()
    .pipe(
      mergeMap((result: boolean) => {
        if (result) {
          this.loadingNotify.set(true);
          return firstValueFrom(this.tournamentHttpService.notify(this.navigationService.tournament().id, this.f.sort.value).pipe(map(() => true)));
        }
        return Promise.resolve(false);
      })
    ).subscribe({
      next: (status: boolean) => {
        if (status === true) {
          this.alertService.success($localize`:@@notifications-PublishMsg:Notifications has been sent.`, true);
          this.router.navigate(['/tournaments']).catch(error => console.log(error));
        }
      },
      error: () => this.loadingNotify.set(false)
    });
  }
}
