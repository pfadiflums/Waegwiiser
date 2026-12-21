import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from '../auth';
import { ConfirmDialogComponent } from '../ui/confirm';
import { Toasts, ToastsComponent } from '../ui/toasts';

@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ToastsComponent, ConfirmDialogComponent],
  templateUrl: './shell.html',
})
export class AdminShell {
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly isAdmin = computed(() => this.auth.user()?.role === 'admin');
  protected readonly busy = signal(false);

  async logout() {
    await this.toasts.save(this.busy, () => this.auth.logout());
    await this.router.navigateByUrl('/admin/login');
  }
}
