import { ChangeDetectionStrategy, Component, OnInit, Signal, WritableSignal, computed, effect, input, linkedSignal, signal, inject } from '@angular/core';    
import { MatDialog } from '@angular/material/dialog';  
import { MatOption } from '@angular/material/core';  
import { MatSelect } from '@angular/material/select';  
import { MatFormField, MatLabel, MatError } from '@angular/material/form-field';  
import { FaIconComponent } from '@fortawesome/angular-fontawesome';  
import { faCheckCircle, faSearchPlus, IconDefinition } from '@fortawesome/free-solid-svg-icons';  
import { Course, Format, Player, Tee, TeeOptions } from '@/_models';  
import { AlertService, AuthenticationService, HttpService } from '@/_services';  
import { NavigationService } from '@/scorecard/_services/navigation.service';  
import { UpdateWhsDialogComponent } from '@/scorecard/update-whs-dialog/update-whs-dialog.component';  
import { CreateOrSearchDialogBase } from '@/dialogs/create-or-search-dialog-base';  
import { finalize, forkJoin, from, of, switchMap } from 'rxjs';
import { NgClass } from '@angular/common';
import { OnlineRound } from '@/scorecard/_models/onlineRound';
import { getDateAndTime } from '@/_helpers/common';
import { ScorecardHttpService } from '@/scorecard/_services/scorecardHttp.service';
import { Router, RouterModule } from '@angular/router';
import { form, required, submit, applyEach, FormField } from '@angular/forms/signals';
import { LoadingDirective } from '@/_helpers/directives/LoadingDirective';
import { buildTexasTeams, calculateTexasPlayerHcp } from '@/_helpers/texas-scramble.routines';

interface PlayerData {
      teeDropDowns: {tee: string}[]  
      putts: boolean,
      penalties: boolean,
      mpFormat: string 
}

@Component({  
  selector: 'app-player-selector',  
  templateUrl: './player-selector.component.html',  
  imports: [
    MatFormField,
    MatLabel,
    MatError,
    FaIconComponent,
    MatSelect,
    MatOption,
    NgClass,
    RouterModule,
    FormField,
    LoadingDirective
],  
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [NavigationService, ScorecardHttpService],  
})  
export class PlayerSelectorComponent extends CreateOrSearchDialogBase implements OnInit {
  protected httpService: HttpService;
  protected alertService: AlertService;
  private readonly authenticationService = inject(AuthenticationService);
  protected dialog: MatDialog;
  readonly navigationService = inject(NavigationService);
  private readonly scorecardHttpService = inject(ScorecardHttpService);
  private readonly router = inject(Router);
  
 
  private readonly MAX_PLAYERS = 4;

  courseSgn = input.required<Course>();  
  formatSgn = input.required<Format>(); 

  playerDataModel = signal<PlayerData>({
    teeDropDowns: [{tee: ''}],  
    putts: false,
    penalties: false,
    mpFormat: "0.75"
  })

   playerDataForm = form(this.playerDataModel, schemaPath => {

      applyEach(schemaPath.teeDropDowns, teeDropDown => {
        required(teeDropDown.tee);
      })  
  });  

  Format = Format;

  playerIndices: Signal<number[]>;
  displaySgn = signal(false);  
  loadingSgn = signal(false);  
  noOfPlayersSgn: WritableSignal<number>; 
  playersSgn = signal<Player[]>([]); 

  teamSgn = signal<number[]>([]); 
   
  searchInProgressSgn = signal<boolean[]>(new Array(this.MAX_PLAYERS).fill(false));  
  faSearchPlusSgn = signal<IconDefinition>(faSearchPlus);  
  faCheckCircleSgn = signal<IconDefinition>(faCheckCircle);  

  teeOptions = signal<TeeOptions[][]>(Array.from({ length: this.MAX_PLAYERS }, () => []));  
  teeOptionsMale = signal<TeeOptions[]>([]);  
  teeOptionsFemale = signal<TeeOptions[]>([]);   
  
  tees: Tee[] = [];  

