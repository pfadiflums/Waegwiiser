import { Routes } from '@angular/router';
import { loadAdminStyles } from './load-admin-styles.guard';
import { requireSession } from './require-session.guard';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    canActivate: [loadAdminStyles],
    children: [
      {
        path: 'login',
        title: 'Login',
        loadComponent: () => import('./login/login').then((m) => m.Login),
      },
      {
        path: '',
        pathMatch: 'full',
        title: 'Admin',
        canActivate: [requireSession],
        loadComponent: () => import('./home/home').then((m) => m.AdminHome),
      },
      { path: '**', redirectTo: '' },
    ],
  },
];
