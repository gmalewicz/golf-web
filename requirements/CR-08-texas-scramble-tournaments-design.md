# CR-08 - Texas Scramble tournaments - design

Implements requirement **CR-08** from [requirements.md](./requirements.md). It builds on CR-07 (Texas Scramble format: team handicap, `team` field of `PlayerRoundDetails`, `Format.TEXAS_SCRAMBLE = 4`).

## 1. Decisions and assumptions

Confirmed with the product owner:

| # | Decision |
|---|----------|
| D1 | Starting an online Texas Scramble round (CR-07) shall also allow **2 players (1 team of 2)**; a round holds at most 4 players, so 2+3 mixed teams can never share a round. Allowed player counts: 2 (1 team), 3 (1 team), 4 (2 teams of 2). |
| D2 | A team round with a picked-up ball (`x`, stroke 16) is handled **like stroke play**: the round counts as played (`playedRounds`), is shown with `x` and is not counted in Strokes Net (`strokes = false`, `strokeRounds` not incremented). |
| D3 | Only the **tournament owner** can add an existing round to a Texas Scramble tournament; this is enforced on the backend (the existing stroke play endpoint does not check it today and is left unchanged - see "Follow-ups"). |

Design assumptions (change here if you disagree):

| # | Assumption |
|---|-----------|
| A1 | The tournament type and the team size mode are set on creation and are not editable later. If the number of players does not fit the mode (e.g. odd number of players for "2 players"), the owner removes or adds players in the Players tab before finalizing. |
| A2 | Teams are computed and edited **on the client** and saved as a whole (replace), exactly as tee times are today (`updateTeeTimes`, `TeeTimeParameters`). The backend validates the saved state; it never trusts the client for finalization. |
| A3 | The team handicap in a tournament round is calculated by the backend from the **tournament player WHS** (`TournamentPlayer.whs`, owner-editable if `canUpdateHcp`) and the tee of each player in the round, with the CR-07 allowances (35/15 for 2 players, 30/20/10 for 3 players) applied to the **unrounded** course handicap `whs * sr / 113 + cr - par` (18-hole tees only, tournaments require 18 holes). The team handicap is rounded to a whole number. `playHcpMultiplayer` and `maxPlayHcp` do not apply (the add tournament form sends `1` and `54` for this type and hides the fields). |
| A4 | Strokes Net of a team round = team gross strokes - team handicap (never below 0, as `getNetStrokes` today). With `bestRounds` = N > 0 the sum of the N lowest rounds counts; with `bestRounds` = 0 all rounds count. Ranking: teams with `playedRounds >= bestRounds` first (when `bestRounds` > 0), then by Strokes Net ascending, ties share the place, then by more rounds played. Teams without any counting round are listed last. |
| A5 | "By handicap" automatic team generation is **balanced**: players ordered by WHS; 2-player teams pair the lowest with the highest remaining; 3-player teams take lowest, middle and highest. Mixed mode creates as many 2-player teams as possible and one 3-player team only when the number of players is odd. |
| A6 | The Tee Time tab and tee time generation are not available for this type (out of scope in CR-08). Cycles are unrelated (`CycleTournament` is a separate concept) and are not affected. |
| A7 | A team round entered on behalf always uses `team = 1` in `player_round`. The matching of a round to a tournament team is by the **set of players**, not by the round team number. |

## 2. Existing behaviour that matters

* `Tournament` -> `TournamentResult` (one per **player**, `player` mandatory) -> `TournamentRound` (one per played round, totals recomputed). `TournamentPlayer` holds the players with WHS copied at add time.
* `TournamentService` (~970 lines) contains the whole stroke play logic: `updateTournamentResult`, `processNewTournamentResult`/`processExistingTournamentResult`, `updateForBestRounds`, `deleteTournamentRound`, `deleteResult`, `findAllTournamentsResults`, `getAllPossibleRoundsForTournament`, `sortResults` (notifications), `closeTournament`, player and tee time methods.
* A round stores one `ScoreCard` set **per player** and one `PlayerRound` row per player (`team`, `tee_id`, `tournament_id`, ...). A Texas Scramble round therefore already contains the same strokes for each team member (CR-07, `online-texas-scramble.sendMessage`).
* `RoundService.saveRound` saves **one player at a time** and merges players into one round when `course` and `roundDate` are equal.
* Tee times: `TeeTimeParameters` (`published` flag) + `TeeTime` rows, saved whole by `POST /rest/Tournament/TeeTime/{id}`, edited client side (`modification` component, `updateTeeTimes`).
* Frontend: `TournamentResultsComponent` shows the 4 stroke play tabs (STB Net, STB, Strokes, Strokes Net), the owner tabs (Players, Tee Time, Notifications, Info) and the owner buttons (Add Round, Add Rounds on Behalf, Close, Delete). Player rounds are shown by `PlayerResultsComponent`, state is kept in `TournamentNavigationService`.

