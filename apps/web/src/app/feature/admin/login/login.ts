import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { STUFEN } from '../../../shared/data/stufen';
import { Auth } from '../auth';

/** The users the API seeds for the dev login (seedDevUsers in apps/api/src/users.ts). */
const DEV_USERS = [
  { email: '', label: 'Dev-Admin' },
  ...STUFEN.map((s) => ({ email: `dev-${s.slug}@localhost`, label: `Leitung ${s.name}` })),
];

const MESSAGES: Record<string, string> = {
  signup_disabled: 'Du bist noch nicht freigeschaltet. Melde dich bei der Abteilungsleitung.',
  account_not_linked: 'Du bist noch nicht freigeschaltet. Melde dich bei der Abteilungsleitung.',
  unreachable: 'Der Server ist gerade nicht erreichbar. Versuche es später nochmals.',
  login_unavailable: 'Der MiData-Login ist noch nicht eingerichtet.',
};
const FALLBACK = 'Das Einloggen hat nicht geklappt. Versuche es nochmals.';

@Component({
  selector: 'app-admin-login',
  imports: [RouterLink],
  templateUrl: './login.html',
})
export class Login {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  /** `?error=` from the MiData callback or the guard. */
  readonly error = input<string>();
  readonly devLogin = environment.devLogin;
  readonly devUsers = DEV_USERS;
  readonly devUser = signal('');
  readonly busy = signal(false);
  private readonly failure = signal<string | null>(null);

  readonly message = computed(() => {
    const code = this.failure() ?? this.error();
    return code ? (MESSAGES[code] ?? FALLBACK) : null;
  });

  async login() {
    await this.run(() => this.auth.startLogin());
  }

  async loginDev() {
    await this.run(async () => {
      await this.auth.devLogin(this.devUser() || undefined);
      await this.router.navigateByUrl('/admin');
    });
  }

  private async run(action: () => Promise<void>) {
    this.busy.set(true);
    this.failure.set(null);
    try {
      await action();
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      this.failure.set(code in MESSAGES ? code : 'unreachable');
      this.busy.set(false);
    }
  }
}
