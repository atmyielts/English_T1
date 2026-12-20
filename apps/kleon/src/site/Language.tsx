// The language chooser. The browser's own list cannot be styled, so this is a button and a short list.
import React, { useEffect, useRef, useState } from 'react';
import { LOCALE_NAMES, SUPPORTED_LOCALES, useI18n } from '../../../../packages/service-i18n/src/i18n.tsx';
import { useSpeak } from '../i18n/index.ts';

export function Language() {
  const { t } = useSpeak(), { locale, setLocale } = useI18n(), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    addEventListener('pointerdown', away); addEventListener('focusin', away); addEventListener('keydown', key);
    return () => { removeEventListener('pointerdown', away); removeEventListener('focusin', away); removeEventListener('keydown', key); };
  }, [open]);
  return <div className="lang" ref={box}>
    <button ref={button} type="button" className="lang-now" aria-expanded={open} aria-label={`${t('locale.label')}: ${LOCALE_NAMES[locale]}`} onClick={() => setOpen(!open)}>{LOCALE_NAMES[locale]}<svg viewBox="0 0 12 8" width="11" height="8" aria-hidden="true"><path d="m1 1.2 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></button>
    {open && <ul className="lang-list">{SUPPORTED_LOCALES.map((one) => <li key={one}><button type="button" lang={one} aria-current={one === locale || undefined} onClick={() => { setOpen(false); setLocale(one); button.current?.focus(); }}>{LOCALE_NAMES[one]}</button></li>)}</ul>}
  </div>;
}
/** The same choice as three buttons in a row, for the menu on a phone. */
export function LanguageRow() {
  const { t } = useSpeak(), { locale, setLocale } = useI18n();
  return <div className="lang-row" role="group" aria-label={t('locale.label')}>{SUPPORTED_LOCALES.map((one) => <button key={one} type="button" lang={one} aria-pressed={one === locale} onClick={() => setLocale(one)}>{LOCALE_NAMES[one]}</button>)}</div>;
}
