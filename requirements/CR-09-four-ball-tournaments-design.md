# CR-09 - Four Ball Stroke Play tournaments - design

Implements requirement **CR-09** from [requirements.md](./requirements.md). It builds on CR-06 (Four Ball Stroke Play format: handicap allowance in `mpFormat`, best net score of the team, `Format.FOUR_BALL_STROKE_PLAY = 2`) and on CR-08 (tournament type abstraction, team definition, team results, [design](./CR-08-texas-scramble-tournaments-design.md)). Paths of the backend files are relative to `golf-app/`.

## 1. Decisions and assumptions

Proposed, to be confirmed with the product owner:

| # | Decision |
|---|----------|
| D1 | Starting an online Four Ball Stroke Play round (CR-06) shall also allow **2 players (1 team of 2)**, so that a team of the tournament can play alone (same reason and same change as D1 of CR-08 for Texas Scramble). Allowed player counts: 2 (1 team), 3 (1 team, not eligible for a tournament), 4 (2 teams of 2). The 1-player option stays disabled. |
| D2 | A hole on which **both** players of the team picked up the ball (`x`, stroke 16) is excluded from the team result (CR-06); a round with such a hole is handled **like stroke play** (and like D2 of CR-08): it counts as a played round, is shown with `x` and is not counted in Strokes Net (`strokes = false`). A hole on which only one player picked up is counted with the net score of the other player. |
| D3 | Only the **tournament owner** can add an existing round (enforced on the backend), as in CR-08. |

Design assumptions (change here if you disagree):

| # | Assumption |
|---|-----------|
| A1 | The allowance (100%, 90%, 85%) is stored in the **existing** `tournament.play_hcp_multiplayer` column (1, 0.9, 0.85); no new tournament column is needed. `maxPlayHcp` is not applied and is stored as `54` (as for Texas Scramble). The type code is `2` in the existing `tournament.type` column. The team size mode is stored as `TWO` (set by the backend on creation, the owner does not select it), so the existing team helpers work unchanged. |
| A2 | The playing handicap of a player in a tournament round is the unrounded course HCP (`WHS x slope rating / 113 + course rating - par`) multiplied by the allowance and then rounded **once** (`Math.round(unrounded * allowance)`, not rounding the course HCP first), as in the online score card (CR-06). It uses the **tournament player WHS** (`TournamentPlayer.whs`) and the tee of the player in the round (18-hole tees only) and is not reduced relative to the lowest handicap. The handicap strokes are distributed over the holes by the hole stroke index in the same way as for a single player (stroke play `updateSTB` on the backend, `calculateHoleHCP` on the frontend). The allowance stored in the round (`mpFormat`) is not used. |
| A3 | Team result of a round: for each hole `min(stroke - hole handicap strokes)` over the team players that did not pick up, counted only when both players entered a score for the hole (always true for a tournament round - 18 holes are required). **Strokes Net** = sum of the team net scores of the 18 holes (not clamped; a hole net can be below par but the total is never negative in practice). **Strokes** (gross, stored in `strokes_brutto`) = sum of the gross strokes of the counting player on each hole (on a tie the lower gross). |
| A4 | Ranking as in CR-08 (A4): teams with a counting round first, with `bestRounds` > 0 first the teams with `playedRounds >= bestRounds`, then Strokes Net ascending, ties share the place, more rounds played first. With `bestRounds` = N > 0 the sum of the N lowest rounds counts. |
| A5 | Different tees of the two team players are allowed (a mixed pair plays from different tees). The tournament sex of a player (`TournamentPlayer.sex`) must match the tee sex, as in CR-08. |
| A6 | A round entered on behalf always uses `team = 1` in `player_round` and stores the tournament allowance in `Round.mpFormat`. Matching of a round to a tournament team is by the **set of the two players**, not by the round team number. |
| A7 | The Tee Time tab is not available for this type (out of scope). Cycles (`CycleTournament`) are unaffected. |

## 2. Existing behaviour that matters

