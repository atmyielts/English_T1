import { useEffect, useId, useRef, useState } from 'react';
import {
  buildCardText,
  buildShareLink,
  buildShareMessage,
  buildTelegramShareHref,
  dialogText,
  normalizeResult,
  type ResultShareInput,
  type ShareCardFormat,
  type ShareLocale,
} from './content.ts';
import { renderResultCard, type CardArt } from './render.ts';
import './result-share.css';

export type ShareChannel = 'native' | 'download' | 'telegram' | 'copy';

type Status = 'idle' | 'making' | 'ready' | 'failed' | 'shared' | 'downloaded' | 'copied' | 'copyFailed';

type Props = {
  result: ResultShareInput;
  locale: ShareLocale;
  art: CardArt;
  /** Called once per share action, for journey measurement. */
  onShare?: (channel: ShareChannel, format: ShareCardFormat) => void;
  /** Where the link points; defaults to the result's own app. */
  destination?: string;
  className?: string;
};

const download = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

/**
 * "Share result" button with a dialog: the card (Story 1080×1920 or Square
 * 1080×1080), drawn on this device, then shared as an image (Web Share),
 * downloaded, sent to Telegram as a link, or copied as a link.
 */
export const ShareResultCard = ({ result, locale, art, onShare, destination, className }: Props) => {
  const safe = normalizeResult(result);
  const text = dialogText(locale);
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<ShareCardFormat>('story');
  const [status, setStatus] = useState<Status>('idle');
  // The image remembers the size it was drawn at, so a switch never shows or saves the previous size.
  const [image, setImage] = useState<{ blob: Blob; url: string; format: ShareCardFormat; key: string } | null>(null);
  const [canShareFiles, setCanShareFiles] = useState(false);
  const key = safe ? JSON.stringify(safe) : '';

  useEffect(() => {
    if (!open || !safe) return;
    let cancelled = false;
    setStatus('making');
    renderResultCard(buildCardText(safe, locale), format, art)
      .then((blob) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        setImage((previous) => {
          if (previous) URL.revokeObjectURL(previous.url);
          return { blob, url, format, key: `${key}:${locale}` };
        });
        try {
          const file = new File([blob], 'schood.png', { type: 'image/png' });
          setCanShareFiles(Boolean(navigator.canShare?.({ files: [file] })) && typeof navigator.share === 'function');
        } catch {
          setCanShareFiles(false);
        }
        setStatus('ready');
      })
      .catch(() => { if (!cancelled) setStatus('failed'); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, format, key, locale]);

  useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);

  if (!safe) return null;

  const link = buildShareLink(safe, destination);
  const message = buildShareMessage(safe, locale);
  const current = image && image.format === format && image.key === `${key}:${locale}` && status !== 'making' ? image : null;
  const filename = `schood-${safe.kind.replace('_', '-')}-${format}.png`;
  const busy = !current;

  const show = () => {
    setOpen(true);
    dialog.current?.showModal?.();
  };
  const close = () => {
    dialog.current?.close?.();
    setOpen(false);
  };

  const shareImage = async () => {
    if (!current) return;
    try {
      const file = new File([current.blob], filename, { type: 'image/png' });
      await navigator.share({ files: [file], text: `${message} ${link}` });
      setStatus('shared');
      onShare?.('native', format);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      // Not allowed here (some in-app browsers): fall back to a download.
      download(current.blob, filename);
      setStatus('downloaded');
      onShare?.('download', format);
    }
  };
  const saveImage = () => {
    if (!current) return;
    download(current.blob, filename);
    setStatus('downloaded');
    onShare?.('download', format);
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setStatus('copied');
      onShare?.('copy', format);
    } catch {
      setStatus('copyFailed');
    }
  };

  const note = status === 'making' ? text.making
    : status === 'failed' ? text.failed
    : status === 'shared' ? text.shared
    : status === 'downloaded' ? text.downloaded
    : status === 'copied' ? text.copied
    : status === 'copyFailed' ? text.copyFailed
    : '';

  return (
    <>
      <button type="button" className={`sr-trigger ${className ?? ''}`.trim()} onClick={show} aria-haspopup="dialog" data-testid="result-share-open">
        <span aria-hidden="true">↗</span> {text.button}
      </button>
      <dialog ref={dialog} className="sr-dialog" aria-labelledby={titleId} onClose={() => setOpen(false)} data-testid="result-share-dialog">
        <div className="sr-head">
          <h2 id={titleId}>{text.title}</h2>
          <button type="button" className="sr-close" onClick={close} aria-label={text.close}>✕</button>
        </div>
        <div className="sr-formats" role="radiogroup" aria-label={text.format}>
          {(['story', 'square'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={format === value}
              className={format === value ? 'is-active' : ''}
              onClick={() => setFormat(value)}
            >
              {value === 'story' ? text.story : text.square}
            </button>
          ))}
        </div>
        <div className={`sr-preview is-${format}`}>
          {current
            ? <img src={current.url} alt={text.preview} data-testid="result-share-image" data-format={current.format} />
            : <span className="sr-skeleton" aria-hidden="true" />}
        </div>
        <div className="sr-actions">
          {canShareFiles ? <button type="button" className="sr-primary" onClick={() => void shareImage()} disabled={busy}>{text.share}</button> : null}
          <button type="button" className={canShareFiles ? '' : 'sr-primary'} onClick={saveImage} disabled={busy}>{text.download}</button>
          <a className="sr-button" href={buildTelegramShareHref(link, message)} target="_blank" rel="noopener noreferrer" onClick={() => onShare?.('telegram', format)}>
            {text.telegram}
          </a>
        </div>
        <div className="sr-link">
          <input readOnly value={link} aria-label={text.copy} onFocus={(event) => event.currentTarget.select()} data-testid="result-share-link" />
          <button type="button" onClick={() => void copyLink()}>{text.copy}</button>
        </div>
        <p className={status === 'failed' ? 'sr-note is-error' : 'sr-note'} role="status" aria-live="polite">{note}</p>
        <p className="sr-fine">
          {text.privacy}
          {safe.kind === 'placement' && ['B1', 'B2', 'C1', 'C2'].includes(safe.level) ? ` ${text.ieltsGuide}` : ''}
        </p>
      </dialog>
    </>
  );
};
