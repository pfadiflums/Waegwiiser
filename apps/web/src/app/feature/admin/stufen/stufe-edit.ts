import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { API_CLIENT } from '../../../core/api/client';
import { AdminLeiter, AdminStufeDetail, ApiError, ok } from '../api';
import { Avatar } from '../ui/avatar';
import { Confirm } from '../ui/confirm';
import { PHOTO_ACCEPT, prepareUpload } from '../ui/photo';
import { Toasts } from '../ui/toasts';

export const DESCRIPTION_MAX = 2000;
export const NAME_MAX = 40;
/** Suggestions only: the role is free text (max. 40 characters). */
export const ROLE_SUGGESTIONS = ['Stufenleitung', 'Leitung', 'Hilfsleitung'];

@Component({
  selector: 'app-admin-stufe-edit',
  imports: [RouterLink, Avatar],
  templateUrl: './stufe-edit.html',
})
export class StufeEdit {
  private readonly api = inject(API_CLIENT).api.admin;
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);

  /** Set per load: the router reuses this component when only :slug changes. */
  private readonly slug = signal('');

  protected readonly stufe = signal<AdminStufeDetail | null>(null);
  protected readonly loadError = signal<string | null>(null);
  /** One flag for the page: every button is disabled while something is being saved. */
  protected readonly busy = signal(false);

  protected readonly description = signal('');
  protected readonly descriptionChanged = computed(
    () => this.description() !== (this.stufe()?.description ?? ''),
  );

  protected readonly editing = signal<number | null>(null);
  protected readonly draftName = signal('');
  protected readonly draftRole = signal('');
  protected readonly newName = signal('');
  protected readonly newRole = signal('');
  /** Local preview of a photo while it uploads. */
  protected readonly preview = signal<{ id: number; url: string } | null>(null);

  protected readonly limits = { description: DESCRIPTION_MAX, name: NAME_MAX };
  protected readonly roles = ROLE_SUGGESTIONS;
  protected readonly accept = PHOTO_ACCEPT;

  constructor() {
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => this.load(params.get('slug') ?? ''));
  }

  private async load(slug: string) {
    this.slug.set(slug);
    this.stufe.set(null);
    this.loadError.set(null);
    this.editing.set(null);
    try {
      const stufe = await ok(this.api.stufen[':slug'].$get({ param: { slug } }));
      if (slug !== this.slug()) return; // navigated on meanwhile
      this.stufe.set(stufe);
      this.description.set(stufe.description);
    } catch (err) {
      if (slug !== this.slug()) return;
      this.loadError.set(
        err instanceof ApiError ? err.message : 'Die Stufe konnte nicht geladen werden.',
      );
    }
  }

  protected value(event: Event) {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  async saveDescription() {
    const saved = await this.toasts.save(
      this.busy,
      () =>
        ok(
          this.api.stufen[':slug'].$patch({
            param: { slug: this.slug() },
            json: { description: this.description() },
          }),
        ),
      'Beschreibung gespeichert.',
    );
    if (saved) {
      this.stufe.update((s) => s && { ...s, description: saved.description });
      this.description.set(saved.description);
    }
  }

  async add(event: SubmitEvent) {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const created = await this.toasts.save(
      this.busy,
      () =>
        ok(
          this.api.stufen[':slug'].leiter.$post({
            param: { slug: this.slug() },
            json: { pfadiname: this.newName().trim(), role: this.newRole().trim() },
          }),
        ),
      'Person hinzugefügt.',
    );
    if (created) {
      this.setLeiter([...this.leiter(), created]);
      this.newName.set('');
      this.newRole.set('');
      form.reset();
    }
  }

  edit(leiter: AdminLeiter) {
    this.editing.set(leiter.id);
    this.draftName.set(leiter.pfadiname);
    this.draftRole.set(leiter.role);
  }

  async saveEdit(event: SubmitEvent, leiter: AdminLeiter) {
    event.preventDefault();
    if (!(event.target as HTMLFormElement).reportValidity()) return;
    const updated = await this.toasts.save(
      this.busy,
      () =>
        ok(
          this.api.leiter[':id'].$patch({
            param: { id: String(leiter.id) },
            json: { pfadiname: this.draftName().trim(), role: this.draftRole().trim() },
          }),
        ),
      'Gespeichert.',
    );
    if (updated) {
      this.replace(updated);
      this.editing.set(null);
    }
  }

  async remove(leiter: AdminLeiter) {
    const yes = await this.confirm.ask(
      `${leiter.pfadiname} löschen?`,
      'Der Eintrag und das Foto werden gelöscht. Das lässt sich nicht rückgängig machen.',
    );
    if (!yes) return;
    const done = await this.toasts.save(
      this.busy,
      async () => {
        await ok(this.api.leiter[':id'].$delete({ param: { id: String(leiter.id) } }));
        return true;
      },
      `${leiter.pfadiname} gelöscht.`,
    );
    if (done) this.setLeiter(this.leiter().filter((l) => l.id !== leiter.id));
  }

  async move(index: number, delta: -1 | 1) {
    const list = [...this.leiter()];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    const ordered = await this.toasts.save(this.busy, () =>
      ok(
        this.api.stufen[':slug'].leiter.order.$put({
          param: { slug: this.slug() },
          json: { ids: list.map((l) => l.id) },
        }),
      ),
    );
    if (ordered) this.setLeiter(ordered);
  }

  async upload(event: Event, leiter: AdminLeiter) {
    const input = event.target as HTMLInputElement;
    const picked = input.files?.[0];
    input.value = '';
    if (!picked) return;
    const file = await prepareUpload(picked);
    const url = URL.createObjectURL(file);
    this.preview.set({ id: leiter.id, url });
    try {
      const updated = await this.toasts.save(
        this.busy,
        () =>
          ok(
            this.api.leiter[':id'].photo.$put({ param: { id: String(leiter.id) }, form: { file } }),
          ),
        'Foto gespeichert.',
      );
      if (updated) this.replace(updated);
    } finally {
      this.preview.set(null);
      URL.revokeObjectURL(url);
    }
  }

  async removePhoto(leiter: AdminLeiter) {
    const yes = await this.confirm.ask(
      'Foto entfernen?',
      `Das Foto von ${leiter.pfadiname} wird gelöscht.`,
      'Entfernen',
    );
    if (!yes) return;
    const updated = await this.toasts.save(
      this.busy,
      () => ok(this.api.leiter[':id'].photo.$delete({ param: { id: String(leiter.id) } })),
      'Foto entfernt.',
    );
    if (updated) this.replace(updated);
  }

  protected photo(leiter: AdminLeiter) {
    const preview = this.preview();
    return preview?.id === leiter.id ? preview.url : (leiter.photo?.src ?? null);
  }

  protected leiter() {
    return this.stufe()?.leiter ?? [];
  }

  private setLeiter(leiter: AdminLeiter[]) {
    this.stufe.update((s) => s && { ...s, leiter });
  }

  private replace(updated: AdminLeiter) {
    this.setLeiter(this.leiter().map((l) => (l.id === updated.id ? updated : l)));
  }
}
