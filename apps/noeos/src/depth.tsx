import { many, t } from './say';

export type Room = { id: string; full: number; name?: string };

/** What you know, at a glance: one slim bar for each idea, filling up as the idea is proved. */
export function Depth({ rooms, onPick, picked, className = '', label }: { rooms: Room[]; onPick?: (id: string) => void; picked?: string; className?: string; label?: string }) {
  const says = label ?? t('{ideas}, {held} of them held', { ideas: many(rooms.length, 'idea', 'ideas'), held: rooms.filter((r) => r.full > .5).length });
  const bar = (r: Room) => <i><b style={{ transform: `scaleY(${Math.max(.04, r.full)})` }} /></i>;
  return <div className={`depth ${className}`} role={onPick ? 'group' : 'img'} aria-label={says}>
    {rooms.map((r) => onPick ? <button key={r.id} aria-pressed={picked === r.id} aria-label={t('{idea}, {n}% known', { idea: r.name ?? '', n: Math.round(r.full * 100) })} title={r.name} onClick={() => onPick(r.id)}>{bar(r)}</button> : <span key={r.id}>{bar(r)}</span>)}
  </div>;
}
