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
  /** With a text field (e.g. a reason): label and maximum length. */
  input?: { label: string; maxLength: number };
  resolve: (answer: string | null) => void;
}

/** Asks before destructive actions, with a native <dialog> (focus trap, Esc to cancel). */
@Injectable({ providedIn: 'root' })
export class Confirm {
  readonly question = signal<Question | null>(null);

  async ask(title: string, message: string, confirm = 'Löschen'): Promise<boolean> {
    return (await this.open({ title, message, confirm })) !== null;
  }

  /** Like ask(), with a text field; resolves to its (trimmed) text, or null when cancelled. */
  prompt(title: string, message: string, confirm: string, input: Question['input']) {
    return this.open({ title, message, confirm, input });
  }

  answer(value: string | null) {
    this.question()?.resolve(value);
    this.question.set(null);
  }

  private open(question: Omit<Question, 'resolve'>) {
    this.question()?.resolve(null);
    return new Promise<string | null>((resolve) => this.question.set({ ...question, resolve }));
  }
}

@Component({
  selector: 'app-confirm-dialog',
  template: `
    <dialog
      #dialog
      class="m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl bg-white p-6 text-dark shadow-xl backdrop:bg-dark/50"
      aria-labelledby="confirm-title"
      (close)="confirm.answer(null)"
    >
      @if (confirm.question(); as q) {
        <form method="dialog" (submit)="submit($event, reason.value)">
          <h2 id="confirm-title" class="text-lg font-semibold">{{ q.title }}</h2>
          <p class="mt-2 text-sm">{{ q.message }}</p>
          <label class="label mt-4" [class.hidden]="!q.input">
            {{ q.input?.label }}
            <textarea
              #reason
              class="field"
              rows="2"
              [maxLength]="q.input?.maxLength ?? 0"
            ></textarea>
          </label>
          <div class="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" class="btn btn-secondary" (click)="confirm.answer(null)">
              Abbrechen
            </button>
            <button type="submit" class="btn btn-danger">{{ q.confirm }}</button>
          </div>
        </form>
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

  protected submit(event: Event, reason: string) {
    event.preventDefault();
    this.confirm.answer(reason.trim());
  }
}