## 3. Data model

New Liquibase file `golf-app/src/main/resources/db/liquibase-325.xml` (named after the release version 3.25.0), included in **both** `dbChangeLog-dev.xml` and `dbChangeLog-prod.xml` (after `liquibase-322.xml`).

```
tournament
  + type               INT      NOT NULL DEFAULT 0     -- 0 STROKE_PLAY, 1 TEXAS_SCRAMBLE
  + team_size_mode     INT      NULL                   -- 1 TWO, 2 THREE, 3 MIXED (TEXAS_SCRAMBLE only)
  + teams_finalized    BOOLEAN  NOT NULL DEFAULT false

tournament_team                                         -- new
  id BIGINT PK autoincrement
  tournament_id BIGINT NOT NULL  FK -> tournament(id)
  team_number   INT    NOT NULL
  UNIQUE (tournament_id, team_number)

tournament_team_player                                  -- new
  id BIGINT PK autoincrement
  tournament_team_id BIGINT NOT NULL  FK -> tournament_team(id) ON DELETE CASCADE
  tournament_id      BIGINT NOT NULL                    -- denormalized for the unique constraint
  player_id          BIGINT NOT NULL
  position           INT    NOT NULL                    -- order inside the team
  UNIQUE (tournament_id, player_id)                     -- a player belongs to one team only

tournament_result
  ~ player_id          DROP NOT NULL                    -- team results have no player (column stays INT)
  + team_id            BIGINT NULL  FK -> tournament_team(id)
  UNIQUE (tournament_id, team_id)
```

Existing rows get `type = 0`, so stroke play tournaments are unchanged. `tournament_round` needs no schema change; for team rounds the columns are filled as follows: `strokes_brutto` = team gross strokes, `strokes_netto` = gross - team handicap, `playing_hcp` = `course_hcp` = rounded team handicap, `hcp` = team index (sum of allowance% x WHS), `stb_net` = `stb_gross` = `scr_diff` = 0 (not applicable, hidden in the UI), `tee` = tee of the first team player, `strokes` = false for D2 rounds.

### 3.1 Migration and preservation of existing data

The database is PostgreSQL (`application.yml`, Testcontainers PostgreSQL in the tests). The migration is **additive and non-destructive**: it contains no `DROP`/`TRUNCATE`/`UPDATE` of existing rows, no column type changes and no table rewrites that lose data. `ddl-auto` is not used, Liquibase is the only schema owner.

`liquibase-325.xml` consists of separate changesets (one concern each, ids in the same style as the other files, author `GMALEWICZ`), in this order:

| # | Changeset | Effect on existing data |
|---|-----------|-------------------------|
| 1 | `addColumn tournament.type` `INT`, `defaultValueNumeric="0"`, `nullable=false` | Every existing tournament gets `0` = `STROKE_PLAY` (PostgreSQL fills the default for existing rows). Same pattern as `can_update_hcp` in `liquibase-390.xml`. |
| 2 | `addColumn tournament.teams_finalized` `BOOLEAN`, `defaultValueBoolean="false"`, `nullable=false` | Existing rows get `false` (irrelevant for stroke play). |
| 3 | `addColumn tournament.team_size_mode` `INT`, nullable | Existing rows `NULL` (correct for stroke play). |
| 4 | `createTable tournament_team`, `createTable tournament_team_player` + constraints | New empty tables; nothing to migrate. |
| 5 | `dropNotNullConstraint tournament_result.player_id`, `columnDataType="INT"` | Metadata change only; all existing `player_id` values and the existing FK `tournament_result_player_id_fky` stay untouched. **The real column type is `INT`** (`liquibase-110.xml`), not `BIGINT` - the changeset must state `INT` so the column type is not altered. |
| 6 | `addColumn tournament_result.team_id` `BIGINT`, nullable, `addForeignKeyConstraint` -> `tournament_team(id)` | Existing rows get `NULL`; the FK is satisfied by `NULL`. |
| 7 | `addUniqueConstraint tournament_result (tournament_id, team_id)` | PostgreSQL treats `NULL`s as distinct, so the many existing stroke play rows (`team_id IS NULL`, same `tournament_id`) do **not** violate the constraint. This relies on PostgreSQL semantics (no `NULLS NOT DISTINCT`) - the constraint must not be created with that option. |

Points checked against the existing schema and code:

