// Films, sound, pictures and files, wherever they live. Content holds plain links; this file
// alone knows how each place plays inside our page. When we host media ourselves, its links
// are ordinary files and already work here.
import './media.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSpeak } from './i18n/index.ts';
import { cx } from './ui.tsx';

export type Media =
  /** YouTube tells us the second it is at, so questions can stop it. */
  | { kind: 'youtube'; id: string; start: number; name: string }
  /** Plays inside the page, but keeps to itself what is being watched. */
  | { kind: 'frame'; src: string; name: string; shape: 'film' | 'page' }
  | { kind: 'film' | 'sound'; src: string; name: string }
  /** Opens in its own tab. */
  | { kind: 'link'; src: string; name: string };

const seconds = (value: string | null): number => {
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(value ?? '');
  return parts ? Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0) : 0;
};
/** What a link is. Never throws: an address nobody knows is simply a link. */
export function mediaOf(link: string): Media {
  let url: URL;
  try { url = new URL(link); } catch { return { kind: 'link', src: link, name: '' }; }
  const host = url.hostname.replace(/^(www|m|music)\./, ''), path = url.pathname, name = host;
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const id = host === 'youtu.be' ? path.slice(1).split('/')[0] : url.searchParams.get('v') ?? /^\/(?:embed|shorts|live|v)\/([\w-]+)/.exec(path)?.[1] ?? '';
    if (/^[\w-]{11}$/.test(id)) return { kind: 'youtube', id, start: seconds(url.searchParams.get('t') ?? url.searchParams.get('start')), name: 'YouTube' };
  }
  if (host === 'drive.google.com') {
    const id = /\/file\/d\/([\w-]+)/.exec(path)?.[1] ?? url.searchParams.get('id');
    if (id) return { kind: 'frame', src: `https://drive.google.com/file/d/${id}/preview`, name: 'Google Drive', shape: 'film' };
  }
  if (host === 'docs.google.com') {
    const [, type, id] = /\/(presentation|document|spreadsheets)\/d\/([\w-]+)/.exec(path) ?? [];
    if (id) return { kind: 'frame', src: `https://docs.google.com/${type}/d/${id}/${type === 'presentation' ? 'embed' : 'preview'}`, name: 'Google Docs', shape: type === 'presentation' ? 'film' : 'page' };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const [, id, secret] = /\/(?:video\/)?(\d+)(?:\/(\w+))?/.exec(path) ?? [], hash = secret ?? url.searchParams.get('h');
    if (id) return { kind: 'frame', src: `https://player.vimeo.com/video/${id}${hash ? `?h=${hash}` : ''}`, name: 'Vimeo', shape: 'film' };
  }
  if (host === 'rutube.ru') {
    const id = /\/(?:video|play\/embed)\/(?:private\/)?(\w+)/.exec(path)?.[1];
    if (id) return { kind: 'frame', src: `https://rutube.ru/play/embed/${id}`, name: 'Rutube', shape: 'film' };
  }
  if (host === 'loom.com') {
    const id = /\/(?:share|embed)\/(\w+)/.exec(path)?.[1];
    if (id) return { kind: 'frame', src: `https://www.loom.com/embed/${id}`, name: 'Loom', shape: 'film' };
  }
  if (/\.(mp4|webm|mov|m4v|ogv)$/i.test(path)) return { kind: 'film', src: link, name };
  if (/\.(mp3|m4a|aac|ogg|oga|wav)$/i.test(path)) return { kind: 'sound', src: link, name };
  if (/\.pdf$/i.test(path)) return { kind: 'frame', src: link, name: 'PDF', shape: 'page' };
  return { kind: 'link', src: link, name };
}
/** A picture shared from Google Drive has a page for an address; this is the picture itself. */
export function pictureOf(link: string): string {
  const id = /^https:\/\/drive\.google\.com\/(?:file\/d\/([\w-]+)|(?:open|uc)\?(?:.*&)?id=([\w-]+))/.exec(link);
  return id ? `https://drive.google.com/thumbnail?id=${id[1] ?? id[2]}&sz=w1600` : link;
}
export const clockOf = (value: number) => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;

const Play = () => <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5A.8.8 0 0 0 8 5.2Z" fill="currentColor"/></svg>;
export const OpenOutside = ({ href, name }: { href: string; name: string }) => { const { t } = useSpeak(); return <a className="media-out" href={href} target="_blank" rel="noreferrer">{name ? t('media.open', { name }) : t('ui.open')} ↗</a>; };

/** Counts the seconds really played. Jumping ahead does not count; watching again adds nothing. */
function useWatching(before: number, report?: (percent: number) => void) {
  const seen = useRef<Set<number> | null>(null), last = useRef(-1), told = useRef(before);
  return useCallback((at: number, length: number) => {
    if (!(length > 0)) return;
    // Someone who comes back keeps what they had, from the start of the film.
    if (!seen.current) seen.current = new Set(Array.from({ length: Math.floor((before / 100) * length) }, (_, index) => index));
    const step = at - last.current;
    if (last.current >= 0 && step > 0 && step < 4) for (let second = Math.floor(last.current); second <= at; second++) seen.current.add(second);
    last.current = at;
    const percent = Math.min(100, Math.round((seen.current.size / Math.max(1, Math.floor(length))) * 100));
    if (percent > told.current) { told.current = percent; report?.(percent); }
  }, [report]);
}

export interface FilmProps {
  url: string; title: string;
  /** Share already watched, so it goes on from there. */
  before?: number;
  watched?: (percent: number) => void;
  at?: (second: number) => void;
  /** True holds the film still, for a question. */
  hold?: boolean;
  /** Called once we know whether this place tells us what is being watched. */
  tells?: (value: boolean) => void;
}

