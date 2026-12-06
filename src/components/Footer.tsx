import React from 'react';
import { useApp } from '../context/AppContext.tsx';

export const Footer: React.FC = () => {
  const { navigate, categories, settings, publisher, openAuthModal } = useApp();

  return (
    <footer className="mt-14 bg-white dark:bg-[#0D1117] border-t-2 border-stone-900 dark:border-stone-700 text-stone-700 dark:text-stone-300 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-stone-200 dark:border-stone-800">
          <div className="md:col-span-4">
            {(settings.show_footer_logo || settings.show_footer_title) && (
              <div className="flex items-center gap-2.5 mb-3">
                {settings.show_footer_logo &&
                  (settings.site_logo ? (
                    <img
                      src={settings.site_logo}
                      alt={settings.site_title || 'লোগো'}
                      className="h-9 w-auto max-w-[160px] object-contain shrink-0"
                    />
                  ) : (
                    <span className="w-8 h-8 bg-red-700 text-white font-editorial font-bold text-lg flex items-center justify-center shrink-0">
                      {settings.header_logo_text || 'ফু'}
                    </span>
                  ))}
                {settings.show_footer_title && (
                  <span className="font-editorial text-2xl font-bold text-stone-900 dark:text-stone-50">
                    {settings.site_title}
                  </span>
                )}
              </div>
            )}
            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed mb-3">
              {settings.site_description}
            </p>
            <div className="text-xs text-stone-500 dark:text-stone-400 space-y-1">
              <p>কার্যালয়: {settings.office_address}</p>
              <p>ইমেইল: {settings.contact_email}</p>
              <p>ফোন: {settings.contact_phone}</p>
            </div>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100 uppercase tracking-wider mb-3">
              {settings.footer_categories_heading || 'সংবাদ বিভাগ'}
            </h3>
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm">
              {categories.slice(0, 12).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => navigate(`/${c.slug}`)}
                  className="text-left hover:text-red-700 dark:hover:text-red-400 transition-colors"
                >
                  {c.name_bn}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100 uppercase tracking-wider mb-3">
              {settings.footer_links_heading || 'নীতিমালা ও সেবা'}
            </h3>
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm">
              <button type="button" onClick={() => navigate('/about')} className="text-left hover:text-red-700">
                আমাদের সম্পর্কে
              </button>
              <button type="button" onClick={() => navigate('/contact')} className="text-left hover:text-red-700">
                যোগাযোগ
              </button>
              <button type="button" onClick={() => navigate('/editorial-policy')} className="text-left hover:text-red-700">
                সম্পাদকীয় নীতিমালা
              </button>
              <button type="button" onClick={() => navigate('/privacy-policy')} className="text-left hover:text-red-700">
                গোপনীয়তা নীতি
              </button>
              <button type="button" onClick={() => navigate('/terms')} className="text-left hover:text-red-700">
                ব্যবহারের শর্তাবলি
              </button>
              <button type="button" onClick={() => navigate('/archive')} className="text-left hover:text-red-700">
                সংবাদ আর্কাইভ
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('apply')}
                className="text-left font-medium text-red-700 dark:text-red-400 hover:underline"
              >
                অ্যাকাউন্টের জন্য আবেদন
              </button>
              <a href="/rss.xml" target="_blank" rel="noreferrer" className="text-left hover:text-red-700">
                আরএসএস ফিড
              </a>
              <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="text-left hover:text-red-700">
                সাইটম্যাপ
              </a>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-500 dark:text-stone-400">
          <p>{settings.footer_copyright_text || `© ২০২৬ ${settings.site_title}। সর্বস্বত্ব সংরক্ষিত।`}</p>
          <p>
            {settings.footer_publisher_prefix || 'সম্পাদক ও প্রকাশক:'}{' '}
            {settings.footer_publisher_name || publisher.name} ·{' '}
            {settings.footer_publisher_address || publisher.address}
          </p>
        </div>
      </div>
    </footer>
  );
};
