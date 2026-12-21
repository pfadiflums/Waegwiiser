/** "Akela" → "A", "Baloo Bär" → "BB": for the placeholder when a leader has no photo. */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0] ?? '')
    .join('')
    .toUpperCase();
}
