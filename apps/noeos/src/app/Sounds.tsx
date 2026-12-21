import { useState } from 'react';
import { Icon, Over } from '../parts';
import { t } from '../say';
import { dropMix, families, keepMix, load, mixes, nameMix, pause, play, roomName, saveMix, setLevel, setMaster, useSound, type Levels, type Mix, type Sound } from './sound';

const full = (v: number) => ({ '--full': `${Math.round(v * 100)}%` }) as React.CSSProperties;
const alike = (a: Levels, b: Levels) => { const k = Object.keys(a) as Sound[]; return k.length === Object.keys(b).length && k.every((x) => a[x] === b[x]); };

/** One line to give something a name, then it is kept. */
export function Name({ first = '', label, says, onKeep, onLeave }: { first?: string; label: string; says: string; onKeep: (name: string) => void; onLeave: () => void }) {
  const [name, setName] = useState(first);
  return <form className="name-it" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onKeep(name); }}><input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onLeave(); } }} aria-label={label} placeholder={label} /><button className="btn small" disabled={!name.trim()}>{says}</button><button type="button" className="round" aria-label={t('Leave it')} onClick={onLeave}><Icon name="close" /></button></form>;
}

/** Many sounds at once, each at its own level, and mixes to come back to. */
export function Sounds({ onClose }: { onClose: () => void }) {
  const r = useSound(), [naming, setNaming] = useState<'new' | 'old'>(), all = mixes(r), at = all.find((m) => m.id === r.mix), mine = all.find((m) => m.own && m.id === r.mix), any = Object.keys(r.levels).length > 0;
  // A mix that was changed by hand is no longer that mix. If it was somebody's own, it can take the change.
  const [from, setFrom] = useState<Mix | undefined>(at), changed = !at && from?.own && r.own.some((m) => m.id === from.id) && !alike(from.levels, r.levels) ? from : undefined;
  return <Over className="drawer sounds" label={t('Sound')} onClose={onClose}><header><h2>{t('Sound')}</h2><button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header>
    <section className="sounds-all"><button className="btn aqua" disabled={!any} onClick={() => (r.on ? pause() : play())}><Icon name={r.on ? 'pause' : 'play'} />{r.on ? t('Pause') : t('Play')}</button><label><span>{any ? roomName(r) : t('Nothing chosen')}</span><input type="range" min="0" max="1" step=".01" value={r.master} style={full(r.master)} aria-label={t('All of it')} onChange={(e) => setMaster(Number(e.target.value))} /></label></section>
    <ul className="chips" aria-label={t('Mixes')}>{all.map((m) => <li key={m.id}><button aria-pressed={r.mix === m.id} onClick={() => { load(m); setFrom(m); setNaming(undefined); }}>{m.own ? m.name : t(m.name)}</button></li>)}</ul>
    {naming ? <Name first={naming === 'old' ? mine?.name : ''} label={t('Name of this mix')} says={t('Keep')} onLeave={() => setNaming(undefined)} onKeep={(n) => { if (naming === 'old' && mine) nameMix(mine.id, n); else saveMix(n); setNaming(undefined); }} />
      : <p className="sounds-do">{mine ? <><button className="btn clear small" onClick={() => setNaming('old')}>{t('Rename')}</button><button className="btn clear small" onClick={() => { if (confirm(t('Remove the mix “{name}”?', { name: mine.name }))) dropMix(mine.id); }}>{t('Remove')}</button></> : at || !any ? <span className="soft">{t('Press a sound below to add it. What you change can be kept under a name.')}</span> : <><button className="btn pale small" onClick={() => setNaming('new')}><Icon name="plus" />{t('Keep this mix')}</button>{changed && <button className="btn clear small" onClick={() => keepMix(changed.id)}>{t('Change “{name}” to this', { name: changed.name })}</button>}</>}</p>}
    {families.map((f) => <section key={f.name}><h3>{t(f.name)}</h3><ul className="sound-tiles">{f.all.map((x) => { const v = r.levels[x.id] ?? 0; return <li key={x.id} className={v ? 'on' : ''}><button aria-pressed={!!v} onClick={() => setLevel(x.id, v ? 0 : .5)}>{t(x.name)}</button><input type="range" min=".05" max="1" step=".05" value={v || .5} disabled={!v} style={full(((v || .5) - .05) / .95)} aria-label={t('How loud: {sound}', { sound: t(x.name) })} onChange={(e) => setLevel(x.id, Number(e.target.value))} /></li>; })}</ul></section>)}
    <p className="soft sounds-foot">{t('Every sound is made here, on your device, as it plays. It needs no connection and never comes round again.')}</p></Over>;
}
