// The language chooser. The browser's own list cannot be styled, so this is a button and a short list.
import React, { useEffect, useRef, useState } from 'react';
import { LOCALE_NAMES, STORAGE_KEY, SUPPORTED_LOCALES, useI18n, type Locale } from '../../../../packages/service-i18n/src/i18n.tsx';
import { useSpeak } from '../i18n/index.ts';
import { navigate, useLocation } from '../router.tsx';

/** A public page has an address in each language, so choosing one goes there. */
function useLanguage() {
  const { locale, setLocale } = useI18n(), { path, lang } = useLocation();
  return { locale, choose: (one: Locale) => { if (!lang) return setLocale(one); try { localStorage.setItem(STORAGE_KEY, one); } catch { /* the address still says it */ } navigate(path + location.search, { lang: one, stay: true }); } };
}

export function Language() {
  const { t } = useSpeak(), { locale, choose } = useLanguage(), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    addEventListener('pointerdown', away); addEventListener('focusin', away); addEventListener('keydown', key);
    return () => { removeEventListener('pointerdown', away); removeEventListener('focusin', away); removeEventListener('keydown', key); };
  }, [open]);
  return <div className="lang" ref={box}>
    <button ref={button} type="button" className="lang-now" aria-expanded={open} aria-label={`${t('locale.label')}: ${LOCALE_NAMES[locale]}`} onClick={() => setOpen(!open)}>{LOCALE_NAMES[locale]}<svg viewBox="0 0 12 8" width="11" height="8" aria-hidden="true"><path d="m1 1.2 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></button>
    {open && <ul className="lang-list">{SUPPORTED_LOCALES.map((one) => <li key={one}><button type="button" lang={one} aria-current={one === locale || undefined} onClick={() => { setOpen(false); choose(one); button.current?.focus(); }}>{LOCALE_NAMES[one]}</button></li>)}</ul>}
  </div>;
}
/** The same choice as three buttons in a row, for the menu on a phone. */
export function LanguageRow() {
  const { t } = useSpeak(), { locale, choose } = useLanguage();
  return <div className="lang-row" role="group" aria-label={t('locale.label')}>{SUPPORTED_LOCALES.map((one) => <button key={one} type="button" lang={one} aria-pressed={one === locale} onClick={() => choose(one)}>{LOCALE_NAMES[one]}</button>)}</div>;
}
