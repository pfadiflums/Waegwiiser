import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { API_CLIENT } from '../../../core/api/client';
import { AdminUebung, ApiError, ok } from '../api';
import { Toasts } from '../ui/toasts';
import { readForm, timesProblem, UEBUNG_LIMITS } from './limits';

/** Create (`…/uebungen/neu`) or edit (`…/uebungen/:id`) one Übung. */
@Component({
  selector: 'app-admin-uebung-edit',
  imports: [RouterLink],
  templateUrl: './uebung-edit.html',
})
export class UebungEdit {
  private readonly api = inject(API_CLIENT).api.admin;
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);

  protected readonly slug = signal('');
  /** null while creating a new one. */
  protected readonly uebung = signal<AdminUebung | null>(null);
  protected readonly isNew = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly ready = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);
  protected readonly limits = UEBUNG_LIMITS;

  constructor() {
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => void this.load(params.get('slug') ?? '', params.get('id')));
  }

  private async load(slug: string, id: string | null) {
    this.slug.set(slug);
    this.isNew.set(id === null);
    this.uebung.set(null);
    this.ready.set(id === null);
    if (id === null) return;
    try {
      this.uebung.set(await ok(this.api.uebungen[':id'].$get({ param: { id } })));
      this.ready.set(true);
    } catch (err) {
      this.loadError.set(
        err instanceof ApiError ? err.message : 'Die Übung konnte nicht geladen werden.',
      );
    }
  }

  async save(event: SubmitEvent) {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const values = readForm(form);
    this.problem.set(timesProblem(values.startTime, values.endTime));
    if (this.problem()) return;
    const current = this.uebung();
    const saved = await this.toasts.save(
      this.busy,
      () => {
        if (!current) {
          return ok(
            this.api.stufen[':slug'].uebungen.$post({ param: { slug: this.slug() }, json: values }),
          );
        }
        // Only the changed fields: the API keeps everything else as it is.
        const changes = Object.fromEntries(
          Object.entries(values).filter(
            ([key, value]) => current[key as keyof AdminUebung] !== value,
          ),
        );
        return ok(
          this.api.uebungen[':id'].$patch({ param: { id: String(current.id) }, json: changes }),
        );
      },
      current ? 'Übung gespeichert.' : 'Entwurf erstellt. Publiziere ihn unter „Entwürfe“.',
    );
    if (saved) {
      await this.router.navigate(['/admin/stufen', this.slug(), 'uebungen'], {
        queryParams: { filter: saved.status === 'draft' ? 'drafts' : 'upcoming' },
      });
    }
  }
}
