import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { API_CLIENT } from '../../../../core/api/client';
import { STUFE_PLACEHOLDER_DESCRIPTION } from '../../../../shared/data/stufen';
import { ApiStufeDetailComponent } from './api-stufe-detail';

describe('ApiStufeDetailComponent', () => {
  let get: jasmine.Spy;

  async function render(body?: unknown) {
    get = jasmine.createSpy('get');
    // Not a real Response: its body is read from a native stream zone.js cannot wait for.
    if (body) get.and.resolveTo({ status: 200, json: async () => body });
    else get.and.rejectWith(new TypeError('Failed to fetch'));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: API_CLIENT,
          useValue: {
            api: {
              stufen: {
                ':slug': {
                  $get: get,
                  uebungen: { $get: async () => ({ status: 200, json: async () => [] }) },
                },
              },
            },
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ slug: 'woelfe' })) },
        },
      ],
    });
    const fixture = TestBed.createComponent(ApiStufeDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows description and Leitungsteam from the API', async () => {
    const el = await render({
      slug: 'woelfe',
      name: 'Wolfsstufe',
      color: '#1380a3',
      description: 'Zeile 1\n<b>Zeile 2</b>',
      leitungsteam: [
        {
          pfadiname: 'Akela',
          role: 'Stufenleitung',
          photo: { src: 'https://api.example/a-640.webp', srcset: 'x 320w' },
        },
        { pfadiname: 'baloo bär', role: '', photo: null },
      ],
    });
    expect(get).toHaveBeenCalledWith({ param: { slug: 'woelfe' } });
    expect(el.querySelector('h1')?.textContent).toContain('Wolfsstufe');
    const description = el.querySelector('p.whitespace-pre-line');
    expect(description?.textContent).toBe('Zeile 1\n<b>Zeile 2</b>');
    expect(description?.querySelector('b')).withContext('escaped, not HTML').toBeNull();
    expect(el.textContent).not.toContain(STUFE_PLACEHOLDER_DESCRIPTION);
    expect(el.querySelector('img')?.getAttribute('src')).toBe('https://api.example/a-640.webp');
    expect(el.textContent).toContain('Stufenleitung');
    expect(el.querySelector('[aria-hidden="true"]')?.textContent?.trim()).toBe('BB');
  });

  it('keeps the heading and shows a calm message when the API is unreachable', async () => {
    const el = await render();
    expect(el.querySelector('h1')?.textContent).toContain('Wolfsstufe');
    expect(el.querySelector('[role="status"]')?.textContent).toContain(
      'Infos gerade nicht verfügbar',
    );
  });
});