* CR-08 delivered: `TournamentType` / `TournamentTypeHandler` / `TournamentTypeRegistry`, `StrokePlayTournamentHandler`, `TexasScrambleTournamentHandler`, `TournamentTeamService` (type agnostic - it asks the handler for `supportsTeams()` and `allowedTeamSizes()`), team endpoints, `TournamentResult.team`, `TeamRoundDto` / `TeamRoundInput`, the on-behalf endpoints `POST|PUT /rest/TournamentRoundOnBehalf/Team/...` (they only delegate to the handler), the frontend `TOURNAMENT_TYPES` registry, `teams` components, `team-results`, `team-player-results` and `add-team-round`.
* `TexasScrambleTournamentHandler` (~670 lines) mixes **team tournament plumbing** (applicable rounds, matching a round group to a team, add / remove / edit round, recalculation of the team result, locking, owner / open / finalized checks, `playerRound.tournamentId` updates) with **Texas rules** (one ball, the team strokes equal for all players, the team handicap, `TexasScrambleAllowances`). Only the second part differs for Four Ball.
* Backend has **no** best-ball calculation: Four Ball Stroke Play results are computed on the frontend only (`src/app/_helpers/fbsp.routines.ts`, `calculateFbspTeamResults`), the backend merely stores the rounds. The tournament needs the calculation on the backend (A3).
* `TournamentRound` has one value of `playing_hcp`, `course_hcp`, `hcp` and `tee` per row; a pair needs these values per player.
* `Tournament.play_hcp_multiplayer` already exists (`NOT NULL`, used by stroke play with the add tournament form), `ScoreCard.hcp` holds the hole handicap strokes written by `TournamentService.updateSTB` for stroke play.
* Frontend places with Texas specific conditions that this CR must move to the registry (found in `src/app/tournament`): `add-tournament` (`isTexasScramble()`, fixed `1` / `54`, team size select), `tournament-results` (`teamSizeLabel()`), `_helpers/teams.ts` (`teamIndex` with `TEXAS_SCRAMBLE_ALLOWANCES`), `team-preview` and `team-modification` (team index and allowance percentages), `team-player-results` (HCP = team index column), `add-team-round` (one strokes row per team).

## 3. Data model

New Liquibase file `src/main/resources/db/liquibase-326.xml` (named after the release version 3.26.0), included in **both** `dbChangeLog-dev.xml` and `dbChangeLog-prod.xml` after `liquibase-325.xml`. There are no changes of the existing tables.

```
tournament_round_player                                  -- new, per player details of a team round
  id BIGINT PK autoincrement
  tournament_round_id INT    NOT NULL  FK -> tournament_round(id) ON DELETE CASCADE   -- tournament_round.id is SERIAL (INT)
  player_id           BIGINT NOT NULL
  position            INT    NOT NULL                    -- order inside the team
  tee                 VARCHAR(...) NULL                  -- tee name (as tournament_round.tee)
  whs                 REAL   NOT NULL                    -- WHS used for the round
  course_hcp          INT    NOT NULL                    -- rounded course HCP of the tee (information)
  playing_hcp         INT    NOT NULL                    -- playing HCP with the allowance applied
  UNIQUE (tournament_round_id, player_id)
```

* Existing rows and tables are not touched, so the migration is **additive and non-destructive** (no `DROP`/`UPDATE`, no type or constraint change), and the application version before this change keeps working on the migrated schema (it never reads the table). Rollback = automatic `dropTable` (`tournament_round_player` only contains data of the new type).
* Column types follow the referenced columns: `tournament_round.id` is `SERIAL` (`liquibase-131.xml`), so the FK column must be `INT` (not `BIGINT`); `player_id` is `BIGINT` like `tournament_team_player.player_id`; no FK to `player` (as `tournament_player`).
* `tournament_round` columns for a Four Ball team round: `strokes_brutto` = team gross strokes (A3), `strokes_netto` = team Strokes Net, `playing_hcp` = `course_hcp` = `0` and `hcp` = `0` (not applicable, the per player values are in `tournament_round_player` and the UI shows those), `stb_net` = `stb_gross` = `scr_diff` = `0`, `tee` = tee of the first team player, `strokes = false` for D2 rounds.
* `tournament.type = 2`, `tournament.team_size_mode = 1` (TWO), `tournament.play_hcp_multiplayer` = allowance, `tournament.max_play_hcp = 54`. `tournament_result` is used as in CR-08 (`team_id` set, `player_id` NULL).

JPA changes: new entity `TournamentRoundPlayer` (`@ManyToOne` `tournamentRound`, `@JsonIgnore`) and `TournamentRound.players` (`@OneToMany(mappedBy = "tournamentRound", cascade = ALL, orphanRemoval = true)`, serialized, empty for Texas Scramble and stroke play); migration test as described in CR-08 section 3.1 (the changelog applied on a database with existing tournaments, rows unchanged).

## 4. Backend design

### 4.1 Tournament type and shared team handler

