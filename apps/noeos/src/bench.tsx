// Only while developing: every tool on one page at /bench, or one of them at /bench?t=its-id. Never part of a build.
import { useState } from 'react';
import type { Tool, ToolData } from './tools/types';
import './app/app.css';
import './app/room.css';
import './app/night.css';
const files = import.meta.glob<Record<string, unknown>>('./tools/*.tsx', { eager: true });
const all = Object.values(files).flatMap((m) => Object.values(m)).flatMap((x) => (Array.isArray(x) ? x : [x])).filter((x): x is Tool => !!x && typeof x === 'object' && 'View' in x && 'make' in x);
function One({ tool }: { tool: Tool }) {
  const [data, set] = useState<ToolData>(tool.make), [log, setLog] = useState<string[]>([]);
  return <section style={{ margin: '0 auto 3rem', maxWidth: '46rem', background: 'var(--sheet)', padding: '1.5rem', borderRadius: 'var(--r-xl)' }}><h2 style={{ fontSize: '1.4rem' }}>{tool.name}</h2><p className="soft">{tool.what}</p><section className="tool" aria-label={tool.name}><tool.View data={data} set={(d) => set(JSON.parse(JSON.stringify(d)))} proof={(p) => setLog((l) => [JSON.stringify(p), ...l].slice(0, 4))} /></section><output className="soft" style={{ whiteSpace: 'pre-wrap', fontSize: '.8rem' }}>{log.join('\n')}</output></section>;
}
export default function Bench() { const want = new URLSearchParams(location.search).get('t'); return <main style={{ padding: '2rem 1rem' }}>{all.filter((x) => !want || x.id === want).map((x) => <One key={x.id} tool={x} />)}</main>; }
