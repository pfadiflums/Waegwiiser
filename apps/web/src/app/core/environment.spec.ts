import { Route } from '@angular/router';
import { environment as development } from '../../environments/environment.development';
import { environment as production } from '../../environments/environment';
import { routes } from '../app.routes';
import { StufeDetailComponent } from '../feature/public/stufe-detail/stufe-detail';

function find(list: Route[], path: string): Route | undefined {
  for (const route of list) {
    const match = route.path === path ? route : find(route.children ?? [], path);
    if (match) return match;
  }
  return undefined;
}

describe('environment.stufenSource', () => {
  it('stays static in the production config until the API goes live', () => {
    expect(production.production).toBeTrue();
    expect(production.stufenSource).toBe('static');
  });

  it('uses the API in development', () => {
    expect(development.stufenSource).toBe('api');
  });

  it('serves the static Stufe page with the production config', async () => {
    // Karma builds with environment.ts, i.e. the production values.
    const route = find(routes, 'stufe/:slug');
    expect(await route?.loadComponent?.()).toBe(StufeDetailComponent);
  });
});
