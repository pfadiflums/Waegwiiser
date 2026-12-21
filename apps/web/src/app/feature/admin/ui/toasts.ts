import { Component, inject, Injectable, signal, WritableSignal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiError } from '../api';

interface Toast {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

@Injectable({ providedIn: 'root' })
export class Toasts {
  private readonly router = inject(Router);
  private nextId = 0;
  readonly list = signal<Toast[]>([]);

  show(kind: Toast['kind'], text: string) {
    const id = ++this.nextId;
    this.list.update((all) => [...all, { id, kind, text }]);
    setTimeout(() => this.dismiss(id), kind === 'error' ? 8000 : 4000);
  }

  dismiss(id: number) {
    this.list.update((all) => all.filter((t) => t.id !== id));
  }

  /**
   * Runs a write with `busy` set (buttons bind [disabled] to it), then shows `success` or the
   * error. Returns the result, or undefined when it failed. A lost session goes to the login.
   */
  async save<T>(busy: WritableSignal<boolean>, action: () => Promise<T>, success?: string) {
    busy.set(true);
    try {
      const result = await action();
      if (success) this.show('success', success);
      return result;
    } catch (err) {
      this.show('error', err instanceof ApiError ? err.message : 'Das hat nicht geklappt.');
      if (err instanceof ApiError && err.status === 401) {
        await this.router.navigateByUrl('/admin/login');
      }
      return undefined;
    } finally {
      busy.set(false);
    }
  }
}

@Component({
  selector: 'app-toasts',
  template: `
    <div
      class="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4"
      aria-live="polite"
    >
      @for (toast of toasts.list(); track toast.id) {
        <div
          class="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl px-4 py-3 text-sm text-white shadow-lg"
          [class]="toast.kind === 'error' ? 'bg-red-700' : 'bg-dark'"
          [attr.role]="toast.kind === 'error' ? 'alert' : 'status'"
        >
          <p class="flex-1">{{ toast.text }}</p>
          <button
            type="button"
            class="-m-1 rounded p-1 leading-none hover:bg-white/15"
            aria-label="Meldung schliessen"
            (click)="toasts.dismiss(toast.id)"
          >
            ✕
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastsComponent {
  protected readonly toasts = inject(Toasts);
}