* No existing row can become invalid: new columns are nullable or have a default; the only relaxed constraint (`player_id` NOT NULL) can only allow more rows; the only new constraint (7) is satisfied by all existing rows.
* Existing stroke play code keeps working on the migrated database: it never reads or writes the new columns except through the entity defaults (`type = 0`, `teamsFinalized = false`), and `TournamentResult.team` stays `NULL`. `findByPlayerAndTournament`, the result queries and the `player_round.tournament_id` links are unaffected.
* Types of new keys are consistent with the referenced ones: `tournament.id` is `BIGINT` (FK from `tournament_team.tournament_id BIGINT`), `tournament_team.id` is `BIGINT` (FK from `tournament_result.team_id BIGINT`). `tournament_team_player.player_id` is `BIGINT` like `tournament_player.player_id`; it has no FK to `player` (same as `tournament_player`).
* **Rolling deployment**: while the previous application version still runs against the migrated schema it keeps working - it inserts tournaments without the new columns (defaults apply) and never creates team results.
* **Rollback**: changesets 1-4 and 6-7 roll back automatically (Liquibase generates the reverse). Changeset 5 would fail to roll back (`SET NOT NULL`) once team results exist; it therefore gets an explicit `<rollback>` that first deletes `tournament_result` rows with `player_id IS NULL` (team results only exist after the feature is used) and then restores the constraint. Rolling back is only expected before the feature is used in production.
* Tournament deletion order (results, then teams) and the new FK `tournament_result.team_id` are consistent with the cascade described below; no existing delete path is affected because stroke play results never reference a team.

**Verification before release** (not yet executed - there is no Docker/PostgreSQL in the design environment): a Testcontainers-based migration test (existing pattern: `TournamentRepositoryTest`, `TournamentResultRepositoryTest` run on PostgreSQL) that
1. applies the changelog up to `liquibase-322.xml` and inserts sample data: a tournament with players, two `tournament_result` rows for the **same** tournament, `tournament_round` rows, `tournament_player`, a `teetime_parameters` row, and a `player_round` row with `tournament_id`;
2. applies `liquibase-325.xml`;
3. asserts that all rows are unchanged (row counts and column values), `tournament.type = 0`, `teams_finalized = false`, `team_size_mode IS NULL`, `tournament_result.team_id IS NULL`, that an additional stroke play result for the same tournament can still be inserted, and that a result with `player_id NULL` and a `team_id` can be inserted while a second one with the same `(tournament_id, team_id)` is rejected;
4. runs the rollback for changeset 5 with and without team results.
In addition the migration shall be run once on a **copy of the production database** (`pg_dump`/restore) and the row counts of `tournament`, `tournament_result`, `tournament_round`, `tournament_player`, `teetime_parameters`, `teetime` compared before and after.
JPA changes:

* `Tournament`: `Integer type` (default 0), `Integer teamSizeMode`, `Boolean teamsFinalized`, `@OneToMany(mappedBy = "tournament", cascade = ALL, orphanRemoval = true) List<TournamentTeam> teams`.
* New `TournamentTeam` (`id`, `tournament`, `teamNumber`, `List<TournamentTeamPlayer> players`) and `TournamentTeamPlayer` (`id`, `team`, `tournamentId`, `playerId`, `position`); repositories `TournamentTeamRepository`, `TournamentTeamPlayerRepository`.
* `TournamentResult`: remove `@NotNull` from `player`, add `@ManyToOne(fetch = LAZY) TournamentTeam team`.
* Delete order when a tournament is deleted: results (existing `deleteResult` loop) -> teams (cascade).

## 4. Backend design

### 4.1 Tournament type abstraction (extensibility)

Package `com.greg.golf.service.tournament`:

```java
public enum TournamentType { STROKE_PLAY(0), TEXAS_SCRAMBLE(1); /* int code + AttributeConverter */ }

public interface TournamentTypeHandler {
    TournamentType type();

    void validateNew(Tournament tournament);                       // defaults / required fields per type
    List<TournamentResult> getResults(Tournament tournament);      // sorted for display
    List<Round> getApplicableRounds(Tournament tournament);        // rounds that can be added
    List<TournamentRound> addRound(Tournament tournament, Round round, Long subjectId); // subjectId = player id
    void removeRound(TournamentResult result, Integer roundId);
    void deleteResult(TournamentResult result);
    void beforePlayersChange(Tournament tournament);               // throws when players cannot be changed
    void beforeClose(Tournament tournament);                       // throws when tournament cannot be closed
    List<TournamentResult> sortForNotification(Tournament tournament, Integer sort);
    String notificationTemplate();
    Set<Integer> supportedNotificationSorts();
}

@Component
public class TournamentTypeRegistry {
    // built from List<TournamentTypeHandler>; get(TournamentType) / get(Tournament) throw when missing
}
```

