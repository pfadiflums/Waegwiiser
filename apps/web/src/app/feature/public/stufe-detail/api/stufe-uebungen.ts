import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { catchError, from, map, of, startWith, switchMap } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { API_CLIENT } from '../../../../core/api/client';
import { calendarLinks } from '../../../../shared/utils/calendar-links';
import { formatDate } from '../../../../shared/utils/dates';

const PREVIEW = 3;

/** The next Übungen of the Stufe and the calendar subscription (stufenSource 'api'). */
@Component({
  selector: 'app-stufe-uebungen',
  templateUrl: './stufe-uebungen.html',
  host: { class: 'contents' },
})
export class StufeUebungenComponent {
  private readonly api = inject(API_CLIENT);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly slug$ = inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('slug') ?? ''));
  private readonly slug = toSignal(this.slug$, { initialValue: '' });

  protected readonly uebungen = toSignal(
    this.slug$.pipe(
      switchMap((slug) =>
        from(this.load(slug)).pipe(
          map((value) => ({ state: 'ok' as const, value })),
          catchError(() => of({ state: 'error' as const })),
          startWith({ state: 'loading' as const }),
        ),
      ),
    ),
    { initialValue: { state: 'loading' as const } },
  );
  protected readonly showAll = signal(false);
  protected readonly preview = PREVIEW;

  protected readonly links = computed(() => {
    const links = calendarLinks(environment.apiUrl, this.slug());
    // Angular's URL sanitizer does not know webcal:; the URL is built here, not user input.
    return { ...links, webcal: this.sanitizer.bypassSecurityTrustUrl(links.webcal) };
  });
  protected readonly copied = signal(false);
  protected readonly formatDate = formatDate;

  async copy() {
    try {
      await navigator.clipboard.writeText(this.links().https);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 3000);
    } catch {
      window.prompt('Kalender-Adresse:', this.links().https);
    }
  }

  private async load(slug: string) {
    const res = await this.api.api.stufen[':slug'].uebungen.$get({ param: { slug }, query: {} });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
}
