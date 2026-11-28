import { Component, LOCALE_ID, OnInit, inject, ChangeDetectionStrategy, computed } from '@angular/core';
import { Player } from '@/_models';
import { AuthenticationService, AlertService, ThemeService } from '@/_services';
import { Router, RouterLink } from '@angular/router';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { CanDirective } from '@/_helpers/directives/CanDirective';


@Component({
    selector: 'app-navigation',
    templateUrl: './navigation.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [ReactiveFormsModule, FormsModule, RouterLink, CanDirective]
})
export class NavigationComponent implements OnInit {
  private readonly authenticationService = inject(AuthenticationService);
  private readonly router = inject(Router);
  private readonly alertService = inject(AlertService);
  readonly theme = inject(ThemeService);
  readonly themeLabel = computed(() => {
    switch (this.theme.mode()) {
      case 'light': return $localize`:@@nav-themeLight:Theme: light (click to change)`;
      case 'dark': return $localize`:@@nav-themeDark:Theme: dark (click to change)`;
      default: return $localize`:@@nav-themeSystem:Theme: follow system (click to change)`;
    }
  });
  activeLocale = inject(LOCALE_ID);


  display: boolean;
  currentPlayer: Player;

  locales = [
    { code: 'en-US', name: 'English', short: 'EN' },
    { code: 'pl', name: 'Polski', short: 'PL' },
  ];

  ngOnInit(): void {
    this.display = false;
    this.authenticationService.currentPlayer.subscribe(x => this.currentPlayer = x);
  }

  logout(): void {
    this.authenticationService.logout();
    this.alertService.success($localize`:@@nav-logoutSuccess:Your have been logged out`, true);
    this.router.navigate(['']).catch(error => console.log(error));
    this.display = false;
  }

  onClick() {
    this.display = !this.display;
  }

  onChange() {
    globalThis.location.href = `/${this.activeLocale}`;
  }
}