  // handicap allowance (percentage) applied to each player of the Texas Scramble team, known when all players are selected
  texasAllowancesSgn = computed<number[]>(() => {

    const count = this.noOfPlayersSgn();
    const players = Array.from({ length: count }, (_, idx) => this.playersSgn()[idx]);

    if (this.formatSgn() !== Format.TEXAS_SCRAMBLE || !this.displaySgn() || players.some(player => !player)) {
      return [];
    }

    const course = this.courseSgn();
    const selectedTees = players.map((_, idx) =>
      course.tees?.find(tee => tee.id === +this.playerDataModel().teeDropDowns[idx]?.tee));

    // the order of the handicaps is based on the course handicaps once all tees are selected, on WHS otherwise
    const byTee = selectedTees.every(tee => !!tee);

    const teams = buildTexasTeams(players.map((player, idx) => ({
      team: this.teamSgn()[idx],
      teeType: selectedTees[idx]?.teeType ?? 0,
      hcp: byTee ?
        calculateTexasPlayerHcp(selectedTees[idx].teeType, player.whs, selectedTees[idx].sr, selectedTees[idx].cr, course.holes, course.par) :
        player.whs
    })));

    const allowances: number[] = [];
    teams.forEach(team => team.players.forEach((playerIdx, i) => allowances[playerIdx] = team.allowances[i]));
    return allowances;
  });
    
  constructor() {
    const httpService = inject(HttpService);
    const alertService = inject(AlertService);
    const dialog = inject(MatDialog);
  
    super(alertService, dialog, httpService);
    this.httpService = httpService;
    this.alertService = alertService;
    this.dialog = dialog;
  

    effect (() => {

      const desired = Math.max(0, Math.floor(this.noOfPlayersSgn()));
      this.playerDataModel.update(current => {
        const curLen = current.teeDropDowns.length;
        if (curLen === desired) 
          return current;
        if (curLen < desired) {
          return {
            ...current, teeDropDowns: current.teeDropDowns.concat(Array.from({ length: desired - curLen }, () => ({ tee: '' })))
          };
        } else {
          return { ...current, teeDropDowns: current.teeDropDowns.slice(0, desired) };
        }
      });

    }); 

     effect (() => {
      if (this.formatSgn() === Format.MATCH_PLAY) {
        this.playerDataModel.update(form => ({ ...form, mpFormat: "0.75" }));
      } else if (this.formatSgn() === Format.FOUR_BALL_MATCH_PLAY) {
        this.playerDataModel.update(form => ({ ...form, mpFormat: "0.9" }));
      } else if (this.formatSgn() === Format.FOUR_BALL_STROKE_PLAY) {
        this.playerDataModel.update(form => ({ ...form, mpFormat: "0.85" }));
      }
    });
  }  
  
  ngOnInit(): void {  
    this.initializeSignals();        
    this.getCourseData();  

    this.playerIndices = computed(() => {  
      const n = Math.max(0, Math.floor(this.noOfPlayersSgn()));  
      return Array.from({ length: n }, (_, i) => i);  
    });

  }  
  
  private initializeSignals(): void {  
    this.loadingSgn.set(false);  
    this.noOfPlayersSgn = linkedSignal(() =>  {
      let noOfPlayers: number;
      switch (this.formatSgn()) {
        case Format.STROKE_PLAY:
          noOfPlayers = 1; // stroke play round minimum 1 max 4 players
          
          break;
        case Format.MATCH_PLAY:
          noOfPlayers = 2; // match play round always 2 players
          break;
        default: 
          noOfPlayers = this.MAX_PLAYERS; // four ball default is always four players (for stroke play can be 3 thus entire 3 players flight will be one team)
      } 
      return noOfPlayers; 
    });

    this.teamSgn = linkedSignal(() =>  {

      let team = [];
      
      if (this.formatSgn() === Format.FOUR_BALL_STROKE_PLAY || this.formatSgn() === Format.FOUR_BALL_MATCH_PLAY ||
          this.formatSgn() === Format.TEXAS_SCRAMBLE) {
        team = [1,1,2,2];
      }

      return team; 
    });

    this.playersSgn.set(new Array(this.MAX_PLAYERS));   
    this.searchInProgressSgn.set(new Array(this.MAX_PLAYERS).fill(false));    

  }  

  private isAllNicksSet(): boolean {
    return this.playersSgn().slice(0, this.noOfPlayersSgn()).every(p => !!p);
  }

  private isMpTeeTypeCorrect(): boolean {
    if (this.tees.some(tee => tee.teeType !== this.tees[0].teeType)) {
      this.alertService.error(
        $localize`:@@onlnRndDef-holeNotRight:Tee types (number of holes) for both players must be the same in case of MP round`,
        false
      );
      return false;
    }
    return true;
  }
    