function YouTube({ media, title, before = 0, watched, at, hold, tells }: FilmProps & { media: Extract<Media, { kind: 'youtube' }> }) {
  const { t, locale } = useSpeak(), [on, setOn] = useState(false), frame = useRef<HTMLIFrameElement>(null), heard = useRef(false), length = useRef(0), from = useRef(before), watch = useWatching(before, watched);
  const say = useCallback((message: object) => frame.current?.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...message }), 'https://www.youtube-nocookie.com'), []);
  const order = useCallback((func: string, args: unknown[] = []) => say({ event: 'command', func, args }), [say]);
  const calls = useRef({ watch, at, tells }); calls.current = { watch, at, tells };
  useEffect(() => {
    if (!on) return;
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || typeof event.data !== 'string') return;
      let info: { currentTime?: number; duration?: number } | undefined;
      try { info = (JSON.parse(event.data) as { info?: typeof info }).info; } catch { return; }
      if (typeof info?.duration === 'number' && info.duration > 0) {
        length.current = info.duration;
        // Goes on from where the person stopped last time.
        if (from.current > 2 && from.current < 95) { order('seekTo', [(from.current / 100) * info.duration, true]); from.current = 0; }
      }
      if (typeof info?.currentTime !== 'number') return;
      if (!heard.current) { heard.current = true; calls.current.tells?.(true); }
      calls.current.watch(info.currentTime, length.current); calls.current.at?.(info.currentTime);
    };
    addEventListener('message', listen);
    // The player answers only after it has been greeted, and it may be slow to wake up.
    const hello = setInterval(() => { if (heard.current) clearInterval(hello); else say({ event: 'listening' }); }, 500);
    const silent = setTimeout(() => { if (!heard.current) calls.current.tells?.(false); }, 9000);
    return () => { removeEventListener('message', listen); clearInterval(hello); clearTimeout(silent); };
  }, [on]);
  useEffect(() => { if (heard.current) order(hold ? 'pauseVideo' : 'playVideo'); }, [hold]);
  const query = new URLSearchParams({ autoplay: '1', enablejsapi: '1', rel: '0', playsinline: '1', hl: locale, origin: location.origin, ...(media.start ? { start: String(media.start) } : {}) });
  return on
    // YouTube refuses to play without knowing the site. Only its name is sent, never this page's address.
    ? <iframe ref={frame} title={title} src={`https://www.youtube-nocookie.com/embed/${media.id}?${query}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>
    : <button type="button" className="media-poster" aria-label={`${t('media.play')}: ${title}`} onClick={() => setOn(true)}><img src={`https://i.ytimg.com/vi/${media.id}/hqdefault.jpg`} alt="" loading="lazy" referrerPolicy="no-referrer"/><span className="media-play"><Play/></span></button>;
}

function OwnFile({ media, title, before = 0, watched, at, hold, tells }: FilmProps & { media: Extract<Media, { kind: 'film' | 'sound' }> }) {
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null), watch = useWatching(before, watched), was = useRef(false);
  useEffect(() => { tells?.(true); }, []);
  useEffect(() => { const film = ref.current; if (!film) return; if (hold) { was.current = !film.paused; film.pause(); } else if (was.current) { was.current = false; void film.play().catch(() => undefined); } }, [hold]);
  const props = { ref, src: media.src, controls: true, preload: 'metadata', 'aria-label': title, onTimeUpdate: () => { const film = ref.current!; watch(film.currentTime, film.duration); at?.(film.currentTime); }, onLoadedMetadata: () => { const film = ref.current!; if (before > 2 && before < 95 && Number.isFinite(film.duration)) film.currentTime = (before / 100) * film.duration; } };
  return media.kind === 'sound' ? <audio {...props}/> : <video {...props} playsInline/>;
}

/** Plays a link inside the page where the place allows it, and always offers the way out. */
export function Film(props: FilmProps) {
  const { t } = useSpeak(), media = mediaOf(props.url), told = useRef(props.tells); told.current = props.tells;
  useEffect(() => { if (media.kind === 'frame' || media.kind === 'link') told.current?.(false); }, [props.url]);
  if (media.kind === 'link') return <a className="media-card" href={media.src} target="_blank" rel="noreferrer"><span className="media-play"><Play/></span><span><strong>{props.title || t('media.film')}</strong><small>{t('media.outside', { name: media.name })}</small></span></a>;
  return <div className={cx('media', media.kind === 'sound' ? 'sound' : media.kind === 'frame' && media.shape === 'page' ? 'page' : 'film')}>
    <div className="media-frame">{media.kind === 'youtube' ? <YouTube key={media.id} {...props} media={media}/> : media.kind === 'frame' ? <iframe title={props.title} src={media.src} loading="lazy" allow="autoplay; encrypted-media; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/> : <OwnFile key={media.src} {...props} media={media}/>}</div>
    <OpenOutside href={props.url} name={media.name}/>
  </div>;
}
/** A document: shown in the page where it can be, with a link beside it. */
export function FileView({ url, title }: { url: string; title: string }) {
  const { t } = useSpeak(), [open, setOpen] = useState(false), media = mediaOf(url), inside = media.kind === 'frame';
  return <div className="media-file"><div><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"/></svg><strong>{title}<small>{media.name}</small></strong>
    {inside && <button type="button" className="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>{t(open ? 'ui.close' : 'media.here')}</button>}<a className="btn small" href={url} target="_blank" rel="noreferrer">{t('ui.open')} ↗</a></div>
    {open && inside && <iframe title={title} src={media.src} referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>}</div>;
}
