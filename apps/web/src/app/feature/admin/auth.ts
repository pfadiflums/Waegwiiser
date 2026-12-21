import { inject, Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { API_CLIENT, Me } from '../../core/api/client';

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly api = inject(API_CLIENT);
  readonly user = signal<Me | null>(null);

  /** Asks the API who is logged in. Throws if the API is unreachable. */
  async loadUser(): Promise<Me | null> {
    const res = await this.api.api.me.$get();
    const user = res.status === 200 ? await res.json() : null;
    this.user.set(user);
    return user;
  }

  /** Leaves the page for the MiData login; MiData sends the browser back to /admin. */
  async startLogin(): Promise<void> {
    const res = await this.api.api.login.$post();
    if (res.status !== 200) {
      throw new Error(res.status === 503 ? 'login_unavailable' : 'unreachable');
    }
    window.location.assign((await res.json()).url);
  }

  /**
   * Local development only: Better Auth's dev login endpoint is not part of the contract.
   * Without an e-mail the API logs in the dev admin.
   */
  async devLogin(email?: string): Promise<void> {
    const res = await fetch(`${environment.apiUrl}/api/auth/dev/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(email ? { email } : {}),
    });
    if (!res.ok) throw new Error(`Dev login failed: ${res.status}`);
  }

  async logout(): Promise<void> {
    await this.api.api.logout.$post();
    this.user.set(null);
  }
}
