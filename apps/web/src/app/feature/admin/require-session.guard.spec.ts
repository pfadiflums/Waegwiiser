import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { API_CLIENT, Me } from '../../core/api/client';
import { Auth } from './auth';
import { requireSession } from './require-session.guard';

describe('requireSession', () => {
  let get: jasmine.Spy;

  beforeEach(() => {
    get = jasmine.createSpy('GET');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: API_CLIENT, useValue: { api: { me: { $get: get } } } },
      ],
    });
  });

  const run = () =>
    TestBed.runInInjectionContext(() =>
      requireSession({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    ) as Promise<boolean | UrlTree>;
  const url = (result: boolean | UrlTree) => TestBed.inject(Router).serializeUrl(result as UrlTree);

  it('lets a logged-in user through and stores the user', async () => {
    const me: Me = {
      id: '1',
      name: 'Fuchs',
      email: 'fuchs@example.ch',
      role: 'leader',
      stufen: [{ slug: 'woelfe', name: 'Wolfsstufe' }],
    };
    get.and.resolveTo(Response.json(me));
    expect(await run()).toBeTrue();
    expect(get).toHaveBeenCalled();
    expect(TestBed.inject(Auth).user()).toEqual(me);
  });

  it('sends the browser to the login page without a session', async () => {
    get.and.resolveTo(
      Response.json({ error: { code: 'unauthorized', message: '' } }, { status: 401 }),
    );
    expect(url(await run())).toBe('/admin/login');
    expect(TestBed.inject(Auth).user()).toBeNull();
  });

  it('shows the unreachable message when the API is down', async () => {
    get.and.rejectWith(new TypeError('Failed to fetch'));
    expect(url(await run())).toBe('/admin/login?error=unreachable');
  });
});
