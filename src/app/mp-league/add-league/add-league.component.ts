import { AuthenticationService } from '@/_services/authentication.service';
import { Component, OnInit, WritableSignal, signal, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { LeagueHttpService } from '../_services/leagueHttp.service';
import { AlertService } from '@/_services/alert.service';
import { Router, RouterLink } from '@angular/router';
import { League, LeagueStatus } from '../_models/league';
import { tap } from 'rxjs/operators';
import { NgClass } from '@angular/common';
import { LoadingDirective } from '@/_helpers/directives/LoadingDirective';

@Component({
    selector: 'app-add-league',
    templateUrl: './add-league.component.html',
    providers: [LeagueHttpService],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [ReactiveFormsModule, NgClass, RouterLink, LoadingDirective]
})
export class AddLeagueComponent implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  authenticationService = inject(AuthenticationService);
  private readonly leagueHttpService = inject(LeagueHttpService);
  private readonly alertService = inject(AlertService);
  private readonly router = inject(Router);


  addLeagueForm: FormGroup;
  private submitted: WritableSignal<boolean>;
  private loading: WritableSignal<boolean>;
  private display: WritableSignal<boolean>;

  ngOnInit(): void {

    this.display = signal(false);

    if (this.authenticationService.currentPlayerValue === null) {
      this.authenticationService.logout();
      this.router.navigate(['/login']).catch(error => console.log(error));
    } else {

      this.addLeagueForm = this.formBuilder.group({
        name: ['', [Validators.required, Validators.minLength(3)]],
      });

      this.submitted = signal(false);
      this.loading = signal(false);
      this.display.set(true);
    }
  }

  // convenience getter for easy access to form fields
  get f() { return this.addLeagueForm.controls; }

  onSubmit() {
    this.submitted.set(true);

    // stop here if form is invalid
    if (this.addLeagueForm.invalid) {
      return;
    }

    this.loading.set(true);

    const league: League = {
      player: {id: this.authenticationService.currentPlayerValue.id,
               nick: this.authenticationService.currentPlayerValue.nick,
               whs: this.authenticationService.currentPlayerValue.whs},
      name: this.f.name.value,
      status: LeagueStatus.STATUS_OPEN
    };

    this.leagueHttpService.addLeague(league).pipe(tap(
      () => {
        this.alertService.success($localize`:@@addLeague-leagueAddedMsg:League successfully created`, true);
        this.loading.set(false);
        this.router.navigate(['/mpLeagues']).catch(error => console.log(error));
      })
    ).subscribe({ error: () => this.loading.set(false) });
  }

  isLoading() {
    return this.loading();
  }

  isSubmitted() {
    return this.submitted();
  }

  isDisplay() {
    return this.display();
  }
}
