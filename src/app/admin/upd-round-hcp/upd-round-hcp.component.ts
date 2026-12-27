import { AlertService } from '@/_services/alert.service';
import { HttpService } from '@/_services/http.service';
import { NgClass } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { tap } from 'rxjs/operators';

@Component({
    selector: 'app-upd-round-hcp',
    templateUrl: './upd-round-hcp.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [ReactiveFormsModule, NgClass, RouterLink]
})
export class UpdRoundHcpComponent implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly alertService = inject(AlertService);
  private readonly httpService = inject(HttpService);
  private readonly router = inject(Router);


  updRoundHcpForm: FormGroup;
  submittedUpdRoundHcp: boolean;
  updRoundHcpLoading: boolean;

  ngOnInit(): void {
    this.updRoundHcpForm = this.formBuilder.group({
      playerId: ['', [Validators.required, Validators.pattern('[1-9][0-9]{0,5}?')]],
      roundId: ['', [Validators.required, Validators.pattern('[1-9][0-9]{0,5}?')]],
      // tslint:disable-next-line: max-line-length
      whs: ['', [Validators.required,  Validators.pattern(String.raw`(-5(\.|,)0|-[0-4](,|\.)\d|\d(\.|,)\d|[1-4]\d(\.|,)\d|5[0-4](\.|,)\d)|\d\d|\d`), Validators.min(-5), Validators.max(54)]]
    });
  }

  // convenience getter for easy access to form fields
  get fupdRoundHcp() { return this.updRoundHcpForm.controls; }

  onSubmitUpdRoundHcp() {

    this.submittedUpdRoundHcp = true;

    // stop here if form is invalid
    if (this.updRoundHcpForm.invalid) {
      return;
    }

    this.updRoundHcpLoading = true;

    let whs = this.fupdRoundHcp.whs.value;

    if (whs !== '') {
      whs = whs.replaceAll(',', '.');
    }

    this.httpService
        .updatePlayerRoundWHS(this.fupdRoundHcp.playerId.value, this.fupdRoundHcp.roundId.value, whs).pipe(
      tap(
        () => {
          this.alertService.success('WHS for round successfully updated', true);
          this.updRoundHcpLoading = false;
          this.router.navigate(['/home']).catch(error => console.log(error));
        })
    ).subscribe({ error: () => (this.updRoundHcpLoading = false) });

  }
}


