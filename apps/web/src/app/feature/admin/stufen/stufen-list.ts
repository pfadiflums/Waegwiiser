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
            <li>
              <a
                [routerLink]="['/admin/stufen', stufe.slug]"
                class="card flex items-center gap-4 hover:shadow-md focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span class="size-4 rounded-full" [style.background]="stufe.color"></span>
                <span class="font-medium">{{ stufe.name }}</span>
                <span class="ml-auto text-muted" aria-hidden="true">›</span>
              </a>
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
