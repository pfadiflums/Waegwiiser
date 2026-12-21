import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { API_CLIENT } from '../../../core/api/client';
import { AdminStufe, AdminUser, ApiError, ok } from '../api';
import { Auth } from '../auth';
import { Confirm } from '../ui/confirm';
import { Toasts } from '../ui/toasts';

@Component({
  selector: 'app-admin-users',
  templateUrl: './users.html',
})
export class Users implements OnInit {
  private readonly api = inject(API_CLIENT).api.admin;
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);
  private readonly auth = inject(Auth);
  protected readonly myId = computed(() => this.auth.user()?.id);

  protected readonly users = signal<AdminUser[] | null>(null);
  protected readonly stufen = signal<AdminStufe[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** Unsaved Stufen per user id. */
  protected readonly drafts = signal<Record<string, string[]>>({});

  async ngOnInit() {
    try {
      const [users, stufen] = await Promise.all([
        ok(this.api.users.$get()),
        ok(this.api.stufen.$get()),
      ]);
      this.users.set(users);
      this.stufen.set(stufen);
    } catch (err) {
      this.loadError.set(
        err instanceof ApiError ? err.message : 'Die Benutzer konnten nicht geladen werden.',
      );
    }
  }

  protected stufenOf(user: AdminUser) {
    return this.drafts()[user.id] ?? user.stufen;
  }

  protected changed(user: AdminUser) {
    const draft = this.drafts()[user.id];
    return !!draft && [...draft].sort().join() !== [...user.stufen].sort().join();
  }

  protected toggle(user: AdminUser, slug: string, on: boolean) {
    const current = this.stufenOf(user).filter((s) => s !== slug);
    this.drafts.update((d) => ({ ...d, [user.id]: on ? [...current, slug] : current }));
  }

  protected stufeName(slug: string) {
    return this.stufen().find((s) => s.slug === slug)?.name ?? slug;
  }

  async saveStufen(user: AdminUser) {
    const updated = await this.toasts.save(
      this.busy,
      () =>
        ok(
          this.api.users[':id'].stufen.$put({
            param: { id: user.id },
            json: { stufen: this.stufenOf(user) },
          }),
        ),
      `Stufen von ${user.name} gespeichert.`,
    );
    if (updated) {
      this.replace(updated);
      this.drafts.update((drafts) => {
        const rest = { ...drafts };
        delete rest[user.id];
        return rest;
      });
    }
  }

  async invite(event: SubmitEvent) {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const created = await this.toasts.save(
      this.busy,
      () =>
        ok(
          this.api.users.$post({
            json: {
              midataId: String(data.get('midataId')).trim(),
              email: String(data.get('email')).trim(),
              name: String(data.get('name')).trim(),
              admin: data.get('admin') === 'on',
              stufen: data.getAll('stufen').map(String),
            },
          }),
        ),
      'Einladung gespeichert. Die Person kann sich jetzt mit MiData einloggen.',
    );
    if (created) {
      this.users.update((list) =>
        [...(list ?? []), created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      form.reset();
    }
  }

  async revoke(user: AdminUser) {
    const yes = await this.confirm.ask(
      `Zugang für ${user.name} entziehen?`,
      'Die Person wird sofort abgemeldet und kann sich nicht mehr einloggen. Du kannst sie später wieder einladen.',
      'Zugang entziehen',
    );
    if (!yes) return;
    const done = await this.toasts.save(
      this.busy,
      async () => {
        await ok(this.api.users[':id'].$delete({ param: { id: user.id } }));
        return true;
      },
      `${user.name} hat keinen Zugang mehr.`,
    );
    if (done) this.users.update((list) => list?.filter((u) => u.id !== user.id) ?? null);
  }

  private replace(updated: AdminUser) {
    this.users.update((list) => list?.map((u) => (u.id === updated.id ? updated : u)) ?? null);
  }
}
