import {
  Component,
  effect,
  ElementRef,
  inject,
  Injectable,
  signal,
  viewChild,
} from '@angular/core';

interface Question {
  title: string;
  message: string;
  confirm: string;
  resolve: (yes: boolean) => void;
}

/** Asks before destructive actions, with a native <dialog> (focus trap, Esc to cancel). */
@Injectable({ providedIn: 'root' })
export class Confirm {
  readonly question = signal<Question | null>(null);

  ask(title: string, message: string, confirm = 'Löschen'): Promise<boolean> {
    this.question()?.resolve(false);
    return new Promise((resolve) => this.question.set({ title, message, confirm, resolve }));
  }

  answer(yes: boolean) {
    this.question()?.resolve(yes);
    this.question.set(null);
  }
}

@Component({
  selector: 'app-confirm-dialog',
  template: `
    <dialog
      #dialog
      class="m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl bg-white p-6 text-dark shadow-xl backdrop:bg-dark/50"
      aria-labelledby="confirm-title"
      (close)="confirm.answer(false)"
    >
      @if (confirm.question(); as q) {
        <h2 id="confirm-title" class="text-lg font-semibold">{{ q.title }}</h2>
        <p class="mt-2 text-sm">{{ q.message }}</p>
        <div class="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" class="btn btn-secondary" (click)="confirm.answer(false)">
            Abbrechen
          </button>
          <button type="button" class="btn btn-danger" (click)="confirm.answer(true)">
            {{ q.confirm }}
          </button>
        </div>
      }
    </dialog>
  `,
})
export class ConfirmDialogComponent {
  protected readonly confirm = inject(Confirm);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // Syncs the native dialog (outside Angular) with the open question.
    effect(() => {
      const el = this.dialog().nativeElement;
      if (this.confirm.question() && !el.open) el.showModal();
      if (!this.confirm.question() && el.open) el.close();
    });
  }
}
