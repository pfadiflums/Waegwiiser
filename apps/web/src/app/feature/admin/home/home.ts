import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../auth';

@Component({
  selector: 'app-admin-home',
  templateUrl: './home.html',
})
export class AdminHome {
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);

  async logout() {
    try {
      await this.auth.logout();
    } finally {
      await this.router.navigateByUrl('/admin/login');
    }
  }
}
