import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CycleHttpService } from './cycleHttp.service';

describe('CycleHttpService', () => {

  let service: CycleHttpService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CycleHttpService, provideHttpClient(withXhr()), provideHttpClientTesting()],
    });
    service = TestBed.inject(CycleHttpService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('should read PZG data through the backend', () => {
    const received: unknown[] = [];
    service.getEagleStbResults(12345, 7).subscribe((data) => received.push(data));
    service.getStrokePlay(12345).subscribe((data) => received.push(data));
    service.getEagleTournament(12345).subscribe((data) => received.push(data));

    httpMock.expectOne('rest/PzgLivescore/12345?format=stb_netto&classification=7').flush('stableford');
    httpMock.expectOne('rest/PzgLivescore/12345?format=sp_brutto&classification=0').flush('stroke play');
    httpMock.expectOne('rest/PzgTournament/12345').flush('tournament');

    expect(received).toEqual(['stableford', 'stroke play', 'tournament']);
  });

  it('should load at most six score cards at a time and keep their order', () => {
    const playerNos = Array.from({ length: 20 }, (_, i) => i + 1);
    let result: unknown[] | undefined;
    service.getScoreCards(playerNos).subscribe((scoreCards) => (result = scoreCards));

    let answered = 0;
    while (answered < playerNos.length) {
      const pending = httpMock.match((req) => req.url.startsWith('rest/PzgScorecard/'));
      expect(pending.length).toBeLessThanOrEqual(6);
      // the last request is answered first
      pending.reverse().forEach((request) => request.flush({ player: +request.request.url.split('/').pop() }));
      answered += pending.length;
    }

    expect(result).toEqual(playerNos.map((player) => ({ player })));
  });
});
