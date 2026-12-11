import { DOCUMENT, inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';

let loaded: Promise<void> | undefined;

/**
 * Attaches admin.css (built separately, see angular.json) before the first admin page renders,
 * so the admin utilities never ship with the public site.
 */
export const loadAdminStyles: CanActivateFn = async () => {
  const document = inject(DOCUMENT);
  loaded ??= new Promise<void>((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'admin.css';
    link.onload = link.onerror = () => resolve();
    document.head.appendChild(link);
  });
  await loaded;
  return true;
};
