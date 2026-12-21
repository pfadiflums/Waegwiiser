import { Component, computed, input } from '@angular/core';
import { initials } from '../../../shared/utils/initials';

/** Round leader photo, or the initials when there is none. */
@Component({
  selector: 'app-avatar',
  template: `
    @if (src(); as url) {
      <img class="size-full rounded-full object-cover" [src]="url" alt="" />
    } @else {
      <span
        class="flex size-full items-center justify-center rounded-full bg-muted font-semibold text-white"
        aria-hidden="true"
        >{{ letters() }}</span
      >
    }
  `,
  host: { class: 'block shrink-0' },
})
export class Avatar {
  readonly name = input.required<string>();
  readonly src = input<string | null>(null);
  protected readonly letters = computed(() => initials(this.name()));
}