* `StrokePlayTournamentHandler` - **pure refactoring**: the stroke play methods listed in section 2 move from `TournamentService` into this handler with unchanged behaviour (same SQL, same calculations, same exceptions).
* `TexasScrambleTournamentHandler` - new, section 4.3.
* `TournamentService` becomes the type-agnostic facade: loads the tournament, verifies the owner (`RoleVerification.verifyPlayer`), checks the closed status and delegates to `registry.get(tournament)`. Its public methods used by controllers keep their signatures. Generic helpers that both handlers need (course handicap, scoring helpers, `verifyRoundCorrectness`) go to a package-private `TournamentCalculations` component.
* Adding a new format later = new enum value + new `@Component` handler + (frontend) one registry entry (section 5.1). No `if (type == ...)` in `TournamentService` or the controller.

### 4.2 Teams (new `TournamentTeamService`)

Rules (all owner-only, tournament type must be `TEXAS_SCRAMBLE`, otherwise `TournamentTypeNotSupportedException`):

| Operation | Rules |
|-----------|-------|
| `getTeams(tournamentId)` | Owner: always the saved teams. Others: the saved teams **only when `teamsFinalized`**, otherwise an empty list (the backend never leaks draft teams). Response always contains `finalized` and `teamSizeMode`. |
| `saveTeams(tournamentId, teams)` | Rejected with `TeamsFinalizedException` when finalized. Validation: every `playerId` is a `TournamentPlayer` of the tournament, no player twice, team numbers 1..n unique, team size allowed by the mode (TWO -> 2, THREE -> 3, MIXED -> 2 or 3). **Incomplete drafts are allowed** (unassigned players, invalid sizes are valid draft states) - only finalization enforces completeness. Replaces all teams in one transaction (delete + insert), like `addTeeTimes`. |
| `finalizeTeams(tournamentId)` | Rejected when already finalized. Requires: the saved teams cover **all** tournament players, every team has an allowed size, at least one team. Sets `teamsFinalized = true`. Irreversible. |
| `deleteTeams(tournamentId)` | Owner only, rejected when finalized; removes all draft teams. |

Interactions with existing operations for `TEXAS_SCRAMBLE` (`beforePlayersChange` / `beforeClose`):

* `addPlayer`, `deletePlayer`, `deletePlayers`: `TeamsFinalizedException` when finalized. Before finalization `deletePlayer` also removes the player from the draft team (and the team when it becomes empty); `deletePlayers` removes the draft teams. Existing rule "no deletion once results exist" stays.
* `updatePlayerHcp` keeps the existing `canUpdateHcp` rule (it only affects team handicaps of rounds added afterwards).
* `closeTournament`: `TeamsNotFinalizedException` when the teams are not finalized.

New exceptions (`com.greg.golf.error`) are mapped in `ApiExceptionHandler` like `DeleteTournamentPlayerException`: `TeamsFinalizedException` (409), `TeamsNotFinalizedException` (409), `InvalidTeamsException` (400, carries a message key), `TournamentTypeNotSupportedException` (400), `RoundNotApplicableForTournamentException` (400, carries a reason).

### 4.3 Team results (`TexasScrambleTournamentHandler`)

**Applicable rounds** (`getApplicableRounds`, used by "Add Round"): rounds with `format = TEXAS_SCRAMBLE` and `roundDate` within the tournament dates (`roundService.findByDates`), tournament open and teams finalized. For each round take its `PlayerRound` rows with `tournamentId == null`, group them by `PlayerRound.team`, and keep a group only when its set of player ids **equals** the member set of exactly one tournament team. Return the round with only the players of the matching groups (same `LimitedRoundWithPlayersDto` as today).

**`addRound(tournament, round, subjectId)`** (subjectId = any member of the team; the on-behalf endpoint calls the same internal `addTeamRound(tournament, round, team)` with the team resolved from `teamId`):