* `TournamentType` gets `FOUR_BALL_STROKE_PLAY(2)`.
* **Refactoring first (no behaviour change):** the team tournament plumbing of `TexasScrambleTournamentHandler` moves into a package-private abstract `TeamTournamentHandler implements TournamentTypeHandler`; `TexasScrambleTournamentHandler` keeps only its rules. All CR-08 tests (`TexasScrambleTournamentHandlerTest`, `TournamentTeamServiceTest`, controller tests) are kept unchanged and must stay green.
* Hooks implemented by each team format (everything else is shared):

```java
abstract class TeamTournamentHandler implements TournamentTypeHandler {
    protected abstract int roundFormat();                           // Common.TEXAS_SCRAMBLE_FORMAT / FOUR_BALL_STROKE_PLAY_FORMAT
    protected abstract String formatName();                         // used in the "round is not a ... round" message
    protected abstract void verifyRoundScores(Round round, List<Long> members);   // 18 holes entered; Texas: equal team strokes
    protected abstract void verifyInput(TeamRoundInput input, List<Long> members); // strokes shape: team strokes / per player strokes
    protected abstract List<ScoreCard> buildScoreCards(Round round, Player player, TeamRoundInput input,
                                                       Map<Integer, ScoreCard> previous);
    protected abstract TeamRoundScore score(Tournament tournament, Round round, List<PlayerRound> playerRounds,
                                            Map<Long, Float> whs);          // gross, net, strokes flag, hcp fields, per player details
    protected abstract void applyNewTournamentDefaults(Tournament tournament);     // validateNew
}
record TeamRoundScore(int gross, int net, boolean strokes, int playingHcp, int courseHcp, float index,
                      List<TournamentRoundPlayer> players) {}
```

* `FourBallStrokePlayTournamentHandler extends TeamTournamentHandler` (new `@Component`), registry resolves it by `type()`.
* **`validateNew`**: the allowance (`playHcpMultiplayer`) must be one of `1`, `0.9`, `0.85` (compare with a tolerance, otherwise `IllegalArgumentException` mapped to 400 as the other invalid input of `addTournament`); `teamSizeMode = TWO`, `maxPlayHcp = 54`, `teamsFinalized = false`.
* **`allowedTeamSizes`** = `{2}`; `supportsTeams()` = true; `supportedNotificationSorts` = `{SORT_TEAM_STR_NET}` and the template `TournamentTeamResultsTemplate.html` are shared with Texas Scramble.

### 4.2 Team definition

Unchanged (CR-08 section 4.2): `TournamentTeamService` already takes the sizes from the handler. Only the unit test cases are repeated for size `{2}` (an odd number of players cannot be finalized, a team of 3 is rejected as a draft).

### 4.3 Team round score (`FourBallStrokePlayTournamentHandler.score`)

Per team player (from the `PlayerRound` of the round and `TournamentPlayer.whs`):

1. `unrounded = whs * sr / 113 + cr - par`; `playingHcp = Math.round(unrounded * allowance)` (A2, A2a); `courseHcp = Math.round(unrounded)` for information.
2. Hole handicap strokes per hole `holeHcp[player][hole]` from `playingHcp` and the stroke index of the holes of the course, with the **same distribution as stroke play** (`playingHcp / 18` strokes on every hole plus one on the holes with `si <= playingHcp % 18`, plus handicaps below zero as in `calculateHoleHCP`); implemented in one helper `HoleHandicap` (backend) that is also used by `TournamentService.updateSTB` only if this does not change its behaviour - otherwise a separate copy covered by a test with the same vectors as the frontend.
3. Per hole (A3, D2): the players that picked up are skipped; if both did, the hole is excluded and `strokes = false` for the round; the team net of the hole is the lowest `stroke - holeHcp`; the counting player is the one with this net (the lower gross on a tie).
4. `net = sum(hole nets)`, `gross = sum(gross of the counting player)`.
5. Details for `tournament_round_player` (player, position in the team, tee name, WHS, course HCP, playing HCP).

The calculation is a pure static method (`bestBallScore(strokes, holeHcp)`) so it can be unit tested without the database. The same vectors are used by a frontend spec of `calculateFbspTeamResults` (mirror test, like `TexasScrambleAllowances` / `TEXAS_SCRAMBLE_ALLOWANCES` in CR-08) so both calculations stay equal.

### 4.4 Applicable rounds, adding and editing rounds

Same flow as CR-08 section 4.3 (the shared `TeamTournamentHandler`), with:

