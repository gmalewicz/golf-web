import { routing } from '@/app.routing';
import { MimicBackendAppInterceptor } from '@/_helpers/MimicBackendAppInterceptor';
import { authenticationServiceStub, rateLimited } from '@/_helpers/test.helper';
import { Course } from '@/_models/course';
import { Courses } from '@/_models/courses';
import { AuthenticationService } from '@/_services/authentication.service';
import { HttpService } from '@/_services/http.service';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { ComponentFixture, fakeAsync, TestBed } from '@angular/core/testing';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';

import { ListCoursesComponent } from './list-courses.component';
import { provideRouter, withPreloading, PreloadAllModules } from '@angular/router';
import { ComponentRef } from '@angular/core';

describe('ListCoursesComponent', () => {
  let component: ListCoursesComponent;
  let fixture: ComponentFixture<ListCoursesComponent>;
  let componentRef: ComponentRef<ListCoursesComponent>;

  const course: Course = {id: 1, name: 'Lisia Polana', par: 72, holeNbr: 18};

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [
        FontAwesomeModule,
        ListCoursesComponent,
    ],
    providers: [HttpService,
        { provide: HTTP_INTERCEPTORS, useClass: MimicBackendAppInterceptor, multi: true },
        { provide: AuthenticationService, useValue: authenticationServiceStub },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideRouter(routing, withPreloading(PreloadAllModules))]
})
    .compileComponents();
  });

  it('should delete from favourites', fakeAsync(() => {

    fixture = TestBed.createComponent(ListCoursesComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef

    componentRef.setInput('data', {parent: 'courses'});
    componentRef.setInput('courses', {favourites: [course]});
    componentRef.setInput('selectedTab', 0);

    fixture.detectChanges();

    let emitted: Courses | undefined;
    component.coursesChange.subscribe(c => emitted = c);
    component.onClickFavourite(course);

    expect(emitted?.favourites).toHaveSize(0);
  }));

  it('should add to favourites', fakeAsync(() => {

    fixture = TestBed.createComponent(ListCoursesComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef

    componentRef.setInput('data', {parent: 'courses'});
    componentRef.setInput('courses', {favourites: [course]});
    componentRef.setInput('selectedTab', 1);

    fixture.detectChanges();

    let emitted: Courses | undefined;
    component.coursesChange.subscribe(c => emitted = c);
    component.onClickFavourite({id: 2, name: 'Lisia Polana', par: 72, holeNbr: 18});

    expect(emitted?.favourites).toHaveSize(2);
  }));

  [{tab: 0, load: 'getFavouriteCourses'}, {tab: 2, load: 'getCourses'}].forEach(({tab, load}) => {
    it(`should clear the progress when ${load} fails`, () => {
      const loadCourses = spyOn(TestBed.inject(HttpService), load as 'getCourses').and.returnValue(rateLimited());
      fixture = TestBed.createComponent(ListCoursesComponent);
      fixture.componentRef.setInput('data', {parent: 'courses'});
      fixture.componentRef.setInput('courses', {});
      fixture.componentRef.setInput('selectedTab', tab);
      fixture.detectChanges();

      expect(loadCourses).toHaveBeenCalled();
      expect(fixture.componentInstance.dispProgress()).toBeFalse();
    });
  });

  [{tab: 0, change: 'deleteFromFavourites'}, {tab: 1, change: 'addToFavouriteCourses'}].forEach(({tab, change}) => {
    it(`should clear loading when ${change} fails`, () => {
      const changeFavourites = spyOn(TestBed.inject(HttpService), change as 'addToFavouriteCourses').and.returnValue(rateLimited());
      fixture = TestBed.createComponent(ListCoursesComponent);
      fixture.componentRef.setInput('data', {parent: 'courses'});
      fixture.componentRef.setInput('courses', {favourites: [course]});
      fixture.componentRef.setInput('selectedTab', tab);
      fixture.detectChanges();

      fixture.componentInstance.onClickFavourite(tab === 0 ? course : {...course, id: 2});
      expect(changeFavourites).toHaveBeenCalled();
      expect(fixture.componentInstance.loadingFav()).toBeFalse();
    });
  });

  it('should search for all courses', fakeAsync(() => {

    fixture = TestBed.createComponent(ListCoursesComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef

    componentRef.setInput('data', {parent: 'courses'});
    componentRef.setInput('courses', {favourites: [course]});
    componentRef.setInput('selectedTab', 2);

    let emitted: Courses | undefined;
    component.coursesChange.subscribe(c => emitted = c);

    fixture.detectChanges();

    expect(emitted?.all).toHaveSize(1);
  }));

  afterAll(() => {
    TestBed.resetTestingModule();
  });

});