1. Owner check; tournament open; teams finalized (`TeamsNotFinalizedException`).
2. Find the team of `subjectId`; its round group = `PlayerRound` rows of the round with the same `team` value as that player; the player set must equal the team member set, and none of the rows may already have a `tournamentId` -> otherwise `RoundNotApplicableForTournamentException` with the reason (not a Texas Scramble round, outside the dates, players do not match any team, already in a tournament).
3. `verifyRoundCorrectness` for the team players (18 holes) - existing `TooFewHolesForTournamentException`.
4. Team gross strokes = strokes of the first team player (all members hold the same value); a given-up hole (`stroke >= Common.HOLE_GIVEN_UP`) -> `strokes = false` (D2).
5. Team handicap: for each member `unrounded = whs * sr / 113 + cr - par` using `TournamentPlayer.whs` and the member's `PlayerRound.sr/cr` (tee of the round); order members by `unrounded` ascending (ties by `TournamentTeamPlayer.position`), apply `{35,15}` or `{30,20,10}`, sum, `Math.round`. The allowance table lives in one place (`TexasScrambleAllowances`) and is covered by a unit test that mirrors the frontend `TEXAS_SCRAMBLE_ALLOWANCES` (same vectors).
6. Create or update the team's `TournamentResult` (`team` set, `player` null, `stbNet = stbGross = 0`), add the `TournamentRound` (fields as in section 3), then recompute totals with the same logic as `updateForBestRounds` (lowest Strokes Net first; `bestRounds` = 0 -> sum of all counting rounds). `playedRounds` counts every added round, `strokeRounds` counts rounds with `strokes = true`.
7. Set `PlayerRound.tournamentId` for **every** member.

**`removeRound`** mirrors `deleteTournamentRound`: owner, tournament open, delete the `TournamentRound`, clear `tournamentId` for every team member, delete the result when it was the last round, otherwise recompute totals. **`deleteResult`** clears `tournamentId` for all members and deletes the result.

**`getResults`**: results ordered as in A4, `@EntityGraph(attributePaths = {"team", "team.players"})` to avoid N+1. `TournamentResultDto` gets a nullable `team` (`TournamentTeamDto` with `id`, `teamNumber`, `players[{playerId, nick}]`); `player` becomes nullable.

**Notifications**: `supportedNotificationSorts = {SORT_TEAM_STR_NET = 5}`, template `TournamentTeamResultsTemplate.html` (place, team `player1/player2`, Strokes Net, rounds). The `@Max(4)` on the controller path variable is replaced by a check against `handler.supportedNotificationSorts()`.

### 4.4 REST API

New / changed endpoints (all in `TournamentController`, OpenAPI-annotated like the existing ones):

| Method + path | Purpose | Auth |
|---------------|---------|------|
| `POST /rest/Tournament` | Accepts `type` (default 0) and `teamSizeMode`; `TournamentDto` also returns `type`, `teamSizeMode`, `teamsFinalized` (read-only). `validateNew` of the handler: Texas requires `teamSizeMode`, forces `playHcpMultiplayer = 1`, `maxPlayHcp = 54`; stroke play forces `teamSizeMode = null`. | any player (as today) |
| `GET /rest/Tournament/Teams/{tournamentId}` | `TournamentTeamsDto {finalized, teamSizeMode, teams[]}`; empty `teams` for non-owners until finalized | any player |
| `PUT /rest/Tournament/Teams/{tournamentId}` | Save (replace) the draft teams | owner |
| `POST /rest/Tournament/Teams/{tournamentId}/Finalize` | Finalize | owner |
| `DELETE /rest/Tournament/Teams/{tournamentId}` | Delete the draft teams | owner |
| `GET /rest/TournamentRounds/{tournamentId}` | Existing; delegates to `getApplicableRounds` | any player (as today) |
| `POST /rest/TournamentRound/{tournamentId}/{playerId}` | Existing; for Texas the `playerId` is any member of the team that played the round; **owner enforced for Texas** (D3) | owner (Texas) |
| `POST /rest/TournamentRoundOnBehalf/Team/{tournamentId}/{teamId}` | New: add a team round on behalf. Body `TeamRoundDto {courseId (required), strokes: int[18] (16 = x), playerTees (required): [{playerId, teeId}]}`; the tees are resolved from the course by `teeId` and must be 18-hole tees matching the player sex. Putts and penalties are **not required for a tournament** and are not entered on behalf: the screen does not send them (the DTO still accepts optional `pats: int[18]` and `penalties: int[18]` for other API clients). Backend builds one `Round` per member (format 4, `team = 1`, strokes copied to every member, `pats` and `penalty` taken from the optional request fields or `0` when omitted, the same `roundDate = Instant.now()` so `RoundService.saveRound` merges them into one round), then `addTeamRound`. Returns the `TournamentRound`. | owner |
| `PUT /rest/TournamentRoundOnBehalf/Team/{tournamentId}/{teamId}/{roundId}` | New: edit a team round (CR-03 equivalent) in **one transaction**: `removeRound`, replace the scorecards of every member (`RoundService.updateScoreCard` logic per member; putts and penalties are not part of the edit, so the existing values are kept unless the request explicitly provides them) and tee, `addRound`. Open tournament only. | owner |
| `DELETE /rest/TournamentRounds/{resultId}`, `DELETE /rest/TournamentResult/{id}`, `PATCH /rest/TournamentClose/{id}`, player endpoints | Existing; delegate to the handler hooks | owner |
| `POST /rest/Tournament/Notification/{id}/{sort}` | Existing; sort validated by the handler | owner |

