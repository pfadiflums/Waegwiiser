import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { Auth } from './auth';
import { requireAdmin } from './require-admin.guard';

describe('requireAdmin', () => {
  const run = (role: 'admin' | 'leader') => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Auth, useValue: { user: signal({ role }) } }],
    });
    return TestBed.runInInjectionContext(() => requireAdmin({} as never, {} as never));
  };

  it('lets admins through', () => {
    expect(run('admin')).toBeTrue();
  });

  it('sends leaders to their Stufen', () => {
    const result = run('leader') as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/admin/stufen');
  });
});