* **Applicable rounds**: `format = FOUR_BALL_STROKE_PLAY`, date within the tournament, tournament open, teams finalized; the `PlayerRound` rows without `tournamentId` are grouped by `team`; a group is kept when its player set **equals** the members of exactly one tournament team (so a round with 3 players has a group of 3 and is never applicable, a round with 4 players returns one or two matching groups). The allowance stored in the round is ignored (A2).
* **`addRound`**: owner, open, finalized, format and date checks, `RoundNotApplicableForTournamentException` with the reason otherwise; `verifyRoundScores` = both players have 18 holes with a stroke (picked-up balls count as entered, `TooFewHolesForTournamentException` otherwise). Unlike Texas the two players can have different strokes.
* **`addTeamRoundOnBehalf`**: `TeamRoundInput` is extended (below); builds one `Round` with `format = FOUR_BALL_STROKE_PLAY` (2), `mpFormat` = tournament allowance, the same `roundDate` for both players (merged by `RoundService.saveRound`), strokes (and optional putts and penalties) per player, `team = 1` in `player_round` and the tee of each player (A5).
* **`updateTeamRoundOnBehalf`**: as in CR-08 - one transaction: remove the round from the result, replace the score cards and tees of both players (putts and penalties kept when not sent), add the round again.
* **`removeRound`, `deleteResult`**: shared; `tournament_round_player` rows are removed with the round (cascade).

**DTO change.** `TeamRoundInput` and `TeamRoundDto` keep `strokes`, `pats`, `penalties` (team values, used by Texas Scramble) and `TeamRoundPlayerTeeDto` (`playerId`, `teeId`) gets the optional per player `strokes`, `pats`, `penalties` (used by Four Ball; `strokes` mandatory for every player, 18 values 1..16). The `@NotNull @Size(18)` of the top level `strokes` moves from the DTO to `TeamTournamentHandler.verifyInput` so that each format validates the shape it needs; the error stays `RoundNotApplicableForTournamentException` (400) with a descriptive message. The endpoints and their URLs are unchanged.

### 4.5 Results

`getResults`, the comparator, `recalculate` (best rounds, `playedRounds`, `strokeRounds`) and the DTOs are shared with Texas Scramble. `TournamentRound` is returned with `players` (section 3); `TournamentResultDto` needs no change.

### 4.6 Backend tests

* `TournamentTypeRegistryTest` - resolution of the new type.
* `TeamTournamentHandler` refactoring is covered by the existing Texas Scramble tests (unchanged).
* `FourBallStrokePlayTournamentHandlerTest`:
  * `bestBallScore` vectors: ordinary round, tie on a hole (lower gross counts), one player picked up, both picked up (hole excluded, `strokes = false`), handicap strokes 0 / 18 / 36 / more than 36 and a negative playing handicap, different tees.
  * playing handicap vectors for the three allowances (rounding of the unrounded value, `Math.round` once - A2a).
  * `validateNew`: allowed and not allowed allowances, forced team size and max playing handicap.
  * applicable rounds: wrong format, outside dates, round with 3 players, round with 4 players matching one or two teams, a player of two different teams, round already in a tournament, not finalized teams, closed tournament.
  * add / remove / edit round, add on behalf with different tees (and sex mismatch), best rounds 0 and N, ranking with ties, closing requires finalized teams, owner enforcement, `tournament_round_player` rows created and removed.
* `TournamentTeamServiceTest` additions for teams of 2 only.
* Repository / migration test for `tournament_round_player` and the unchanged existing data.

## 5. Frontend design

### 5.1 Registry and model

`TournamentType` gets `FOUR_BALL_STROKE_PLAY: 2`. `TournamentTypeConfig` (registry) is extended so that the components stop testing the type:

```ts
export interface TournamentTypeConfig {
  // existing: type, label, shortLabel, tabs, teams, notificationSorts, defaultNotificationSort,
  //           addRoundOnBehalfRoute, isRoundEligible
  allowances?: number[];                 // selectable allowance in the add tournament form (undefined - not used by the type)
  teamSizeSelectable: boolean;           // Texas: true, Four Ball: false (fixed to 2 players)
  playingHcpFields: boolean;             // stroke play only: Playing HCP multiplier and Max. playing HCP
  teamIndex: boolean;                    // show the indicative team index and the allowance percentages (Texas)
  roundDetails: 'team' | 'players';      // expanded round of the team results (team HCP columns / per player columns)
  tournamentInfo?: () => string;         // hint shown in the add tournament form
}
```

