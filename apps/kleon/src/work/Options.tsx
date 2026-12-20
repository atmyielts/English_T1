// Answers to choose from, with a mark beside the right one; what the mark means depends on the question.
import React, { type ReactNode } from 'react';
import { useSpeak } from '../i18n/index.ts';
import type { Option } from '../types.ts';
import { Button, WordsInput } from '../ui.tsx';

const LETTERS = 'abcdefghijklmno';
const free = (options: Option[]) => [...LETTERS].find((letter) => !options.some((row) => row.id === letter)) ?? `o${options.length + 1}`;
export function Options({ name, label, options, set, mark, max = 10 }: { name: string; label: string; options: Option[]; set: (options: Option[]) => void; mark?: (option: Option, index: number) => ReactNode; max?: number }) {
  const { t } = useSpeak();
  return <fieldset className="wide w-options"><legend className="label">{label}</legend>{options.map((row, index) => <div key={row.id}>{mark?.(row, index)}<WordsInput name={`${name}[${index}].text`} label={`${index + 1}`} value={row.text} set={(text) => set(options.map((one, at) => at === index ? { ...one, text } : one))}/>{options.length > 2 && <Button small tone="quiet" aria-label={`${t('ui.remove')}: ${index + 1}`} onClick={() => set(options.filter((_, at) => at !== index))}>×</Button>}</div>)}{options.length < max && <Button small onClick={() => set([...options, { id: free(options), text: {} }])}>{t('ui.add')}</Button>}</fieldset>;
}
