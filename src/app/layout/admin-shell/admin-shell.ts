import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  tablerBox,
  tablerCalendar,
  tablerCalendarEvent,
  tablerCampfire,
  tablerCompass,
  tablerCreditCard,
  tablerDashboard,
  tablerDotsVertical,
  tablerHeart,
  tablerLogout,
  tablerPhoto,
  tablerStack2,
  tablerUsers,
  tablerUsersGroup,
} from '@ng-icons/tabler-icons';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmIconImports } from '@spartan-ng/helm/icon';
import { HlmSidebarImports } from '@spartan-ng/helm/sidebar';
import { AuthStore } from '../../core/store/auth.store';

@Component({
  selector: 'app-admin-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NgIcon,
    HlmSidebarImports,
    HlmIconImports,
    HlmButtonImports,
    HlmDropdownMenuImports,
    HlmAvatarImports,
  ],
  providers: [
    provideIcons({
      tablerCampfire,
      tablerDashboard,
      tablerStack2,
      tablerCalendar,
      tablerUsers,
      tablerCalendarEvent,
      tablerUsersGroup,
      tablerHeart,
      tablerCompass,
      tablerBox,
      tablerPhoto,
      tablerDotsVertical,
      tablerCreditCard,
      tablerLogout,
    }),
  ],
  encapsulation: ViewEncapsulation.None,
  styles: [
    `
      [hlmSidebarWrapper] {
        --sidebar-width: calc(var(--spacing) * 64);
        --header-height: calc(var(--spacing) * 12 + 1px);
      }
    `,
  ],
  templateUrl: './admin-shell.html',
})
export class AdminShell {
  protected readonly authStore = inject(AuthStore);

  private readonly router = inject(Router);
  private readonly activatedRoute = inject(ActivatedRoute);

  protected readonly pageTitle = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      startWith(null),
      map(() => {
        let route = this.activatedRoute;
        while (route.firstChild) route = route.firstChild;
        return route.snapshot.title ?? 'Dashboard';
      }),
    ),
    { initialValue: 'Dashboard' },
  );

  protected readonly navMain = [
    { title: 'Dashboard', route: '/admin', icon: 'tablerDashboard', exact: true },
  ];

  protected readonly bereiche = [
    { name: 'Übungen', route: '/admin/uebungen', icon: 'tablerCalendar' },
    { name: 'Fotos', route: '/admin/fotos', icon: 'tablerPhoto' },
    { name: 'Stufen', route: '/admin/stufen', icon: 'tablerStack2' },
  ];

  protected readonly userInitials = computed(() => {
    const user = this.authStore.user();
    return (user?.pfadiName ?? user?.email ?? '?').slice(0, 2).toUpperCase();
  });

  protected readonly displayName = computed(() => {
    const user = this.authStore.user();
    return user?.pfadiName ?? user?.email?.split('@')[0] ?? '—';
  });

  logout(): void {
    this.authStore.logout();
  }
}
