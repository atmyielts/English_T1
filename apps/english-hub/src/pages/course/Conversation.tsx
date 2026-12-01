import { useEffect, useRef, useState } from 'react';
import { guidedDialogues, resolveDialogue } from '../../../../../supabase/functions/_shared/english-guided-dialogues';
import { useT } from '../../i18n';
import type { CefrLevel } from '../../lib/skills';
import { Panel } from '../../ui/kit';

export function ReplayRecorder() {
  const t = useT();
  const mounted = useRef(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const urls = useRef<string[]>([]);
  const [clips, setClips] = useState<string[]>([]);
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'error'>('idle');

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.clearTimeout(timer.current);
      const active = recorder.current;
      if (active && active.state !== 'inactive') active.stop();
      active?.stream.getTracks().forEach((track) => track.stop());
      urls.current.forEach((url) => URL.revokeObjectURL(url));
      urls.current = [];
    };
  }, []);

  async function start() {
    setState('starting');
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const active = new MediaRecorder(stream);
      recorder.current = active;
      const chunks: BlobPart[] = [];
      let failed = false;
      active.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      active.onstop = () => {
        window.clearTimeout(timer.current);
        active.stream.getTracks().forEach((track) => track.stop());
        if (recorder.current === active) recorder.current = null;
        if (!mounted.current) return;
        if (failed) {
          setState('error');
          return;
        }
        if (chunks.length) {
          if (urls.current.length === 2) URL.revokeObjectURL(urls.current.shift()!);
          urls.current.push(URL.createObjectURL(new Blob(chunks, { type: active.mimeType })));
          setClips([...urls.current]);
        }
        setState('idle');
      };
      active.onerror = () => {
        failed = true;
        if (active.state !== 'inactive') active.stop();
        active.stream.getTracks().forEach((track) => track.stop());
        setState('error');
      };
      active.start();
      setState('recording');
      timer.current = window.setTimeout(() => {
        if (active.state !== 'inactive') active.stop();
      }, 90_000);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      if (mounted.current) setState('error');
    }
  }

  return (
    <div className="course-recordings">
      <p className="hint">{t('course.recording')}</p>
      <button type="button" className="en-button-quiet" disabled={state === 'starting'}
        onClick={() => {
          if (state !== 'recording') void start();
          else if (recorder.current?.state === 'recording') recorder.current.stop();
        }}>
        {t(state === 'recording' ? 'course.stop' : 'course.record')}
      </button>
      {state === 'error' && <p className="error" role="status">{t('course.micError')}</p>}
      {clips.map((url, index) => (
        <label key={url}>
          <span>{t(clips.length === 2 && index === 0 ? 'course.before' : 'course.after')}</span>
          <audio controls src={url} />
        </label>
      ))}
    </div>
  );
}

export function CourseConversation({ lines, notes }: { lines: string[]; notes: string[] }) {
  const t = useT();
  const [turn, setTurn] = useState(0);
  const [clarified, setClarified] = useState(false);
  return (
    <Panel title={t('course.conversation')}>
      <p className="en-passage" lang="en" aria-live="polite">{lines[turn]}</p>
      {clarified && <p lang="en" role="status">{notes[turn]}</p>}
      <p className="hint">{t('course.hint')}</p>
      <div className="en-row">
        {!clarified && <button className="en-button-quiet" type="button" onClick={() => setClarified(true)}>{t('course.clarify')}</button>}
        <button className="en-button-quiet" type="button" onClick={() => {
          setTurn((turn + 1) % lines.length);
          setClarified(false);
        }}>{t(turn === lines.length - 1 ? 'course.restart' : 'course.continue')}</button>
      </div>
    </Panel>
  );
}

export function BranchingConversation({ level, complete }: { level: CefrLevel; complete: (path: number[] | undefined) => void }) {
  const t = useT();
  const scenario = guidedDialogues[level];
  const [path, setPath] = useState<number[]>([]);
  const [exchange, setExchange] = useState<{ said: string; reply: string } | null>(null);
  const current = resolveDialogue(level, path)!;
  return <Panel title={scenario.title}>
    <p className="hint" lang="en">{scenario.goal}</p>
    <div aria-live="polite">
      {exchange && <p lang="en"><strong>{t('pathway.youSaid')}</strong> {exchange.said}</p>}
      {exchange && exchange.reply !== current.line && <p lang="en">{exchange.reply}</p>}
      <p className="en-passage" lang="en">{current.line}</p>
    </div>
    {current.finish ? <p role="status">{t('pathway.dialogueComplete')}</p> :
      <div className="course-dialogue-choices">{path.length < 12 && current.choices.map((choice, index) =>
        <button className="en-button-quiet" key={choice.label} type="button" lang="en" onClick={() => {
          const next = [...path, index];
          setExchange({ said: choice.label, reply: choice.response });
          setPath(next);
          if (resolveDialogue(level, next)?.finish) complete(next);
        }}>{choice.label}</button>,
      )}</div>}
    {path.length > 0 && <button className="en-button-quiet" type="button" onClick={() => {
      setPath([]); setExchange(null); complete(undefined);
    }}>{t('course.restart')}</button>}
  </Panel>;
}
