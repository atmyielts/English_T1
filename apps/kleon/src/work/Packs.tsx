// Ready packs: everything for one job, added in one go and then changed by the company.
import React from 'react';
import { useSpeak } from '../i18n/index.ts';
import { PACKS } from '../packs/counts.ts';
import { navigate } from '../router.tsx';
import { Button, Trouble, useAct } from '../ui.tsx';
import { useWork } from './parts.tsx';

const FILES = { talks: () => import('../packs/talks.ts'), warehouse: () => import('../packs/warehouse.ts'), bank: () => import('../packs/bank.ts'), shop: () => import('../packs/shop.ts') };
/** `talks`: conversations need a server that knows them. */
export function Packs({ talks, done }: { talks?: boolean; done?: () => void }) {
  const { t, locale } = useSpeak(), { call, to, home } = useWork(), act = useAct();
  const add = (id: keyof typeof FILES) => <Button disabled={act.busy} onClick={() => void act.run(async () => {
      const [{ default: file }, { inLanguage }] = await Promise.all([FILES[id](), import('../packs/make.ts')]);
      const { vacancy } = await call<{ vacancy: string | null }>('library/import', 'POST', inLanguage(file, locale));
      await home.reload();
      navigate(to(vacancy ? `vacancies/${vacancy}` : 'library?tab=lessons&status=draft')); done?.();
    })}>{t('w.pack.add')}</Button>;
  return <><ul className="w-packs">{PACKS.map((pack) => <li key={pack.id}><h3>{t(`packs.${pack.id}`)}</h3><p>{t('packs.count', { lessons: pack.lessons, questions: pack.questions, days: pack.days })}</p>{add(pack.id)}</li>)}
    {talks && <li><h3>{t('packs.talks')}</h3><p>{t('packs.talks.text')}</p>{add('talks')}</li>}</ul><Trouble act={act}/></>;
}