Add-on-behalf validation: the team exists and is finalized, `strokes.length == 18`, all tees belong to the selected course, are 18-hole tees and match the player's sex (the existing form already filters by sex).

### 4.5 Backend tests

* `StrokePlayTournamentHandlerTest` - the existing `TournamentServiceTest` / `TournamentServiceDeleteTournamentRoundTest` cases are **moved**, not rewritten, to prove the refactoring is behaviour-neutral; `TournamentControllerTest` keeps passing unchanged.
* `TournamentTypeRegistryTest` - resolution per type, error for an unregistered type.
* `TournamentTeamServiceTest` - owner check; save validation (foreign player, duplicate player, wrong size per mode); draft with unassigned players accepted; finalize rejected on incomplete/invalid teams; finalize irreversibility; every modification (save, delete, add/remove tournament player) rejected after finalization; visibility (owner vs other player, before and after finalization); deleting a player removes him from the draft team.
* `TexasScrambleTournamentHandlerTest` - team handicap vectors (2 and 3 players, equal handicaps, rounding); applicable rounds (wrong format, outside dates, partial team, players from two teams, already in a tournament); add / remove / edit round; D2 round with `x`; `bestRounds` 0 and N; ranking with ties and teams below `bestRounds`; owner enforcement; closing requires finalized teams.
* Repository tests for the new entities and the nullable `TournamentResult.player`.

## 5. Frontend design

### 5.1 Tournament type model and registry

```
src/app/tournament/_models/tournamentType.ts
  export const TournamentType = { STROKE_PLAY: 0, TEXAS_SCRAMBLE: 1 };
  export const TeamSizeMode   = { TWO: 1, THREE: 2, MIXED: 3 };
src/app/tournament/_helpers/tournament-type.registry.ts
  export interface TournamentTypeConfig {
    type: number;
    label: string;                       // i18n, used in the add tournament form and the list
    tabs: TournamentTab[];               // 'results' | 'players' | 'teams' | 'teeTime' | 'notifications' | 'info'
    loadResults?: () => Promise<Type<unknown>>;   // lazy results component for non-default types
    notificationSorts: number[];
    addRoundOnBehalfRoute: string;       // route of the on-behalf entry screen
  }
  export const TOURNAMENT_TYPES: Record<number, TournamentTypeConfig> = { ... };
  export function tournamentTypeConfig(tournament: Tournament): TournamentTypeConfig
```

`Tournament` model gets `type?`, `teamSizeMode?`, `teamsFinalized?` (a missing `type` means stroke play, so old cached objects keep working). `TournamentResultsComponent` stops hard-coding tab lists: the tab bar is rendered from `tournamentTypeConfig(...).tabs` and the type-specific results body is created with `ViewContainerRef.createComponent` (same mechanism it already uses for Players / Tee Time / Notifications). The four existing stroke play tables stay exactly as they are and are shown only for `STROKE_PLAY`.

### 5.2 Add tournament form

`add-tournament` gets a **Tournament type** radio group (Stroke play / Texas Scramble). For Texas Scramble it shows a **Team size** radio group (2 players / 3 players / Mixed) and hides *Playing hcp multiplier* and *Max. playing hcp* (sent as `1` and `54`). The tournaments list (`tournaments.component.html`) shows the type in an extra column.

### 5.3 Teams tab

New components in `src/app/tournament/teams/` (lazy loaded from `loadComponent`, same pattern as `TeeTimeComponent`):

* `teams.component` - container, owns the mode like `TeeTimeComponent.setUpMode`:
  * `MODE_PLAYER_NOT_FINALIZED` - non-owner, teams not finalized: message "Teams have not been defined yet".
  * `MODE_PLAYER_FINALIZED` - non-owner, finalized: read-only team list.
  * `MODE_OWNER_DRAFT` - owner, not finalized: full editor.
  * `MODE_OWNER_FINALIZED` - owner, finalized: read-only list with a "Teams are final" note.
* `team-parameters.component` (owner draft): generation mode (Random / By handicap - balanced) and a **Generate** button; **Save**, **Delete teams**, **Finalize**. Finalize asks for confirmation with `ConfirmationDialogComponent` and, when the draft has unsaved changes, saves first, then calls the finalize endpoint; the button is disabled while the validation below reports problems.
* `team-modification.component` (owner draft) - same interaction model as `ModificationComponent` for tee times: click a player, then click another player to **swap**, or click a team header to **move** the selected player into it, or the "new team" / "unassigned" area. Constraints are checked before applying (target team at maximum size for the mode; source team minimum size is **not** enforced during editing so a player can be moved through intermediate states) and shown through `AlertService`.
* `team-preview.component` - read-only list: team number, `nick (WHS)` of every member, team index and the allowance percentages (e.g. `35% / 15%`).

