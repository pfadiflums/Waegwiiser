import { calendarLinks } from './calendar-links';

describe('calendarLinks', () => {
  it('builds the feed, webcal and Google Calendar links', () => {
    const links = calendarLinks('https://api.st-justus.ch', 'woelfe');
    expect(links.https).toBe('https://api.st-justus.ch/api/stufen/woelfe/kalender.ics');
    expect(links.webcal).toBe('webcal://api.st-justus.ch/api/stufen/woelfe/kalender.ics');
    expect(links.google).toBe(
      'https://calendar.google.com/calendar/render?cid=' +
        'webcal%3A%2F%2Fapi.st-justus.ch%2Fapi%2Fstufen%2Fwoelfe%2Fkalender.ics',
    );
  });

  it('also works with the http API in development', () => {
    expect(calendarLinks('http://localhost:3000', 'biber').webcal).toBe(
      'webcal://localhost:3000/api/stufen/biber/kalender.ics',
    );
  });
});
