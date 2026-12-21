/** Links for subscribing to a Stufe's .ics feed. */
export function calendarLinks(apiUrl: string, slug: string) {
  const https = `${apiUrl}/api/stufen/${slug}/kalender.ics`;
  // webcal:// makes Apple Calendar (iPhone, Mac) subscribe instead of importing once.
  const webcal = https.replace(/^https?:/, 'webcal:');
  const google = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`;
  return { https, webcal, google };
}