  private getCourseData(): void { 
  
    // initiate player with logged in player
    this.playersSgn.update(arr => {  
      const copy = [...arr];  
      copy[0] = this.authenticationService.currentPlayerValue;  
      return copy;  
    });
  
    // Load holes and tees  
    forkJoin([  
      this.httpService.getHoles(this.courseSgn().id),  
      this.httpService.getTees(this.courseSgn().id),  
    ]).subscribe(([holes, tees]) => {  
      this.courseSgn().holes = holes;  
      this.courseSgn().tees = tees; 
      
      this.populateTeeOptions(tees);  
  
      const p0 = this.playersSgn()[0];  
      this.teeOptions.update(prev => {  
        const copy = [...prev];  
        const teeOption = p0.sex ? this.teeOptionsFemale() : this.teeOptionsMale();
        copy[0] = p0 ? teeOption : [];  
        return copy;  
      });
      
      this.displaySgn.set(true);  
    });  
  }  
  
  private populateTeeOptions(tees: Tee[]): void {  
    const teeTypeLabels = ['1-18', '1-9', '10-18'];  
  
    const male = tees.filter(t => !t.sex).map(t => ({ label: `${t.tee} ${teeTypeLabels[t.teeType] ?? ''}`, value: t.id }));  
    const female = tees.filter(t => t.sex).map(t => ({ label: `${t.tee} ${teeTypeLabels[t.teeType] ?? ''}`, value: t.id }));  
  
    this.teeOptionsMale.set(male);  
    this.teeOptionsFemale.set(female);  
  }  

   
  isTeamFormat(): boolean {
    return this.formatSgn() === Format.FOUR_BALL_STROKE_PLAY || this.formatSgn() === Format.TEXAS_SCRAMBLE;
  }

  onPlayers(players: number): void {

    this.noOfPlayersSgn.set(players);

    if (this.isTeamFormat() && players === 3) {
      this.teamSgn.set([1,1,1]);
    } else if (this.isTeamFormat() && players === 4) {
      this.teamSgn.set([1,1,2,2]);
    } else if (this.formatSgn() === Format.TEXAS_SCRAMBLE && players === 2) {
      // a Texas Scramble team of 2 players can play alone (CR-08)
      this.teamSgn.set([1,1]);
    }
  }
    
  protected processPlayer(player: Player, playerIdx: number): Promise<Player | undefined> {  
    if (player && !this.isNickDuplicated(player.nick)) {
      
       this.playersSgn.update(arr => {  
        const copy = [...arr];  
        copy[playerIdx] = player;  
        return copy;  
      });
      
      this.teeOptions.update(prev => {  
        const copy = [...prev];  
        const teeOption = player.sex ? this.teeOptionsFemale() : this.teeOptionsMale();
        copy[playerIdx] = player ? teeOption : [];  
        return copy;  
      });

    }  
    return Promise.resolve(undefined);  
  }  
  
  private isNickDuplicated(nick: string): boolean {  
    const duplicate = this.playersSgn().some(p => p?.nick === nick);  
    if (duplicate) {  
      this.alertService.error(  
        $localize`:@@onlnRndDef-PlrNotUnique:Player must be unique in the single score card`,  
        false  
      );  
    }  
    return duplicate;  
  }  
  
  getTeeOptions(idx: number): TeeOptions[] {  
    return this.teeOptions()[idx] ?? []; 
  }  
   
  updateWHS(playerIdx: number): void {  
    const dialogRef = this.dialog.open(UpdateWhsDialogComponent, {  
      disableClose: true,  
      autoFocus: true,  
      data: { player: this.playersSgn()[playerIdx] }  
    });  
    
    dialogRef.afterClosed().pipe(  
      switchMap((result: Record<string, unknown>) => {  
         
        if (!result?.whs || (typeof result.whs !== 'string' && typeof result.whs !== 'number')) {
          return of(undefined);
        }

        const player = this.playersSgn()[playerIdx];  
        const parsed = Number.parseFloat(String(result.whs).replace(',', '.'));  
        
        player.whs = parsed;  
        this.setSearchInProgress(playerIdx, true);  
    
        const update$ = playerIdx === 0  
          ? this.httpService.updatePlayer(player)  
          : this.httpService.updatePlayerOnBehalf(player);  
    
        return from(update$).pipe(  
          finalize(() => this.setSearchInProgress(playerIdx, false)) 
            
        );  
      })  
    ).subscribe(() => {  
      this.playersSgn.update(arr => {  
        const copy = [...arr];  
        copy[playerIdx] = { ...this.playersSgn()[playerIdx] };  
        return copy;  
      });  
    });  
  } 

