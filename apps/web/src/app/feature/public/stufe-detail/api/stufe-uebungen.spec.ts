import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { API_CLIENT } from '../../../../core/api/client';
import { StufeUebungenComponent } from './stufe-uebungen';

const uebung = (date: string, extra: Record<string, unknown> = {}) => ({
  date,
  startTime: '14:00',
  endTime: '17:00',
  treffpunkt: 'Pfadihaus',
  schluss: '',
  thema: '',
  mitnehmen: '',
  beschreibung: '',
  cancelled: false,
  cancelReason: null,
  ...extra,
});

describe('StufeUebungenComponent', () => {
  async function render(list: unknown[] | null) {
    const get = jasmine.createSpy('get');
    if (list) get.and.resolveTo({ status: 200, json: async () => list });
    else get.and.rejectWith(new TypeError('Failed to fetch'));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: API_CLIENT,
          useValue: { api: { stufen: { ':slug': { uebungen: { $get: get } } } } },
        },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ slug: 'woelfe' })) },
        },
      ],
    });
    const fixture = TestBed.createComponent(StufeUebungenComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, fixture, get };
  }

  it('shows the next three, marks cancelled ones and expands to all', async () => {
    const { el, fixture } = await render([
      uebung('2030-01-05', { mitnehmen: 'Znüni', schluss: 'Bahnhof' }),
      uebung('2030-01-12', { cancelled: true, cancelReason: 'Schnee' }),
      uebung('2030-01-19'),
      uebung('2030-01-26'),
    ]);
    expect(el.querySelectorAll('li').length).toBe(3);
    expect(el.textContent).toContain('Samstag, 5. Januar 2030, 14:00–17:00 Uhr');
    expect(el.textContent).toContain('Znüni');
    expect(el.textContent).toContain('Bahnhof');
    expect(el.textContent).toContain('Fällt aus: Schnee');
    const more = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Alle'))!;
    expect(more.textContent).toContain('Alle anzeigen (4)');
    more.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('li').length).toBe(4);
  });

  it('links the feed for subscribing', async () => {
    const { el } = await render([]);
    expect(el.textContent).toContain('Zurzeit sind keine Übungen geplant.');
    const hrefs = [...el.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    // Karma builds with the production environment.
    expect(hrefs).toContain('webcal://api.st-justus.ch/api/stufen/woelfe/kalender.ics');
    expect(
      hrefs.some((h) => h?.startsWith('https://calendar.google.com/calendar/render?cid=')),
    ).toBeTrue();
  });

  it('says so calmly when the API is unreachable', async () => {
    const { el } = await render(null);
    expect(el.querySelector('[role="status"]')?.textContent).toContain('gerade nicht verfügbar');
  });
});
