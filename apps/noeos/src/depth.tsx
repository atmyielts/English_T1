export type Room = { id: string; full: number; name?: string };

/** What you know, at a glance: one slim bar for each idea, filling up as the idea is proved. */
export function Depth({ rooms, onPick, picked, className = '', label }: { rooms: Room[]; onPick?: (id: string) => void; picked?: string; className?: string; label?: string }) {
  const says = label ?? `${rooms.length} ideas, ${rooms.filter((r) => r.full > .5).length} of them held`;
  const bar = (r: Room) => <i><b style={{ transform: `scaleY(${Math.max(.04, r.full)})` }} /></i>;
  return <div className={`depth ${className}`} role={onPick ? 'group' : 'img'} aria-label={says}>
    {rooms.map((r) => onPick ? <button key={r.id} aria-pressed={picked === r.id} aria-label={`${r.name}, ${Math.round(r.full * 100)}% known`} title={r.name} onClick={() => onPick(r.id)}>{bar(r)}</button> : <span key={r.id}>{bar(r)}</span>)}
  </div>;
}