  private setSearchInProgress(index: number, value: boolean): void {  
    const prev = this.searchInProgressSgn();
    const copy = [...prev];
    copy[index] = value;
    this.searchInProgressSgn.set(copy);
  }  
  
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  protected processPostPlayer(_: unknown): void {
    // intentionally empty — no post-processing needed in this context
  }  

  onStartOnlineRound(event: Event) {

    event.preventDefault();

    // stop here if players where not verified in database
    if (!this.isAllNicksSet()) {
      this.alertService.error(
        $localize`:@@onlnRndDef-lookForPlrs:Please use loupe for remaning players to verify them. Each player needs to be greayed out before proceeding.`, false
      );
      return;
    }
    

    void submit(this.playerDataForm, () => {    
      
      const onlineRounds: OnlineRound[] = new Array(this.noOfPlayersSgn());
      this.tees = [];

      let counter = 0;
      while (counter < this.noOfPlayersSgn()) {
  
        const selectedTeeId = +this.playerDataForm.teeDropDowns[counter].tee().value();   
         
        const tees = this.courseSgn().tees as Array<{ id: number }>;  
        const selectedTee = tees.find(t => t.id === selectedTeeId); 
      
        this.tees.push(selectedTee);

        // aded
        const teeTime = getDateAndTime()[1];
      

        const onlineRound: OnlineRound = {
          course: this.courseSgn(),
          teeTime: teeTime,
          player: this.playersSgn()[counter],
          tee: selectedTee, 
          owner: this.playersSgn()[0].id,
          finalized: false,
          putts: this.playerDataForm.putts().value(),
          penalties: this.playerDataForm.penalties().value(),
          format: this.formatSgn(),
          // required not to filter on frontend on view page
          nick2: this.formatSgn() === Format.MATCH_PLAY ? this.playersSgn()[1].nick : '',
          mpFormat: this.formatSgn() === Format.STROKE_PLAY || this.formatSgn() === Format.TEXAS_SCRAMBLE ?
            undefined : +this.playerDataForm.mpFormat().value(),
          team: this.formatSgn() === Format.FOUR_BALL_MATCH_PLAY || this.isTeamFormat() ?
            this.teamSgn()[counter] : undefined,
          identifier: +teeTime.replace(":", "").concat(String(this.playersSgn()[0].id))
        };

        onlineRounds[counter] = onlineRound;
        counter++;
      }

      // verify if there is the same tee type for both players in case of MP
      if (this.formatSgn() !== Format.STROKE_PLAY && !this.isMpTeeTypeCorrect()) {
        return Promise.resolve();
      }

      this.loadingSgn.set(true);

      this.scorecardHttpService
        .addOnlineRounds(onlineRounds)
        .pipe(
          finalize(() => this.loadingSgn.set(false))       
        )
      .subscribe(or => {
        this.navigationService.setCourseSgn(signal(this.courseSgn()));
        this.navigationService.setOnlineRoundsSgn(signal(or));
        switch (this.formatSgn()) {
          case Format.MATCH_PLAY:
            this.router.navigate(['/scorecard/onlineMatchplay']).catch(error => console.log(error));
            break;
          case Format.FOUR_BALL_MATCH_PLAY:
            this.router.navigate(['/scorecard/onlineFbMatchplay']).catch(error => console.log(error));
            break;
          case Format.FOUR_BALL_STROKE_PLAY:
            this.router.navigate(['/scorecard/onlineFbStrokeplay']).catch(error => console.log(error));
            break;
          case Format.TEXAS_SCRAMBLE:
            this.router.navigate(['/scorecard/onlineTexasScramble']).catch(error => console.log(error));
            break;
          default:
            this.router.navigate(['/scorecard/onlineStrokeplay']).catch(error => console.log(error));
            break;
        }
      });
      return Promise.resolve();
    });
  }   
}  


 