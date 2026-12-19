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
import { TOURNAMENT_TYPES, TournamentTypeConfig } from "../_helpers/tournament-type.registry";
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
  readonly tournamentTypes = Object.values(TOURNAMENT_TYPES);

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

    // the playing handicap parameters do not apply to the team formats, so they are not validated; the allowance
    // is selected only by the types that define allowances; the allowance entered for a type is kept while another
    // type is selected
    let previousType = +this.f.type.value;
    const allowanceDrafts = new Map<number, string>();
    this.f.type.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      allowanceDrafts.set(previousType, this.f.playHcpMultiplayer.value);
      previousType = +this.f.type.value;
      const config = this.typeConfig();
      this.f.playHcpMultiplayer.setValue(allowanceDrafts.get(previousType) ?? String(config.defaultAllowance ?? 1));
      if (config.playingHcpFields || config.allowances) {
        this.f.playHcpMultiplayer.enable();
      } else {
        this.f.playHcpMultiplayer.disable();
      }
      if (config.playingHcpFields) {
        this.f.maxPlayHcp.enable();
      } else {
        this.f.maxPlayHcp.disable();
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

  typeConfig(): TournamentTypeConfig {
    return TOURNAMENT_TYPES[+this.f.type.value] ?? TOURNAMENT_TYPES[TournamentType.STROKE_PLAY];
  }

  // handicap allowance label e.g. 85%
  allowanceLabel(allowance: number): string {
    return Math.round(allowance * 100) + "%";
  }

  onSubmit() {
    this.submitted = true;

    // stop here if form is invalid
    if (this.addTournamentForm.invalid) {
      return;
    }

    const config = this.typeConfig();
    let playHcpMultiplayer: number = 1;
    if (config.playingHcpFields) {
      playHcpMultiplayer = this.f.playHcpMultiplayer.value;
    } else if (config.allowances) {
      playHcpMultiplayer = +this.f.playHcpMultiplayer.value;
    }
    let teamSizeMode: number | undefined = config.fixedTeamSizeMode;
    if (config.teamSizeSelectable) {
      teamSizeMode = +this.f.teamSizeMode.value;
    }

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
      // the team formats do not use the max. playing HCP and the team handicap allowances are fixed by the format
      playHcpMultiplayer,
      maxPlayHcp: config.playingHcpFields ? this.f.maxPlayHcp.value : 54,
      canUpdateHcp: this.f.canUpdateHcp.value,
      type: +this.f.type.value,
      teamSizeMode,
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
