import { getTestRound } from '@/_helpers/test.helper';
import { teeTypes } from '@/_models/tee';
import { Format } from '@/_models/format';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RoundSummaryComponent } from './round-summary.component';
import { ComponentRef } from '@angular/core';

describe('RoundSummaryComponent', () => {
  let component: RoundSummaryComponent;
  let fixture: ComponentFixture<RoundSummaryComponent>;
  let componentRef: ComponentRef<RoundSummaryComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [RoundSummaryComponent]
})
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(RoundSummaryComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
  });

  it('should create', () => {
    componentRef.setInput('round', {course: {name: 'Lisia Polana', par: 72}, roundDate: '10/10/2020',
      matchPlay: false, player: [{nick: 'test', roundDetails: {whs: 10, cr: 68, sr: 133, teeId: 0, teeType: teeTypes.TEE_TYPE_18}}],
      scoreCard: [{hole: 1, stroke: 1, pats: 0}]});

    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should test both nines full', () => {
    componentRef.setInput('round', getTestRound());
    fixture.detectChanges();
    component.round().player[0].roundDetails.ninesFull = 0;
    component.ngOnInit();
    expect(component).toBeTruthy();
  });

  it('should test both first nine full', () => {
    componentRef.setInput('round', getTestRound());
    fixture.detectChanges();
    component.round().player[0].roundDetails.ninesFull = 1;
    component.ngOnInit();
    expect(component).toBeTruthy();
  });

  it('should test both second nine full', () => {
    componentRef.setInput('round', getTestRound());
    fixture.detectChanges();
    component.round().player[0].roundDetails.ninesFull = 2;
    component.ngOnInit();
    expect(component).toBeTruthy();
  });

  it('should show only handicap columns for a texas scramble', () => {
    const round = getTestRound();
    round.format = Format.TEXAS_SCRAMBLE;
    componentRef.setInput('round', round);
    fixture.detectChanges();

    const headers = Array.from(fixture.nativeElement.querySelectorAll('thead th'))
      .map(th => (th as HTMLElement).textContent?.trim());
    expect(headers).toEqual(['Player', 'HCP', 'Course HCP', 'HCP allowance', 'Playing HCP', 'Tee', 'CR', 'SR']);

    // same team players share the playing HCP, the allowances follow the ordered handicaps
    expect(component.texasPlayingHcp[0]).toBe(component.texasPlayingHcp[1]);
    expect(component.texasPlayingHcp[2]).toBe(component.texasPlayingHcp[3]);
    expect([component.texasAllowance[0], component.texasAllowance[1]]).toEqual([35, 15]);
    expect(fixture.nativeElement.querySelectorAll('tbody tr:first-child td, tbody tr:first-child th').length).toBe(8);
  });

  afterAll(() => {
    TestBed.resetTestingModule();
  });
});

