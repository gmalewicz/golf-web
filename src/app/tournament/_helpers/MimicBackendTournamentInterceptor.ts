import { HttpHandler, HttpHeaderResponse, HttpInterceptor, HttpProgressEvent, HttpRequest, HttpResponse, HttpSentEvent, HttpUserEvent } from '@angular/common/http';
import { Observable } from 'rxjs';

export class MimicBackendTournamentInterceptor implements HttpInterceptor{

  

  intercept(req: HttpRequest<unknown>, next: HttpHandler):
    Observable<HttpSentEvent | HttpHeaderResponse | HttpProgressEvent | HttpResponse<unknown> | HttpUserEvent<unknown>> {
    
    if (req.url.endsWith('rest/Tournament/0') && (req.method === 'GET')) {
      return new Observable(observer => {
        observer.next(new HttpResponse<Array<unknown>>({body:

          [
            {id: 1, name: 'Elkner Cup', startDate: '2020/06/10', endDate: '2020/06/15', bestRounds: 0,
              player: {id: 1, nick: 'Greg', whs: 28.7, role: 0, captcha: null}},
            {id: 2, name: 'Gosia vs Greg', startDate: '2020/06/26', endDate: '2020/06/29', bestRounds: 0,
              player: {id: 1, nick: 'Greg', whs: 28.7, role: 0, captcha: null}},
            {id: 3, name: 'Gosia vs Greg 2', startDate: '2020/07/04', endDate: '2020/07/11', bestRounds: 0,
              player: {id: 1, nick: 'Greg', whs: 28.7, role: 0, captcha: null}},
            {id: 4, name: 'North Cup', startDate: '2020/07/17', endDate: '2020/07/20', bestRounds: 0,
              player: {id: 1, nick: 'Greg', whs: 28.7, role: 0, captcha: null}},
            {id: 5, name: 'Gosia vs Greg 3', startDate: '2020/08/21', endDate: '2020/09/03', bestRounds: 0,
              player: {id: 1, nick: 'Greg', whs: 28.7, role: 0, captcha: null}},
            {id: 6, name: 'Turniej Mikołajkowy 2020', startDate: '2020/12/06', endDate: '2020/12/07', bestRounds: 0,
              player: {id: 11, nick: 'Gosia', whs: 35, role: 1, captcha: null}},
            {id: 7, name: 'Turniej Mikołajkowy 2020', startDate: '2020/12/06', endDate: '2020/12/07', bestRounds: 0,
              player: {id: 11, nick: 'Gosia', whs: 35, role: 1, captcha: null}},
            {id: 8, name: 'Turniej Mikołajkowy 2020', startDate: '2020/12/06', endDate: '2020/12/07', bestRounds: 0,
              player: {id: 11, nick: 'Gosia', whs: 35, role: 1, captcha: null}},
            {id: 9, name: 'Turniej Mikołajkowy 2020', startDate: '2020/12/06', endDate: '2020/12/07', bestRounds: 0,
              player: {id: 11, nick: 'Gosia', whs: 35, role: 1, captcha: null}},
            {id: 10, name: 'Turniej Mikołajkowy 2020', startDate: '2020/12/06', endDate: '2020/12/07', bestRounds: 0,
              player: {id: 11, nick: 'Gosia', whs: 35, role: 1, captcha: null}}
          ]

        , status: 200}));
        observer.complete();
      });
    } else if (req.url.startsWith('rest/Tournament/Teams/') && req.method === 'GET') {
      return new Observable(observer => {
        observer.next(new HttpResponse<unknown>({body:
          {finalized: false, teamSizeMode: 1, teams: [
            {id: 1, teamNumber: 1, players: [{playerId: 1, nick: 'Greg'}, {playerId: 2, nick: 'Gosia'}]}
          ]}
        , status: 200}));
        observer.complete();
      });
    } else if (req.url.startsWith('rest/TournamentRoundOnBehalf/Team/') && (req.method === 'POST' || req.method === 'PUT')) {
      return new Observable(observer => {
        observer.next(new HttpResponse<unknown>({body:
          {id: 1, courseName: 'Test course', scrDiff: 0, stbGross: 0, stbNet: 0, strokesBrutto: 90, strokesNetto: 83,
           strokes: true, roundId: 1, playingHcp: 7, hcp: 6.5, courseHcp: 7, tee: 'yellow',
           // per player details of a Four Ball Stroke Play round, empty for the other types
           players: [
             {playerId: 1, position: 1, tee: 'yellow', whs: 10, courseHcp: 11, playingHcp: 9},
             {playerId: 2, position: 2, tee: 'red', whs: 20, courseHcp: 22, playingHcp: 19}
           ]}
        , status: 200}));
        observer.complete();
      });
    } else if (req.url.startsWith('rest')) {
        return new Observable (observer => {
          observer.next(new HttpResponse<Array<unknown>>({body:
            []
          , status: 200}));
          observer.complete();
        });
    }
    // pass through other requests
    return next.handle(req);
  }
}