Pure logic in `src/app/tournament/_helpers/teams.ts` (unit tested, no Angular): `generateTeams(players, sizeMode, assignment)`, `modifyTeams(teams, modification)` (swap / move), `validateTeams(teams, players, sizeMode)` returning a list of problems (unassigned players, wrong sizes, empty team), `teamIndex(team)` (allowances applied to WHS, indicative only - the real handicap needs the tee). The allowance table is imported from `texas-scramble.routines.ts` (`TEXAS_SCRAMBLE_ALLOWANCES`) to keep one frontend source of truth.

State in `TournamentNavigationService`: `teams = signal<TournamentTeams | undefined>`, `teamsChecked`, `teamsModification` (mirrors `teeTimeModification`), reset in `init()`. HTTP in `TournamentHttpService`: `getTeams`, `saveTeams`, `finalizeTeams`, `deleteTeams`, `addTeamRoundOnBehalf`, `updateTeamRoundOnBehalf`.

Tab visibility: the Teams tab is shown for every user of a `TEXAS_SCRAMBLE` tournament (non-owners see the not-defined message until finalization). The owner-only Players tab stays owner-only; while the tournament is open and teams are not finalized the Players tab and the Teams tab together are the setup screens.

### 5.4 Results view

New `team-results.component` (lazy loaded via the registry) shows one table: **Place**, **Team** (`player1/player2[/player3]` using nicks, ordering as stored in the team), **Strokes Net**, **Played Rounds**. Medal colours for places 1-3 and the expand / collapse of the played rounds use the same icons and classes as the stroke play table. The expanded part is a team variant of `PlayerResultsComponent` (`team-player-results.component`) with columns No, Course, HCP (team index), Playing HCP, Strokes, Strokes Net (no Tee column, removed on the product owner's request); rounds with `strokes = false` show `x`. It offers the same owner actions while the tournament is open: view round (`/round` page, team format tab from CR-07), **edit** (pencil, opens the on-behalf screen prefilled), delete round, delete result. Sorting follows A4 and is done by the backend; the client applies the same ranking order (`sortTeamResults`) to its own copy so the shared results list can be re-sorted by other tabs.

The shared buttons row keeps *Cancel*, *Add Round*, *Add Rounds on Behalf*, *Close tournament*, *Delete tournament* (owner, open tournament). For Texas Scramble, *Add Round* and *Add Rounds on Behalf* are **disabled with a tooltip until the teams are finalized**, and *Close tournament* likewise.

### 5.5 Add round (existing) and add round on behalf

* **Add Round** (`tournament-rounds.component`): the list comes from the unchanged `GET /rest/TournamentRounds/{id}`; for Texas rows are grouped by team and the button text/dialog shows the team (`player1/player2`) instead of one player. The click calls the existing `addRoundToTournament(round, tournamentId, playerId)` with any member of the team. The backend error `RoundNotApplicableForTournamentException` reason is shown with `AlertService`.
* **Add Rounds on Behalf**: the course selection screen is unchanged (`/courses`, `parent: 'roundOnBehalf'`). The route target comes from the registry: stroke play -> `addRound` (unchanged), Texas -> new `add-team-round.component` (`src/app/tournament/add-team-round/`): select a **team** (finalized teams, drop-down `player1/player2`), one **tee per member** (filtered by the member's sex, 18-hole tees, as the existing form does), enter the 18 team strokes (`x` allowed, auto-tab directive reused, totals as in `add-round`); **putts and penalties are not entered** (not required for a tournament result, which uses strokes only), **Add** posts `TeamRoundDto`. Added rounds are listed under the form (team, strokes, strokes net). In edit mode (from the pencil in the results) the screen loads the round, locks the team, prefilled strokes and tees, and **Save** calls the PUT endpoint.
* `list-rounds` and the round view already show / render the Texas Scramble format (CR-07), so the `view round` action from the results needs no change.

### 5.6 CR-07 adjustment (D1)

`player-selector.component` / `online-round-def`: enable the 2-player option for the Texas Scramble tab (1 team of 2, all players team 1, allowance 35/15); the 1-player option stays disabled; `TEXAS_SCRAMBLE_ALLOWANCES[2]` and `buildTexasTeams` already support it. `online-texas-scramble`, the online preview and `round-view-texas-scramble` need no change (they are driven by the `team` field and the number of team players). Existing specs for the player selector are extended with the 2-player case.

### 5.7 Internationalisation and styling

All new texts use `i18n="@@..."` / `$localize` ids with the prefixes `teams-`, `tourType-`, `teamRes-`, `addTeamRnd-` and are added to the existing message files (same workflow as the other components). Styling reuses existing classes (`golf-background-red`, `highlight`, `golf-red/orange/gold`, `golf-width-210`).

### 5.8 Frontend tests

* `teams.spec.ts` (helpers): generate (random keeps all players, balanced pairs lowest/highest, mixed with odd and even counts, each size mode), swap, move, `validateTeams` problems, `teamIndex`.
* Component specs (Karma/Jasmine, existing `test.helper.ts` patterns): `teams.component` for the four modes (non-owner sees nothing before finalization), finalize flow (confirmation, save-then-finalize, buttons disabled when invalid, controls hidden after finalization), `add-tournament` type/size handling, `team-results.component` (columns, medals, team label), `tournament-results.component` tab set per type, `tournament-rounds.component` team grouping, `add-team-round.component` (validation, post payload, edit mode), `player-selector` 2-player Texas case.
* `MimicBackendTournamentInterceptor` extended with the new endpoints for the mock backend / Cypress.
* Cypress: one scenario - create a Texas Scramble tournament, add players, generate and finalize teams, add a team round on behalf, check the results table.

## 6. Key flows

**Team definition**
1. Owner creates the tournament (type Texas Scramble, team size mode), adds players in the Players tab.
2. Teams tab -> *Generate* (client) -> optional swaps / moves (client) -> *Save* (`PUT`) -> *Finalize* (`POST .../Finalize`).
3. From now on the teams are visible to all players, the backend rejects every team or player change, the round buttons are enabled.

**Adding a round on behalf**
Owner -> *Add Rounds on Behalf* -> course -> team + tees + 18 strokes (putts and penalties are not required and not entered) -> `POST /rest/TournamentRoundOnBehalf/Team/{id}/{teamId}` -> backend creates one round with the same strokes on the scorecards of each member (putts and penalties `0`), calculates the team handicap, creates/updates the team result, marks every member's `player_round.tournament_id` -> results table refreshes.

**Adding an existing round**
Owner -> *Add Round* -> list of applicable team rounds -> confirm -> `POST /rest/TournamentRound/{id}/{playerId}` -> same result processing as above.

## 7. Implementation plan

Each step leaves the application working and releasable.

1. **Refactoring (no behaviour change)** - introduce `TournamentType`, `TournamentTypeHandler`, registry, `StrokePlayTournamentHandler` (move code and tests), `TournamentService` facade. Add the `type` column (default 0) and the DTO field. All existing tests green.
2. **Teams backend** - liquibase-325 (tables), entities, `TournamentTeamService`, endpoints, exceptions, tests.
3. **Teams frontend** - type model/registry, add-tournament form, Teams tab (helpers, components, navigation service state, http), tab set per type.
4. **Rounds and results backend** - `TexasScrambleTournamentHandler`, result/round changes, on-behalf and edit endpoints, notifications, tests.
5. **Rounds and results frontend** - `team-results`, `team-player-results`, add existing round grouping, `add-team-round`, edit flow.
6. **CR-07 adjustment (D1)** - 2-player option in the start round page.
7. **Docs and hygiene** - change log entry (`change-log.component.html`), i18n files, update the project version to **3.25.0** (backend `golf-app/build.gradle` and frontend `package.json` + navbar, using the `update-project-version` skill), Sonar clean.

## 8. Risks and follow-ups

* **Refactoring risk (step 1)**: the stroke play logic is large and covered by `TournamentServiceTest`; moving it must not change behaviour. Mitigation: move code verbatim, move the tests with it, run the full backend test suite before starting step 2.
* **Round merge by instant**: `RoundService.saveRound` merges players by `course + roundDate`. The on-behalf endpoint sets one `roundDate` for all members, but two on-behalf calls in the same millisecond for different teams on the same course could merge into one round; the existing on-behalf flow has the same property and the 4-player limit then rejects the third player. No change proposed.
* **WHS changes between rounds** (`canUpdateHcp`) change the team handicap of rounds added later only; already stored `tournament_round` values are not recalculated (same as stroke play).
* **Follow-up (not in this CR)**: `POST /rest/TournamentRound/{tournamentId}/{playerId}` does not check the tournament owner for stroke play tournaments; the UI shows the button to the owner only. Enforcing it on the backend for stroke play is recommended as a separate change.
* **Follow-up (not in this CR)**: Tee Time support for Texas Scramble tournaments (flights taken from the finalized teams).
