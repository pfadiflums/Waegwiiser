import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { InferRequestType, InferResponseType } from 'hono/client';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { API_CLIENT, ApiClient } from '../../../core/api/client';
import { formatDate } from '../../../shared/utils/dates';
import { ok } from '../api';
import { Toasts } from '../ui/toasts';
import { timesProblem, UEBUNG_LIMITS } from './limits';

type Series = ApiClient['api']['admin']['stufen'][':slug']['uebungen']['series'];
type SeriesInput = InferRequestType<Series['preview']['$post']>['json'];
type Preview = InferResponseType<Series['preview']['$post'], 200>;

export const WEEKDAYS = [
  'Montag',
  'Dienstag',
  'Mittwoch',
  'Donnerstag',
  'Freitag',
  'Samstag',
  'Sonntag',
];

/** Today in Zurich as YYYY-MM-DD (the browser may be elsewhere). */
const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(new Date());

/** "Serie erstellen": form → preview (dates can be removed) → drafts. */
@Component({
  selector: 'app-admin-series',
  imports: [RouterLink],
  templateUrl: './series.html',
})
export class SeriesWizard {
  private readonly api = inject(API_CLIENT).api.admin;
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);

  protected readonly slug = signal('');
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);
  /** The submitted form; kept so "Zurück" shows it again. */
  protected readonly input = signal<SeriesInput>({
    weekday: 6,
    interval: 1,
    from: today(),
    to: '',
    startTime: '14:00',
    endTime: '17:00',
    treffpunkt: '',
    schluss: '',
    mitnehmen: '',
    exceptions: [],
  });
  protected readonly exceptions = signal<{ from: string; to: string }[]>([]);
  protected readonly preview = signal<Preview | null>(null);
  protected readonly removed = signal<ReadonlySet<string>>(new Set());
  protected readonly count = computed(
    () => (this.preview()?.dates.length ?? 0) - this.removed().size,
  );
  protected readonly weekdays = WEEKDAYS;
  protected readonly limits = UEBUNG_LIMITS;
  protected readonly formatDate = formatDate;

  constructor() {
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => this.slug.set(params.get('slug') ?? ''));
  }

  protected addException() {
    this.exceptions.update((list) => [...list, { from: '', to: '' }]);
  }

  protected setException(index: number, key: 'from' | 'to', value: string) {
    this.exceptions.update((list) =>
      list.map((e, i) => (i === index ? { ...e, [key]: value } : e)),
    );
  }

  protected removeException(index: number) {
    this.exceptions.update((list) => list.filter((_, i) => i !== index));
  }

  async showPreview(event: SubmitEvent) {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '').trim();
    const input: SeriesInput = {
      weekday: Number(value('weekday')),
      interval: value('interval') === '2' ? 2 : 1,
      from: value('from'),
      to: value('to'),
      startTime: value('startTime'),
      endTime: value('endTime'),
      treffpunkt: value('treffpunkt'),
      schluss: value('schluss'),
      mitnehmen: value('mitnehmen'),
      exceptions: this.exceptions()
        .filter((e) => e.from)
        .map((e) => (e.to && e.to !== e.from ? { from: e.from, to: e.to } : { from: e.from })),
    };
    this.problem.set(timesProblem(input.startTime, input.endTime));
    if (this.problem()) return;
    this.input.set(input);
    const preview = await this.toasts.save(this.busy, () =>
      ok(
        this.api.stufen[':slug'].uebungen.series.preview.$post({
          param: { slug: this.slug() },
          json: input,
        }),
      ),
    );
    if (preview) {
      this.removed.set(new Set());
      this.preview.set(preview);
      window.scrollTo({ top: 0 });
    }
  }

  protected toggle(date: string, keep: boolean) {
    const next = new Set(this.removed());
    if (keep) next.delete(date);
    else next.add(date);
    this.removed.set(next);
  }

  protected back() {
    this.preview.set(null);
  }

  async create() {
    const created = await this.toasts.save(
      this.busy,
      () =>
        ok(
          this.api.stufen[':slug'].uebungen.series.$post({
            param: { slug: this.slug() },
            json: { ...this.input(), skip: [...this.removed()] },
          }),
        ),
      `${this.count()} Entwürfe erstellt. Ergänze die Themen und publiziere sie.`,
    );
    if (created) {
      await this.router.navigate(['/admin/stufen', this.slug(), 'uebungen'], {
        queryParams: { filter: 'drafts' },
      });
    }
  }
}
