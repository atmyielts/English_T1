// Questions copied straight from a spreadsheet: topic, question, right answer, then wrong ones.
import React, { useMemo, useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import type { Locale, Words } from '../types.ts';
import { Actions, Button, Choose, Dialog, Form, Input, LOCALES, Tag, useAct } from '../ui.tsx';
import { useWork } from './parts.tsx';

/** Cells of a pasted table. Excel quotes a cell that holds a line break or a quote. */
export function cellsOf(text: string): string[][] {
  const rows: string[][] = [[]]; let cell = '', quoted = false;
  for (let at = 0; at < text.length; at++) {
    const letter = text[at];
    if (quoted) { if (letter !== '"') cell += letter; else if (text[at + 1] === '"') { cell += '"'; at++; } else quoted = false; }
    else if (letter === '"' && !cell) quoted = true;
    else if (letter === '\t') { rows.at(-1)!.push(cell.trim()); cell = ''; }
    else if (letter === '\n') { rows.at(-1)!.push(cell.trim()); cell = ''; rows.push([]); }
    else if (letter !== '\r') cell += letter;
  }
  rows.at(-1)!.push(cell.trim());
  return rows.filter((row) => row.some(Boolean));
}
const YES = ['true', 'yes', 'верно', 'да', 'правда', 'to‘g‘ri', 'ha'], NO = ['false', 'no', 'неверно', 'нет', 'ложь', 'noto‘g‘ri', 'yo‘q'], plain = (text: string) => text.toLowerCase().replace(/[’'`ʻ]/g, '‘');
export interface Row { skill: string; stem: string; right: string; wrong: string[]; type: 'single_choice' | 'true_false' | 'short_answer'; ok: boolean }
export const rowsOf = (text: string, skill: string): Row[] => cellsOf(text).map(([topic = '', stem = '', right = '', ...rest]) => {
  const wrong = [...new Set(rest.filter((one) => one && one !== right))].slice(0, 9), said = plain(right);
  return { skill: topic || skill, stem, right, wrong, type: wrong.length ? 'single_choice' : YES.includes(said) || NO.includes(said) ? 'true_false' : 'short_answer', ok: Boolean((topic || skill) && stem && right) };
});
function question(row: Row, locale: Locale) {
  const word = (text: string): Words => ({ [locale]: text });
  if (row.type === 'true_false') return { skill: row.skill, type: row.type, points: 1, item: { stem: word(row.stem) }, answer: { value: YES.includes(plain(row.right)) } };
  if (row.type === 'short_answer') return { skill: row.skill, type: row.type, points: 1, item: { stem: word(row.stem) }, answer: { accept: row.right.split('/').map((one) => one.trim()).filter(Boolean) } };
  // The right answer stands first in the table; it must not stand first in every question.
  const texts = [row.right, ...row.wrong].map((text) => ({ text, at: Math.random() })).sort((a, b) => a.at - b.at).map((one) => one.text), ids = 'abcdefghij';
  return { skill: row.skill, type: row.type, points: 1, item: { stem: word(row.stem), options: texts.map((text, index) => ({ id: ids[index], text: word(text) })) }, answer: { correct: [ids[texts.indexOf(row.right)]] } };
}

export function Paste({ skills, close, done }: { skills: string[]; close: () => void; done: () => Promise<void> }) {
  const { t, code, locale: mine } = useSpeak(), { call } = useWork(), act = useAct(), [text, setText] = useState(''), [skill, setSkill] = useState(''), [locale, setLocale] = useState<Locale>(mine), rows = useMemo(() => rowsOf(text, skill), [text, skill]), bad = rows.filter((row) => !row.ok).length;
  return <Dialog title={t('w.paste')} close={close} wide><p className="hint">{t('w.paste.text')}</p><div className="w-table-box"><table className="w-table w-sample"><thead><tr>{(['w.skill', 'w.q.stem', 'w.answer.right', 'w.paste.wrong', 'w.paste.wrong'] as const).map((key, index) => <th key={index}>{t(key)}{index > 2 && ` ${index - 2}`}</th>)}</tr></thead></table></div>
    <Form act={act} onSubmit={async () => { await call('questions/batch', 'POST', { questions: rows.map((row) => question(row, locale)) }); await done(); }}>
      <Input long={8} name="questions" label={t('w.paste.table')} required value={text} set={setText}/><Input name="skill" label={t('w.paste.skill')} hint={t('w.paste.skill.hint')} list="paste-skills" value={skill} set={setSkill}/><datalist id="paste-skills">{skills.map((id) => <option key={id} value={id}>{code('skill', id)}</option>)}</datalist><Choose name="locale" label={t('locale.label')} value={locale} set={setLocale} options={LOCALES.map((id) => [id, code('lang', id)] as const)}/>
      {rows.length > 0 && <div className="wide w-table-box w-pasted"><table className="w-table"><thead><tr><th>#</th><th>{t('w.q.stem')}</th><th>{t('w.answer.right')}</th><th>{t('w.q.type')}</th></tr></thead><tbody>{rows.slice(0, 100).map((row, index) => <tr key={index}><td>{index + 1}</td><td>{row.stem || '–'}<small>{row.skill && code('skill', row.skill)}</small></td><td data-name={t('w.answer.right')}>{row.right || '–'}</td><td data-name={t('w.q.type')}>{row.ok ? code('type', row.type) : <Tag tone="bad">{t('w.paste.bad')}</Tag>}</td></tr>)}</tbody></table></div>}
      {bad > 0 && <p className="wide late" role="status">{t('w.paste.bad.count', { count: bad })}</p>}{rows.length > 300 && <p className="wide late" role="status">{t('w.paste.max')}</p>}
      <Actions><Button type="submit" tone="main" disabled={act.busy || !rows.length || bad > 0 || rows.length > 300}>{t('w.paste.add', { count: rows.length })}</Button></Actions></Form></Dialog>;
}
