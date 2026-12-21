import React from 'react';
import { useSpeak, type Key } from '../i18n/index.ts';
/** Questions that open one at a time. */
export const Asked = ({ rows }: { rows: readonly (readonly [Key, Key])[] }) => { const { t } = useSpeak(); return <div className="asked-list">{rows.map(([ask, answer]) => <details key={ask} name="asked"><summary>{t(ask)}<i aria-hidden="true"/></summary><p>{t(answer)}</p></details>)}</div>; };
