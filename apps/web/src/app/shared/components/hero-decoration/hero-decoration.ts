import { Component, computed, input } from '@angular/core';
import { ResponsiveImage, imageSrcset } from '../../utils/responsive-image';

const GROUP_IMAGE: ResponsiveImage = {
  src: '/assets/images/group',
  widths: [640, 1024, 1332],
  width: 1332,
  height: 1264,
};

@Component({
  selector: 'app-hero-decoration',
  host: {
    '[class]': 'hostClass()',
  },
  template: `
    <div class="w-full flex justify-end relative z-2 right-25">
      <!-- The photo is only shown from md up. The <source> media query makes sure
           phones don't download it: below md the <img> keeps its 1x1 inline GIF. -->
      <picture class="contents">
        <source
          media="(min-width: 48rem)"
          [srcset]="srcset()"
          sizes="(min-width: 75rem) 45rem, 60vw"
        />
        <img
          src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
          [alt]="imageAlt()"
          [width]="image().width"
          [height]="image().height"
          fetchpriority="high"
          class="w-[60%] h-auto object-contain max-md:hidden"
        />
      </picture>
    </div>
    <div class="absolute -bottom-87.5 -right-45 z-1 w-[70%]">
      <img
        src="/assets/elements/blob.svg"
        alt=""
        aria-hidden="true"
        class="w-full h-auto max-md:hidden"
      />
    </div>
  `,
})
export class HeroDecoration {
  readonly image = input<ResponsiveImage>(GROUP_IMAGE);
  readonly imageAlt = input('Pfadi Gruppe');

  readonly topClass = input('top-15 max-md:top-25');

  protected readonly srcset = computed(() => imageSrcset(this.image()));

  protected readonly hostClass = computed(
    () =>
      // Below xl the photo and blob shrink together towards the top right corner,
      // so they leave room for the heading instead of covering it.
      `absolute right-0 w-full max-w-300 z-1 pointer-events-none origin-top-right max-md:opacity-70 md:max-lg:scale-55 lg:max-xl:scale-70 ${this.topClass()}`,
  );
}
