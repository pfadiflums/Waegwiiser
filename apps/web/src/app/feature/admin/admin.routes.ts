import { Routes } from '@angular/router';
import { loadAdminStyles } from './load-admin-styles.guard';
import { requireAdmin } from './require-admin.guard';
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
        canActivate: [requireSession],
        // Re-check the session with the API on every navigation inside the admin area.
        runGuardsAndResolvers: 'always',
        loadComponent: () => import('./shell/shell').then((m) => m.AdminShell),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'stufen' },
          {
            path: 'stufen',
            title: 'Stufen',
            loadComponent: () => import('./stufen/stufen-list').then((m) => m.StufenList),
          },
          {
            path: 'stufen/:slug',
            title: 'Stufe bearbeiten',
            loadComponent: () => import('./stufen/stufe-edit').then((m) => m.StufeEdit),
          },
          {
            path: 'stufen/:slug/uebungen',
            title: 'Übungen',
            loadComponent: () => import('./uebungen/uebungen-list').then((m) => m.UebungenList),
          },
          {
            path: 'stufen/:slug/uebungen/serie',
            title: 'Serie erstellen',
            loadComponent: () => import('./uebungen/series').then((m) => m.SeriesWizard),
          },
          {
            path: 'stufen/:slug/uebungen/neu',
            title: 'Neue Übung',
            loadComponent: () => import('./uebungen/uebung-edit').then((m) => m.UebungEdit),
          },
          {
            path: 'stufen/:slug/uebungen/:id',
            title: 'Übung bearbeiten',
            loadComponent: () => import('./uebungen/uebung-edit').then((m) => m.UebungEdit),
          },
          {
            path: 'benutzer',
            title: 'Benutzer',
            canActivate: [requireAdmin],
            loadComponent: () => import('./users/users').then((m) => m.Users),
          },
        ],
      },
      { path: '**', redirectTo: '' },
    ],
  },
];
