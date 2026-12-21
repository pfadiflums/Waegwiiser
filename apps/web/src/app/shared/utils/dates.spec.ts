import { formatDate } from './dates';

describe('formatDate', () => {
  it('writes the date in Swiss German, with the year only when needed', () => {
    const today = new Date(2027, 0, 1);
    expect(formatDate('2027-01-09', today)).toBe('Samstag, 9. Januar');
    expect(formatDate('2028-03-04', today)).toBe('Samstag, 4. März 2028');
  });
});
