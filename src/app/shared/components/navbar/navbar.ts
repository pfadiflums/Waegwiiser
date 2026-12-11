import { Component, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

export interface NavLink {
  label: string;
  path?: string;
  children?: { path: string; label: string }[];
}

@Component({
  selector: 'app-navbar',
  templateUrl: './navbar.html',
  host: { class: 'block', '(document:keydown.escape)': 'onEscape()' },
  imports: [RouterLink, RouterLinkActive],
})
export class Navbar {
  readonly isMenuOpen = signal(false);
  readonly openDropdown = signal<string | null>(null);

  readonly navLinks: NavLink[] = [
    { path: '/home', label: 'Home' },
    {
      label: 'Abteilung',
      children: [
        { path: '/abteilung/abteilungsleitung', label: 'Abteilungsleitung' },
        { path: '/abteilung/abteilungskomitee', label: 'Abteilungskomitee' },
        { path: '/abteilung/altpfader', label: 'Altpfader' },
      ],
    },
    { path: '/photos', label: 'Bilder' },
    { path: '/downloads', label: 'Downloads' },
    { path: '/shop', label: 'Shop' },
    { path: '/pfadihaus', label: 'Pfadihaus' },
  ];

  onEscape(): void {
    if (this.openDropdown() !== null) {
      this.closeDropdown();
    } else {
      this.closeMenu();
    }
  }

  // Hovering opens a dropdown, and the click that usually follows must not close
  // it again. Hover is ignored in the mobile menu: a tap fires mouseenter right
  // before the click, and opening the dropdown there shifts the centred menu so
  // the click lands on the first sub-link instead.
  private openedByHover = false;

  openDropdownFor(label: string): void {
    if (this.isMenuOpen() || this.openDropdown() === label) return;
    this.openDropdown.set(label);
    this.openedByHover = true;
  }

  toggleDropdown(label: string): void {
    if (this.openDropdown() === label && this.openedByHover) {
      this.openedByHover = false;
      return;
    }
    this.openedByHover = false;
    this.openDropdown.update((current) => (current === label ? null : label));
  }

  closeDropdownOnLeave(): void {
    if (!this.isMenuOpen()) this.closeDropdown();
  }

  closeDropdown(): void {
    this.openDropdown.set(null);
    this.openedByHover = false;
  }

  closeMenu(): void {
    this.isMenuOpen.set(false);
    this.closeDropdown();
  }

  toggleMenu(): void {
    this.isMenuOpen.update((open) => !open);
    this.closeDropdown();
  }
}
