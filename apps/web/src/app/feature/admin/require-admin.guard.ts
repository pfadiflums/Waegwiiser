import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from './auth';

/** Hides admin-only pages from leaders. Cosmetic: the API checks every request itself. */
export const requireAdmin: CanActivateFn = () =>
  inject(Auth).user()?.role === 'admin' || inject(Router).parseUrl('/admin/stufen');
