/** Google Calendar "add event" link for one dated item, built in the browser. */
export const googleCalendarLink = (item: { title: string; startsAt: string; endsAt?: string | null; details?: string | null }) => {
  const start = new Date(item.startsAt);
  if (Number.isNaN(start.getTime())) return null;
  const end = item.endsAt ? new Date(item.endsAt) : new Date(start.getTime() + 30 * 60_000);
  const stamp = (value: Date) => value.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const params = new URLSearchParams({ action: 'TEMPLATE', text: item.title, dates: `${stamp(start)}/${stamp(Number.isNaN(end.getTime()) ? start : end)}` });
  if (item.details) params.set('details', item.details);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};
