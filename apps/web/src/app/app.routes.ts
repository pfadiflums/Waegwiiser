import { Routes } from '@angular/router';
import { environment } from '../environments/environment';

export const routes: Routes = [
  {
    path: 'admin',
    loadChildren: () => import('./feature/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  {
    path: '',
    loadComponent: () => import('./layout/public-layout/public-layout').then((m) => m.PublicLayout),
    children: [
      {
        path: '',
        redirectTo: 'home',
        pathMatch: 'full',
      },
      {
        path: 'home',
        title: 'Home',
        loadComponent: () => import('./feature/public/home/home').then((m) => m.Home),
      },
      {
        path: 'stufe/:slug',
        // 'static' (production until phase 6): placeholder text, no API call. The API variant
        // is its own chunk, so the static page and the initial bundle stay as they were.
        loadComponent: () =>
          environment.stufenSource === 'api'
            ? import('./feature/public/stufe-detail/api/api-stufe-detail').then(
                (m) => m.ApiStufeDetailComponent,
              )
            : import('./feature/public/stufe-detail/stufe-detail').then(
                (m) => m.StufeDetailComponent,
              ),
      },
      {
        path: 'abteilung',
        children: [
          {
            path: '',
            redirectTo: 'abteilungsleitung',
            pathMatch: 'full',
          },
          {
            path: 'abteilungsleitung',
            title: 'Abteilungsleitung',
            loadComponent: () =>
              import('./feature/public/abteilungsleitung/abteilungsleitung').then(
                (m) => m.AbteilungsleitungComponent,
              ),
          },
          {
            path: 'abteilungskomitee',
            title: 'Abteilungskomitee',
            loadComponent: () =>
              import('./feature/public/abteilungskomitee/abteilungskomitee').then(
                (m) => m.AbteilungskomiteeComponent,
              ),
          },
          {
            path: 'altpfader',
            title: 'Altpfader',
            loadComponent: () =>
              import('./feature/public/altpfader/altpfader').then((m) => m.AltpfaderComponent),
          },
        ],
      },
      {
        path: 'pfadihaus',
        title: 'Pfadihaus',
        loadComponent: () =>
          import('./feature/public/pfadihaus/pfadihaus').then((m) => m.PfadihausComponent),
      },
      {
        path: 'impressum',
        title: 'Impressum',
        loadComponent: () =>
          import('./feature/public/impressum/impressum').then((m) => m.ImpressumComponent),
      },
      {
        path: 'datenschutz',
        title: 'Datenschutz',
        loadComponent: () =>
          import('./feature/public/datenschutz/datenschutz').then((m) => m.DatenschutzComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
