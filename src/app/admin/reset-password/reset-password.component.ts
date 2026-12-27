import { Player } from '@/_models/player';
import { AlertService } from '@/_services/alert.service';
import { HttpService } from '@/_services/http.service';
import { NgClass } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { tap } from 'rxjs/operators';

@Component({
    templateUrl: './reset-password.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [
        ReactiveFormsModule,
        NgClass,
        RouterLink
    ]
})
export class ResetPasswordComponent implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly alertService = inject(AlertService);
  private readonly httpService = inject(HttpService);
  private readonly router = inject(Router);


  resetPasswordForm: FormGroup;
  submittedReset: boolean;
  resetLoading: boolean;

  ngOnInit(): void {

    this.resetPasswordForm = this.formBuilder.group({
      nick: ['', [Validators.required, Validators.maxLength(10)]],
      password: ['', Validators.minLength(6)]
    });
  }

  // convenience getter for easy access to form fields
  get fReset() { return this.resetPasswordForm.controls; }

  onSubmitResetPassword() {

    this.submittedReset = true;

    // stop here if form is invalid
    if (this.resetPasswordForm.invalid) {
      return;
    }

    this.resetLoading = true;

    const player: Player = {
      nick: this.fReset.nick.value,
      password: this.fReset.password.value,
      whs: 0
    };

    this.httpService.resetPassword(player).pipe(
      tap(
        () => {
          this.alertService.success('Password successfully reset', true);
          this.resetLoading = false;
          this.router.navigate(['/home']).catch(error => console.log(error));
        })
    ).subscribe({ error: () => (this.resetLoading = false) });
  }
}


