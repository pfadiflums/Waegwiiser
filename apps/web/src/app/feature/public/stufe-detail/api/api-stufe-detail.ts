import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { catchError, from, map, of, startWith, switchMap } from 'rxjs';
import { API_CLIENT } from '../../../../core/api/client';
import { findStufe } from '../../../../shared/data/stufen';
import { initials } from '../../../../shared/utils/initials';
import { StufeUebungenComponent } from './stufe-uebungen';

/**
 * The Stufe page with description and Leitungsteam from the API (stufenSource 'api'). Name and
 * colour come from the static list, so the page keeps its heading when the API is unreachable.
 * Loads with RxJS rather than resource(): that would add ~7 kB to the initial bundle.
 */
@Component({
  selector: 'app-api-stufe-detail',
  templateUrl: './api-stufe-detail.html',
  imports: [StufeUebungenComponent],
})
export class ApiStufeDetailComponent {
  private readonly api = inject(API_CLIENT);
  private readonly title = inject(Title);
  private readonly slug$ = inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('slug') ?? ''));

  private readonly slug = toSignal(this.slug$, { initialValue: '' });
  protected readonly stufe = computed(() => findStufe(this.slug()));
  protected readonly content = toSignal(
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
  protected readonly initials = initials;

  constructor() {
    effect(() => {
      const name = this.stufe()?.name;
      if (name) {
        this.title.setTitle(`${name} · Pfadi St. Justus Flums`);
      }
    });
  }

  private async load(slug: string) {
    const res = await this.api.api.stufen[':slug'].$get({ param: { slug } });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
}
