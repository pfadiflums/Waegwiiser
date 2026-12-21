import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from './auth';

/** Lets the route through only with a valid session (checked by the API on every navigation). */
export const requireSession: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);
  try {
    return (await auth.loadUser()) ? true : router.createUrlTree(['/admin/login']);
  } catch {
    return router.createUrlTree(['/admin/login'], { queryParams: { error: 'unreachable' } });
  }
};
