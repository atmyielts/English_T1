// Ready packs: everything for one job, added in one go and then changed by the company.
import React from 'react';
import { useSpeak } from '../i18n/index.ts';
import { PACKS } from '../packs/counts.ts';
import { navigate } from '../router.tsx';
import { Button, Trouble, useAct } from '../ui.tsx';
import { useWork } from './parts.tsx';

const FILES = { warehouse: () => import('../packs/warehouse.ts'), bank: () => import('../packs/bank.ts'), shop: () => import('../packs/shop.ts') };
export function Packs() {
  const { t, locale } = useSpeak(), { call, to, home } = useWork(), act = useAct();
  return <><ul className="w-packs">{PACKS.map((pack) => <li key={pack.id}><h3>{t(`packs.${pack.id}`)}</h3><p>{t('packs.count', { lessons: pack.lessons, questions: pack.questions, days: pack.days })}</p>
    <Button disabled={act.busy} onClick={() => void act.run(async () => {
      const [{ default: file }, { inLanguage }] = await Promise.all([FILES[pack.id](), import('../packs/make.ts')]);
      const { vacancy } = await call<{ vacancy: string | null }>('library/import', 'POST', inLanguage(file, locale));
      await home.reload();
      navigate(to(vacancy ? `vacancies/${vacancy}` : 'library'));
    })}>{t('w.pack.add')}</Button></li>)}</ul><Trouble act={act}/></>;
}
