import { Component, DestroyRef, OnInit, inject, ChangeDetectionStrategy } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  FormGroup,
  FormBuilder,
  Validators,
  ReactiveFormsModule,
} from "@angular/forms";
import { AuthenticationService, AlertService } from "@/_services";
import { Router, RouterModule } from "@angular/router";
import { TournamentHttpService } from "../_services";
import { Tournament } from "../_models/tournament";
import { TeamSizeMode, TournamentType } from "../_models/tournamentType";
import { tap } from "rxjs/operators";

import { MatError, MatFormField, MatLabel } from "@angular/material/form-field";
import { MatInput } from "@angular/material/input";
import { MatOption, MatSelect } from "@angular/material/select";
import { LoadingDirective } from "@/_helpers/directives/LoadingDirective";

@Component({
  selector: "app-add-tournament",
  imports: [
    RouterModule,
    ReactiveFormsModule,
    MatFormField,
    MatLabel,
    MatError,
    MatInput,
    MatSelect,
    MatOption,
    LoadingDirective
  ],
  providers: [TournamentHttpService],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: "./add-tournament.component.html",
})
export class AddTournamentComponent implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authenticationService = inject(AuthenticationService);
  private readonly tournamentHttpService = inject(TournamentHttpService);
  private readonly alertService = inject(AlertService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly TournamentType = TournamentType;
  readonly TeamSizeMode = TeamSizeMode;

  addTournamentForm: FormGroup;
  submitted: boolean;
  loading: boolean;

  ngOnInit(): void {
    this.addTournamentForm = this.formBuilder.group({
      name: ["", [Validators.required, Validators.minLength(3)]],
      startDate: [
        "",
        [
          Validators.required,
          Validators.pattern("([0-9]{4})/([0-9]{1,2})/([0-9]{1,2})"),
        ],
      ],
      endDate: [
        "",
        [
          Validators.required,
          Validators.pattern("([0-9]{4})/([0-9]{1,2})/([0-9]{1,2})"),
        ],
      ],
      bestRounds: [
        "0",
        [Validators.required, Validators.min(0), Validators.max(10)],
      ],
      playHcpMultiplayer: ["1", Validators.required],
      maxPlayHcp: [
        "54",
        [
          Validators.required,
          Validators.min(0),
          Validators.max(54),
          Validators.pattern(String.raw`^[0-9]$|^[1-4]\d$|^5[0-4]$`),
        ],
      ],
      canUpdateHcp: [false],
      type: [String(TournamentType.STROKE_PLAY), Validators.required],
      teamSizeMode: [String(TeamSizeMode.TWO)],
    });

    // the playing handicap parameters do not apply to Texas Scramble, so they are not validated
    this.f.type.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.isTexasScramble()) {
        this.f.playHcpMultiplayer.disable();
        this.f.maxPlayHcp.disable();
      } else {
        this.f.playHcpMultiplayer.enable();
        this.f.maxPlayHcp.enable();
      }
    });

    if (this.authenticationService.currentPlayerValue === null) {
      this.authenticationService.logout();
      this.router.navigate(["/login"]).catch((error) => console.log(error));
    } else {
      this.submitted = false;
      this.loading = false;
    }
  }

  // convenience getter for easy access to form fields
  get f() {
    return this.addTournamentForm.controls;
  }

  isTexasScramble(): boolean {
    return +this.f.type.value === TournamentType.TEXAS_SCRAMBLE;
  }

  onSubmit() {
    this.submitted = true;

    // stop here if form is invalid
    if (this.addTournamentForm.invalid) {
      return;
    }

    const texasScramble = this.isTexasScramble();

    const tournament: Tournament = {
      player: {
        id: this.authenticationService.currentPlayerValue.id,
        nick: this.authenticationService.currentPlayerValue.nick,
        whs: this.authenticationService.currentPlayerValue.whs,
      },
      name: this.f.name.value,
      startDate: this.f.startDate.value,
      endDate: this.f.endDate.value,
      bestRounds: this.f.bestRounds.value,
      // the team handicap allowances are fixed by the Texas Scramble format
      playHcpMultiplayer: texasScramble ? 1 : this.f.playHcpMultiplayer.value,
      maxPlayHcp: texasScramble ? 54 : this.f.maxPlayHcp.value,
      canUpdateHcp: this.f.canUpdateHcp.value,
      type: +this.f.type.value,
      teamSizeMode: texasScramble ? +this.f.teamSizeMode.value : undefined,
    };

    if (tournament.startDate > tournament.endDate) {
      this.alertService.error(
        $localize`:@@addTour-strtDat:Start date cannot be later than end date`,
        false,
      );
      return;
    }

    this.loading = true;

    this.tournamentHttpService
      .addTournament(tournament)
      .pipe(
        tap(() => {
          this.alertService.success(
            $localize`:@@addTour-tourSucc:Tournament successfully created`,
            true,
          );
          this.loading = false;
          this.router
            .navigate(["/tournaments"])
            .catch((error) => console.log(error));
        }),
      )
      .subscribe();
  }
}
