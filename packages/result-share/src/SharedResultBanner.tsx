import { useEffect } from 'react';
import { buildArrivalText, readSharedResult, withShareAttribution, type ResultShareInput, type ResultShareKind, type ShareLocale } from './content.ts';
import './result-share.css';

type Props = {
  /** The kind of card this app's links carry; other kinds are ignored. */
  kind: ResultShareKind;
  locale: ShareLocale;
  /** The page's query string (location.search). */
  search: string;
  /** The app's sign-up link; share attribution is added here. */
  signUpHref: string;
  /** Called once when a valid shared result is shown (journey measurement). */
  onArrive?: (result: ResultShareInput) => void;
  onStart?: (result: ResultShareInput) => void;
};

/**
 * What a friend sees after tapping a shared card: whose result it was (no
 * name, just the result) and one button to sign up and try it, with the
 * share attribution carried into sign-up.
 */
export const SharedResultBanner = ({ kind, locale, search, signUpHref, onArrive, onStart }: Props) => {
  const result = readSharedResult(search, kind);
  const key = result ? JSON.stringify(result) : '';

  useEffect(() => {
    if (result) onArrive?.(result);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!result) return null;
  const text = buildArrivalText(result, locale);
  return (
    <aside className="sr-arrival" aria-labelledby="sr-arrival-title" data-testid="result-share-arrival">
      <div>
        <h2 id="sr-arrival-title">{text.title}</h2>
        <p>{text.body}</p>
      </div>
      <a className="sr-arrival-cta" href={withShareAttribution(signUpHref, kind)} onClick={() => onStart?.(result)}>
        {text.cta}
      </a>
    </aside>
  );
};
