import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import { API_CLIENT } from '../../../core/api/client';
import { formatDate } from '../../../shared/utils/dates';
import { AdminUebung, ApiError, ok, UebungFilter } from '../api';
import { Auth } from '../auth';
import { Confirm } from '../ui/confirm';
import { Toasts } from '../ui/toasts';

const month = new Intl.DateTimeFormat('de-CH', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const FILTERS: { value: UebungFilter; label: string }[] = [
  { value: 'upcoming', label: 'Kommende' },
  { value: 'drafts', label: 'Entwürfe' },
  { value: 'past', label: 'Vergangene' },
];

@Component({
  selector: 'app-admin-uebungen-list',
  imports: [RouterLink],
  templateUrl: './uebungen-list.html',
})
export class UebungenList {
  private readonly api = inject(API_CLIENT).api.admin;
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(Confirm);

  protected readonly slug = signal('');
  protected readonly filter = signal<UebungFilter>('upcoming');
  protected readonly stufeName = computed(
    () => this.auth.user()?.stufen.find((s) => s.slug === this.slug())?.name ?? '',
  );
  protected readonly list = signal<AdminUebung[] | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly selected = signal<ReadonlySet<number>>(new Set());
  protected readonly filters = FILTERS;
  protected readonly formatDate = formatDate;

  /** The list grouped by month ("Januar 2027"). */
  protected readonly months = computed(() => {
    const groups: { label: string; items: AdminUebung[] }[] = [];
    for (const u of this.list() ?? []) {
      const label = month.format(new Date(`${u.date}T00:00:00Z`));
      if (groups.at(-1)?.label !== label) groups.push({ label, items: [] });
      groups.at(-1)!.items.push(u);
    }
    return groups;
  });
  protected readonly allSelected = computed(
    () => !!this.list()?.length && this.selected().size === this.list()!.length,
  );

  constructor() {
    const route = inject(ActivatedRoute);
    combineLatest([route.paramMap, route.queryParamMap])
      .pipe(takeUntilDestroyed())
      .subscribe(([params, query]) => {
        this.slug.set(params.get('slug') ?? '');
        const filter = query.get('filter');
        this.filter.set(
          FILTERS.some((f) => f.value === filter) ? (filter as UebungFilter) : 'upcoming',
        );
        void this.load();
      });
  }

  protected setFilter(filter: UebungFilter) {
    void this.router.navigate([], { queryParams: { filter }, replaceUrl: true });
  }

  private async load() {
    const [slug, filter] = [this.slug(), this.filter()];
    this.list.set(null);
    this.loadError.set(null);
    this.selected.set(new Set());
    try {
      const list = await ok(
        this.api.stufen[':slug'].uebungen.$get({ param: { slug }, query: { filter } }),
      );
      if (slug === this.slug() && filter === this.filter()) this.list.set(list);
    } catch (err) {
      this.loadError.set(
        err instanceof ApiError ? err.message : 'Die Übungen konnten nicht geladen werden.',
      );
    }
  }

  protected toggle(id: number, on: boolean) {
    const next = new Set(this.selected());
    if (on) next.add(id);
    else next.delete(id);
    this.selected.set(next);
  }

  protected toggleAll(on: boolean) {
    this.selected.set(new Set(on ? this.list()?.map((u) => u.id) : []));
  }

  async publish() {
    const ids = [...this.selected()];
    const published = await this.toasts.save(
      this.busy,
      () => ok(this.api.uebungen.publish.$post({ json: { ids } })),
      ids.length === 1 ? 'Übung publiziert.' : `${ids.length} Übungen publiziert.`,
    );
    if (published) {
      this.list.update((list) => list?.filter((u) => !ids.includes(u.id)) ?? null);
      this.selected.set(new Set());
    }
  }

  async cancel(u: AdminUebung) {
    const reason = await this.confirm.prompt(
      'Übung absagen?',
      `${formatDate(u.date)}: Die Übung wird auf der Website und im Kalender als abgesagt angezeigt.`,
      'Absagen',
      { label: 'Grund (optional, öffentlich sichtbar)', maxLength: 200 },
    );
    if (reason === null) return;
    const updated = await this.toasts.save(
      this.busy,
      () =>
        ok(
          this.api.uebungen[':id'].cancel.$post({
            param: { id: String(u.id) },
            json: reason ? { reason } : {},
          }),
        ),
      'Übung abgesagt.',
    );
    if (updated) this.replace(updated);
  }

  async uncancel(u: AdminUebung) {
    const updated = await this.toasts.save(
      this.busy,
      () => ok(this.api.uebungen[':id'].uncancel.$post({ param: { id: String(u.id) } })),
      'Die Übung findet wieder statt.',
    );
    if (updated) this.replace(updated);
  }

  async remove(u: AdminUebung) {
    const yes = await this.confirm.ask(
      'Entwurf löschen?',
      `${formatDate(u.date)} wird gelöscht. Das lässt sich nicht rückgängig machen.`,
    );
    if (!yes) return;
    const done = await this.toasts.save(
      this.busy,
      async () => {
        await ok(this.api.uebungen[':id'].$delete({ param: { id: String(u.id) } }));
        return true;
      },
      'Entwurf gelöscht.',
    );
    if (done) {
      this.list.update((list) => list?.filter((x) => x.id !== u.id) ?? null);
      this.toggle(u.id, false);
    }
  }

  private replace(updated: AdminUebung) {
    this.list.update((list) => list?.map((u) => (u.id === updated.id ? updated : u)) ?? null);
  }
}
