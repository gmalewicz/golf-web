import { Course, Format } from '@/_models';
import { AlertService, AuthenticationService, HttpService } from '@/_services';
import { Component, OnInit, signal, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router  } from '@angular/router';
import { finalize } from 'rxjs';
import { PlayerSelectorComponent } from "./player-selector/player-selector.component";
import { LoadingDirective } from '@/_helpers/directives/LoadingDirective';


@Component({
    selector: 'app-online-round-def',
    templateUrl: './online-round-def.component.html',
    imports: [
      PlayerSelectorComponent,
      LoadingDirective
    ],
    changeDetection: ChangeDetectionStrategy.Eager,
    providers: []
})
export class OnlineRoundDefComponent implements OnInit {
  protected alertService = inject(AlertService);
  private readonly authenticationService = inject(AuthenticationService);
  private readonly httpService = inject(HttpService);
  private readonly router = inject(Router);


  Format = Format;

  courseSgn = signal<Course>(undefined);
  displaySgn = signal(false);
  formatSgn = signal<Format>(undefined);

  ngOnInit(): void {
    if (
      history.state.data === undefined ||
      this.authenticationService.currentPlayerValue === null
    ) {
      this.authenticationService.logout();
      this.router.navigate(['/login']).catch(error => console.log(error));
    } else {
      // initialization
      this.displaySgn.set(false);
      this.getCourseData();
      this.formatSgn.set(Format.STROKE_PLAY);
    }
  }

  private getCourseData() {
    // grab course from the history
    this.courseSgn.set(history.state.data.course);
    this.refreshPlayerHcp();
  }

  // the handicap stored in the browser may be outdated, e.g. after the update from WHS
  private refreshPlayerHcp() {
    const currentPlayer = this.authenticationService.currentPlayerValue;

    this.httpService.getPlayerForNick(encodeURIComponent(currentPlayer.nick)).pipe(
      finalize(() => this.displaySgn.set(true))
    ).subscribe({
      next: player => {
        if (player?.whs !== undefined && player.whs !== null) {
          currentPlayer.whs = player.whs;
          this.authenticationService.updateStorage();
        }
      },
      // the stored handicap is used when the current one cannot be retrieved
      error: () => undefined
    });
  }

  changeFormat(format: Format) {
    this.formatSgn.set(format);
  }
}