New entry `FOUR_BALL_STROKE_PLAY`: label `Four Ball Stroke Play`, short label `FB`, tabs `['teamResults', 'players', 'teams', 'notifications', 'info']`, `teams: true`, notification sort `5` (STR Net.), `allowances: [1, 0.9, 0.85]`, `teamSizeSelectable: false`, `playingHcpFields: false`, `teamIndex: false`, `roundDetails: 'players'`, `addRoundOnBehalfRoute: '/tournaments/addFbTeamRound'`, `isRoundEligible: format === Format.FOUR_BALL_STROKE_PLAY`. `Tournament` model: `playHcpMultiplayer` carries the allowance; `TournamentRound` gets `players?: { playerId; nick?; position; tee?; whs; courseHcp; playingHcp }[]`; `TeamRound` / `TeamRoundPlayerTee` get the optional per player `strokes`, `pats`, `penalties`.

### 5.2 Add tournament form

`add-tournament`: the type select lists the registry types. For Four Ball Stroke Play the form shows a **Handicap allowance** select (100%, 90%, 85%, default 85%) bound to `playHcpMultiplayer`, hides *Max. playing Hcp* (sent as `54`) and the *Team size* select (sent as `1` - TWO); the conditions use the registry flags (`teamSizeSelectable`, `playingHcpFields`, `allowances`), so `isTexasScramble()` is replaced by registry lookups and the Texas Scramble form stays unchanged. `tournament-results` shows the allowance and the team size in the info line (`teamSizeLabel()` moves next to the registry), the tournament list shows `FB`.

### 5.3 Teams tab

The `teams` components are reused unchanged: the team size comes from `tournament().teamSizeMode` (TWO), generation (`generateTeams`), modification and validation work for teams of 2. Changes: `team-preview` and `team-modification` show the team index and the allowance percentages only when `typeConfig().teamIndex`; for Four Ball the player is shown as `nick (WHS)` only. The "teams not finalized" hints of the results screen already use `typeConfig().teams`.

### 5.4 Results view

`team-results` is reused (place, team `player1/player2`, Strokes Net, played rounds, medals). `team-player-results` renders by `roundDetails`:

* `'team'` (Texas Scramble) - unchanged (HCP = team index, Playing HCP, Strokes, Strokes Net);
* `'players'` (Four Ball) - columns No, Course, **Tee** (tees of the two players, `Y / W`), **Playing HCP** (`12 / 8`, from `round.players`), Strokes, Strokes Net; rounds with `strokes = false` show `x`.

The owner actions (view round, edit, delete round, delete result) and the disabled-until-finalized buttons are the same. The *view round* action opens the historical round view of CR-06 (`round-view-fb-sp`), which already shows the team results per hole.

### 5.5 Add round on behalf and add existing round

* **Add Round** (`tournament-rounds`): works as for Texas Scramble (rows grouped by team, `isRoundEligible` from the registry); no change except that rounds with 3 players are never listed (the backend does not return them).
* **Add Rounds on Behalf**: the route comes from the registry. New `add-fb-team-round.component` (`src/app/tournament/add-fb-team-round/`), a variant of `add-team-round`: select a team, then for each of the **two players** a tee (18-hole tees of the course matching the sex) and a row of 18 gross strokes (`x` allowed, auto-tab directive reused, OUT / IN / total per player); optional putts and penalties are not entered (not needed for a tournament result). The screen shows the playing handicap of each player and the resulting team net per hole and total as a preview, computed with `calculateFbspTeamResults` and the tournament allowance, so the owner sees the result before saving. **Add** posts `TeamRound` with per player strokes; edit mode (pencil in the results) loads the round, locks the team, prefills strokes and tees and **Save** calls the PUT endpoint. Common parts of both on-behalf screens (team selection, tee selection, edit mode, list of added rounds) are moved to a shared base or helper so that the Texas screen is not duplicated.

### 5.6 CR-06 adjustment (D1)

`player-selector` / `online-round-def`: enable the 2-player option for the Four Ball SP tab (1 team of 2, all players team 1, allowance selection as for 3 players); 1 player stays disabled. `online-fb-strokeplay`, the online preview (`fbsp-view`) and `round-view-fb-sp` are driven by the `team` field and need no change; their specs get a 2-player case, `player-selector` specs a 2-player Four Ball SP case.

### 5.7 Internationalisation and styling

