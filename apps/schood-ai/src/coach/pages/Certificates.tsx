import { useState } from 'react';
import { Award, Copy, ShieldCheck, Trash2 } from 'lucide-react';
import { ApiError, ApiErrorState, Badge, Button, Card, EmptyState, LoadingState, PageHeader, useI18n, useSession, useT } from '../../core/index.ts';
import { coachApi } from '../api.ts';
import { dateText, Loaded, useLoad } from '../ui.tsx';
import { SignedOut } from './common.tsx';

// Certificates of the earlier subject coaches: mine, and the public check anyone can
// open from a share link.

export function CoachVerify({ params }: { params: Record<string, string> }) {
  const t = useT(), { locale } = useI18n();
  const state = useLoad(() => coachApi.verify(params.code), [params.code]);
  if (state.error instanceof ApiError && state.error.status === 404) return <EmptyState title={t('coach.verify.missing')} lead={t('coach.verify.missingLead')}/>;
  if (state.error) return <ApiErrorState error={state.error} onRetry={state.reload}/>;
  if (state.loading || !state.data) return <LoadingState/>;
  const cert = state.data.certificate, l = locale as 'en';
  return <div className="flex min-w-0 flex-col gap-4">
    <Card className="flex flex-col gap-3 border-2" style={{ borderColor: cert.accent && /^#[0-9a-f]{6}$/i.test(cert.accent) ? cert.accent : undefined }}>
      <p className="m-0 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gray-600"><ShieldCheck size={16} aria-hidden="true"/>{t('coach.verify.eyebrow')}</p>
      <h1 className="m-0 font-display text-3xl font-bold">{cert.display_name}</h1>
      <p className="m-0 text-lg">{cert.title?.[l] ?? cert.level} · <b>{cert.coach[l] ?? cert.coach.en}</b></p>
      {cert.revoked ? <Badge tone="danger">{t('coach.verify.revoked')}</Badge> : <Badge tone="lime">{t('coach.verify.valid')}</Badge>}
      <p className="m-0 text-sm text-gray-700">{t('coach.verify.issued', { date: dateText(cert.issued_at, locale), code: cert.code })}</p>
      {cert.results.length > 0 && <div>
        <p className="m-0 text-sm font-semibold">{t('coach.verify.results', { rubric: cert.rubric?.[l] ?? '' })}</p>
        <ul className="m-0 pl-5 text-sm">{cert.results.map((result, index) => <li key={index}>{dateText(result.at, locale)}: <b>{result.label ?? '—'}</b></li>)}</ul>
      </div>}
      <p className="m-0 text-xs leading-5 text-gray-600">{t('coach.verify.note')}</p>
    </Card>
  </div>;
}

export function CoachCertificates() {
  const t = useT(), { locale } = useI18n(), session = useSession();
  const state = useLoad(() => session.status === 'signed_in' ? coachApi.certificates() : Promise.reject(new Error('signed out')), [session.status]);
  const [copied, setCopied] = useState<string | null>(null);
  if (session.status !== 'signed_in') return <SignedOut/>;
  return <div className="flex min-w-0 flex-col gap-4">
    <PageHeader eyebrow={t('coach.eyebrow')} title={t('coach.cert.title')} lead={t('coach.cert.lead')}/>
    <Loaded state={state}>{(data) => data.certificates.length ? <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {data.certificates.map((cert) => <li key={cert.id}><Card className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><b className="inline-flex items-center gap-2"><Award size={18} aria-hidden="true"/>{cert.coach} · {cert.level_label}</b>{cert.revoked && <Badge tone="danger">{t('coach.verify.revoked')}</Badge>}</div>
        <p className="m-0 text-sm text-gray-600">{dateText(cert.issued_at, locale)} · {cert.code}</p>
        {!cert.revoked && <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon={<Copy size={14} aria-hidden="true"/>} onClick={async () => { try { await navigator.clipboard.writeText(cert.url); setCopied(cert.id); } catch { setCopied(null); } }}>{copied === cert.id ? t('coach.cert.copied') : t('coach.cert.copy')}</Button>
          <Button size="sm" variant="danger" icon={<Trash2 size={14} aria-hidden="true"/>} onClick={async () => { await coachApi.revoke(cert.id); state.reload(); }}>{t('coach.cert.revoke')}</Button>
        </div>}
      </Card></li>)}
    </ul> : <EmptyState title={t('coach.cert.empty')} lead={t('coach.cert.emptyLead')}/>}</Loaded>
  </div>;
}
