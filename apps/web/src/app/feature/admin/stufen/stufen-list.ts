import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { API_CLIENT } from '../../../core/api/client';
import { AdminStufe, ApiError, ok } from '../api';

@Component({
  selector: 'app-admin-stufen-list',
  imports: [RouterLink],
  template: `
    <h1 class="text-2xl font-semibold">Stufen</h1>
    @if (error(); as message) {
      <p role="alert" class="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-800">{{ message }}</p>
    } @else if (stufen(); as list) {
      @if (list.length) {
        <ul class="mt-6 grid gap-3 sm:grid-cols-2">
          @for (stufe of list; track stufe.slug) {
            <li class="card">
              <h2 class="flex items-center gap-3 font-semibold">
                <span class="size-4 rounded-full" [style.background]="stufe.color"></span>
                {{ stufe.name }}
              </h2>
              <div class="mt-3 flex flex-wrap gap-2">
                <a [routerLink]="['/admin/stufen', stufe.slug, 'uebungen']" class="btn btn-primary"
                  >Übungen</a
                >
                <a [routerLink]="['/admin/stufen', stufe.slug]" class="btn btn-secondary"
                  >Infos &amp; Leitungsteam</a
                >
              </div>
            </li>
          }
        </ul>
      } @else {
        <p class="mt-6 text-muted">
          Dir ist noch keine Stufe zugeteilt. Melde dich bei der Abteilungsleitung.
        </p>
      }
    } @else {
      <p class="mt-6 text-muted">Wird geladen …</p>
    }
  `,
})
export class StufenList implements OnInit {
  private readonly api = inject(API_CLIENT);
  protected readonly stufen = signal<AdminStufe[] | null>(null);
  protected readonly error = signal<string | null>(null);

  async ngOnInit() {
    try {
      this.stufen.set(await ok(this.api.api.admin.stufen.$get()));
    } catch (err) {
      this.error.set(
        err instanceof ApiError ? err.message : 'Die Stufen konnten nicht geladen werden.',
      );
    }
  }
}