New texts use `i18n="@@..."` ids with the prefixes `tourType-` (allowance, Four Ball hint), `teamRes-` and `addFbTeamRnd-`, added to the existing message files; existing classes and the hole handicap highlight classes (`highlightHcp`, `highlightHcp2`, `highlightHcp3`) are reused in the add round preview.

### 5.8 Frontend tests

* `tournament-type.registry.spec.ts` - the new entry (tabs, flags, round eligibility).
* `add-tournament` - Four Ball type: allowance select with default 85%, hidden fields, payload (`type = 2`, `teamSizeMode = 1`, `maxPlayHcp = 54`, `playHcpMultiplayer`); Texas Scramble and stroke play payloads unchanged.
* `teams` helpers / components - generation and validation for teams of 2, no team index for Four Ball.
* `team-player-results` - `players` variant (tees, playing handicaps, `x`).
* `add-fb-team-round` - validation (both players, tee per player, 18 strokes), preview of the team net, post payload, edit mode.
* `player-selector` - 2-player Four Ball SP case.
* `fbsp.routines.spec.ts` - the shared vectors of the backend `bestBallScore` test.
* `MimicBackendTournamentInterceptor` extended for the new type; one Cypress scenario (create a Four Ball tournament, add players, generate and finalize teams, add a round on behalf, check the results table).

## 6. Key flows

**Tournament and teams**: the owner creates the tournament (type Four Ball Stroke Play, allowance), adds an even number of players, generates (random / by handicap) and adjusts the pairs, saves and finalizes the teams. From then on the teams are visible to everybody and rounds can be added.

**Adding a round on behalf**: Owner -> *Add Rounds on Behalf* -> course -> team, tee and 18 strokes of each player -> `POST /rest/TournamentRoundOnBehalf/Team/{id}/{teamId}` -> the backend creates one round with both players, calculates the playing handicaps and the best ball result, stores `tournament_round` with the `tournament_round_player` rows, recalculates the team result and marks both `player_round.tournament_id` -> the results table refreshes.

**Adding an existing round**: the players start an online Four Ball SP round (2 or 4 players, CR-06 and D1), the owner uses *Add Round* -> the list of applicable rounds (matching teams only) -> confirm -> `POST /rest/TournamentRound/{id}/{playerId}` -> same result processing.

## 7. Implementation plan

Each step leaves the application working and releasable.

1. **Refactoring (no behaviour change)** - extract `TeamTournamentHandler` from `TexasScrambleTournamentHandler`; move the DTO validation of the team round strokes to the handler; extend the frontend registry with the flags and replace the Texas specific conditions listed in section 2. All existing tests green, no new type yet.
2. **Backend Four Ball** - `TournamentType.FOUR_BALL_STROKE_PLAY`, `liquibase-326.xml`, `TournamentRoundPlayer`, `FourBallStrokePlayTournamentHandler`, `TeamRoundInput` / DTO extension, tests.
3. **Frontend Four Ball** - registry entry, add tournament form, Teams tab flags, `team-player-results` variant, `add-fb-team-round`, mock backend, tests.
4. **CR-06 adjustment (D1)** - 2-player option for the Four Ball SP online round.
5. **Docs and hygiene** - change log entry (`change-log.component.html`), i18n files, project version **3.26.0** (backend `golf-app/build.gradle` and frontend `package.json` + navbar, with the `update-project-version` skill), Sonar clean.

## 8. Risks and follow-ups

* **Refactoring risk (step 1)**: the Texas Scramble handler has no behaviour change allowed; mitigation - move code verbatim, keep its tests, run the whole backend suite before step 2.
* **Two implementations of the best ball calculation** (frontend preview and online score card, backend tournament result): they must give the same numbers, in particular the distribution of handicap strokes for high and negative playing handicaps; mitigation - the shared vectors tests (sections 4.3 and 5.8).
* **WHS changes between rounds** (`canUpdateHcp`) affect the playing handicaps of the rounds added later only; stored `tournament_round` values are not recalculated (as in stroke play and CR-08).
* **Allowance in `play_hcp_multiplayer`**: a float column; the allowed values are compared with a tolerance, and a tournament that was edited in the database to another value would be rejected on the next round - acceptable, the value is not editable after creation.
* **Follow-ups (not in this CR)**: Tee Time support for team tournaments (flights taken from the finalized teams); Four Ball Match Play tournaments (a different result model - hole wins); backend owner check for adding rounds to stroke play tournaments (CR-08 follow-up).
