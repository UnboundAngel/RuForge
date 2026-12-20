// The site prints dates as plain calendar days, so they are stamped in Angel's zone: a UTC day turns over at 7 PM Eastern and shows tomorrow.
const SITE_TIME_ZONE = 'America/New_York';

/** YYYY-MM-DD for the given moment as a calendar day in the site's zone. */
export function siteCalendarDate(moment = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: SITE_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(moment);
}
