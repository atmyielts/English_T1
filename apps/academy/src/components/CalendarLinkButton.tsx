import { useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { translate } from '../i18n';
import { academyCalendarFile } from '../lib/client';
import './calendar-link.css';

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

/**
 * Downloads one .ics file with class sessions, homework deadlines and exam dates.
 * Opening it adds the events to a phone calendar; Google Calendar imports it.
 */
export const CalendarLinkButton = ({ academyId, scope }: { academyId: string; scope: 'learner' | 'staff' }) => {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const download = async () => {
    if (busy || !academyId) return;
    setBusy(true);
    setMessage('');
    try {
      const file = await academyCalendarFile(academyId, scope);
      const url = URL.createObjectURL(new Blob([file.ics], { type: 'text/calendar;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = file.filename || 'schood-academy.ics';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setMessage(file.count === 0
        ? translate('Nothing is scheduled yet. Download again when lessons are planned.')
        : translate('{count} dates saved. Open the file to add them to Google Calendar or your phone.', { count: file.count }));
    } catch {
      setMessage(translate('The calendar could not be prepared. Please retry.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="calendar-link">
      <button type="button" className="ghost-btn" onClick={() => void download()} disabled={busy} aria-busy={busy}>
        <CalendarPlus size={16} aria-hidden="true" />
        <span>{busy ? translate('Preparing calendar…') : translate('Add to calendar')}</span>
      </button>
      {message ? <p className="muted calendar-link-note" role="status">{message}</p> : null}
    </div>
  );
};
