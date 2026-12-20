const DATE_FORMAT = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

/** The site writes dates lowercase ("june 3, 2026"); the app matches it. */
export function releaseDate(date: string): string {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? date : DATE_FORMAT.format(parsed).toLowerCase();
}

export function tally(added: number, fixed: number): string {
  return [added ? `${added} new` : "", fixed ? `${fixed} fixed` : ""].filter(Boolean).join(" and ");
}
