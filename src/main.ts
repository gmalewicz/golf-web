import { enableProdMode, importProvidersFrom, provideZoneChangeDetection } from '@angular/core';
import { environment } from './environments/environment';
import { AppComponent } from './app/app.component';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatInputModule } from '@angular/material/input';
import { RecaptchaModule, RecaptchaFormsModule } from 'ng-recaptcha';
import { MatDialogModule } from '@angular/material/dialog';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { routing } from './app/app.routing';
import { BrowserModule, bootstrapApplication } from '@angular/platform-browser';
import { RoundsNavigationService } from './app/rounds/roundsNavigation.service';
import { provideCharts, withDefaultRegisterables, BaseChartDirective } from 'ng2-charts';
import { PlayerDataInterceptor } from './app/_helpers/playerData.interceptor';
import { SessionRecoveryInterceptor } from './app/_helpers/session.interceptor';
import { RateLimitRetryInterceptor } from './app/_helpers/rateLimitRetry.interceptor';
import { ErrorInterceptor } from '@/_helpers';
import { HTTP_INTERCEPTORS, withInterceptorsFromDi, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpService } from '@/_services';
import { PreloadAllModules, provideRouter, withPreloading } from '@angular/router';

if (environment.production) {
  enableProdMode();
}

bootstrapApplication(AppComponent, {
  providers: [
      provideZoneChangeDetection(),importProvidersFrom(BrowserModule, BaseChartDirective, FontAwesomeModule, FormsModule, ReactiveFormsModule, MatDialogModule, RecaptchaModule, RecaptchaFormsModule, MatInputModule, MatCheckboxModule, MatButtonModule, MatSelectModule),
      HttpService,
      { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true },
      { provide: HTTP_INTERCEPTORS, useClass: SessionRecoveryInterceptor, multi: true },
      { provide: HTTP_INTERCEPTORS, useClass: PlayerDataInterceptor, multi: true },
      { provide: HTTP_INTERCEPTORS, useClass: RateLimitRetryInterceptor, multi: true },
      provideCharts(withDefaultRegisterables()),
      RoundsNavigationService,
      provideHttpClient(withXhr(), withInterceptorsFromDi()),
      provideRouter(routing, withPreloading(PreloadAllModules)),
  ]
}).catch((err: unknown) => console.error(err)); // NOSONAR - top-level await is not supported in esbuild target environments for this project
