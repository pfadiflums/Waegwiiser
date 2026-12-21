import { inject, Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { API_CLIENT, Me } from '../../core/api/client';

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly api = inject(API_CLIENT);
  readonly user = signal<Me | null>(null);

  /** Asks the API who is logged in. Throws if the API is unreachable. */
  async loadUser(): Promise<Me | null> {
    const { data } = await this.api.GET('/api/me');
    this.user.set(data ?? null);
    return data ?? null;
  }

  /** Leaves the page for the MiData login; MiData sends the browser back to /admin. */
  async startLogin(): Promise<void> {
    const { data, response } = await this.api.POST('/api/login');
    if (!data) throw new Error(response.status === 503 ? 'login_unavailable' : 'unreachable');
    window.location.assign(data.url);
  }

  /** Local development only: Better Auth's dev login endpoint is not part of the contract. */
  async devLogin(): Promise<void> {
    const res = await fetch(`${environment.apiUrl}/api/auth/dev/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    if (!res.ok) throw new Error(`Dev login failed: ${res.status}`);
  }

  async logout(): Promise<void> {
    await this.api.POST('/api/logout');
    this.user.set(null);
  }
}
