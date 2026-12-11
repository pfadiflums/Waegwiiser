import { Component, inject, computed } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ResponsiveImage, imageSrc, imageSrcset } from '../../../shared/utils/responsive-image';

interface GalleryImage extends ResponsiveImage {
  alt: string;
}

interface PfadihausAddress {
  name: string;
  street: string;
  zip: string;
  city: string;
}

interface PfadihausContact {
  email: string;
  phone: string;
  abteilung: string;
  vermietung: string;
}

@Component({
  selector: 'app-pfadihaus',
  templateUrl: './pfadihaus.html',
})
export class PfadihausComponent {
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly heroImage: GalleryImage = {
    src: '/assets/images/pfadihaus/hero',
    widths: [640, 1024, 1600, 1920],
    alt: 'Aussenansicht des Pfadihauses St. Justus mit Wiese im Vordergrund',
    width: 2528,
    height: 1282,
  };

  protected readonly galleryImages: GalleryImage[] = [
    {
      src: '/assets/images/pfadihaus/gallery-1',
      widths: [640, 818],
      alt: 'Essraum mit langen Tischreihen',
      width: 818,
      height: 546,
    },
    {
      src: '/assets/images/pfadihaus/gallery-2',
      widths: [640, 820],
      alt: 'Gang mit Zimmertüren',
      width: 820,
      height: 546,
    },
    {
      src: '/assets/images/pfadihaus/gallery-3',
      widths: [640, 820],
      alt: 'Küche mit Arbeitsfläche und Spüle',
      width: 820,
      height: 546,
    },
    {
      src: '/assets/images/pfadihaus/gallery-4',
      widths: [640, 818],
      alt: 'Schlafzimmer mit Stockbetten',
      width: 818,
      height: 546,
    },
    {
      src: '/assets/images/pfadihaus/gallery-4',
      widths: [640, 818],
      alt: 'Schlafzimmer mit Stockbetten, andere Ansicht',
      width: 818,
      height: 546,
    },
    {
      src: '/assets/images/pfadihaus/gallery-4',
      widths: [640, 818],
      alt: 'Weiteres Schlafzimmer mit Stockbetten',
      width: 818,
      height: 546,
    },
  ];

  protected readonly imageSrc = imageSrc;
  protected readonly imageSrcset = imageSrcset;

  protected readonly address: PfadihausAddress = {
    name: 'Pfadihaus St. Justus',
    street: 'Gimsastrasse',
    zip: '8890',
    city: 'Flums',
  };

  protected readonly contact: PfadihausContact = {
    email: 'pfadihaus@st-justus.ch',
    phone: '+41 79 284 98 25',
    abteilung: 'Pfadfinderabteilung St. Justus',
    vermietung: 'Pfadihaus Vermietung',
  };

  protected readonly mapUrl = computed(() => {
    const query = encodeURIComponent(
      `${this.address.name}, ${this.address.street}, ${this.address.zip} ${this.address.city}`,
    );
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.google.com/maps?q=${query}&output=embed`,
    );
  });
}
