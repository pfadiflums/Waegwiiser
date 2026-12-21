import { Component, computed, effect, inject, input } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { STUFE_PLACEHOLDER_DESCRIPTION, findStufe } from '../../../shared/data/stufen';

@Component({
  selector: 'app-stufe-detail',
  templateUrl: './stufe-detail.html',
})
export class StufeDetailComponent {
  private readonly title = inject(Title);

  slug = input.required<string>();

  protected readonly stufe = computed(() => findStufe(this.slug()));
  protected readonly description = STUFE_PLACEHOLDER_DESCRIPTION;

  constructor() {
    // The route title only says "Stufe"; show the Stufe's name in the browser tab instead.
    effect(() => {
      const name = this.stufe()?.name;
      if (name) {
        this.title.setTitle(`${name} · Pfadi St. Justus Flums`);
      }
    });
  }
}
