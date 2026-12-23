import React from 'react';
import { Link } from 'react-router-dom';
import { LanguageSwitcher } from '../components/layout/LanguageSwitcher';
import { SeoHead } from '../components/seo/SeoHead';
import { useI18n } from '../i18n';

const COMPANY_URL = 'https://company.schood.online';

/** Corporate Assessments was replaced by Company English. Both the old office page and its invitation links land here. */
export const CompanyEnglishMovedPage: React.FC<{ invited?: boolean }> = ({ invited = false }) => {
  const { t } = useI18n();
  return (
    <main className="min-h-screen bg-[#f6f1e8] px-4 py-10 text-gray-900">
      <SeoHead title={t('companyMoved.title')} description={t('companyMoved.body')} path="/corporate-assessment" robots="noindex, nofollow" />
      <div className="mx-auto max-w-xl">
        <div className="mb-8 flex items-center justify-between">
          <Link to="/" className="text-lg font-black">schood</Link>
          <LanguageSwitcher compact={false} />
        </div>
        <section className="rounded-2xl border border-gray-300 bg-white p-6 sm:p-8">
          <h1 className="text-2xl font-black tracking-tight">{t('companyMoved.title')}</h1>
          <p className="mt-3 leading-7 text-gray-700">{t(invited ? 'companyMoved.invited' : 'companyMoved.body')}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={COMPANY_URL} className="rounded-xl bg-gray-950 px-5 py-3 text-sm font-bold text-white">{t('companyMoved.open')}</a>
            <Link to="/contact" className="rounded-xl border border-gray-300 px-5 py-3 text-sm font-bold">{t('common.contactSupport')}</Link>
          </div>
        </section>
      </div>
    </main>
  );
};
