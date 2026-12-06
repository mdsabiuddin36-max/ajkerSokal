import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Home,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Pencil,
  Search,
  Settings,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiFetch } from '../utils/authToken.ts';
import { formatRelativeBangla, getBanglaCalendarDate, getEnglishDateInBangla, toBanglaDigits } from '../utils/bangla.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export const Header: React.FC = () => {
  const {
    path,
    navigate,
    categories,
    breaking,
    notifications,
    unreadNotificationsCount,
    markNotificationsRead,
    settings,
    publisher,
    user,
    darkMode,
    toggleDarkMode,
    setAuthModalOpen,
    refreshBootstrap,
    showToast,
    logout,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickBrandOpen, setQuickBrandOpen] = useState(false);
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickForm, setQuickForm] = useState({
    site_title: settings.site_title,
    header_location_text: settings.header_location_text,
    footer_publisher_prefix: settings.footer_publisher_prefix,
    footer_publisher_name: settings.footer_publisher_name || publisher.name,
    footer_publisher_address: settings.footer_publisher_address || publisher.address,
  });
  const notifRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQuickForm({
      site_title: settings.site_title,
      header_location_text: settings.header_location_text,
      footer_publisher_prefix: settings.footer_publisher_prefix,
      footer_publisher_name: settings.footer_publisher_name || publisher.name,
      footer_publisher_address: settings.footer_publisher_address || publisher.address,
    });
  }, [
    settings.site_title,
    settings.header_location_text,
    settings.footer_publisher_prefix,
    settings.footer_publisher_name,
    settings.footer_publisher_address,
    publisher.name,
    publisher.address,
  ]);

  useEffect(() => {
    if (!notifOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [notifOpen]);

  const bn = settings.use_bengali_numerals;
  const bnDate = getBanglaCalendarDate(new Date(), bn);
  const enDate = getEnglishDateInBangla(new Date(), bn);

  const navCategories = categories.filter((c) => c.is_in_nav === 1).slice(0, 10);
  const isStaff =
    user &&
    (user.roles.some((r) => ['Super Admin', 'Admin', 'Editor', 'Reporter', 'Moderator', 'SEO Manager', 'Advertisement Manager'].includes(r)) ||
      user.permissions.length > 0);
  const canManageHeaderSettings = Boolean(
    user && (user.permissions.includes('manage_settings') || user.roles.includes('Super Admin'))
  );
  const unreadNotifications = notifications.filter((n) => n.is_read !== 1);

  const handleQuickBrandSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageHeaderSettings || quickSaving) return;
    setQuickSaving(true);
    try {
      const oldTitle = settings.site_title;
      const nextTitle = quickForm.site_title.trim() || settings.site_title;
      const nextCopyright =
        oldTitle && settings.footer_copyright_text.includes(oldTitle)
          ? settings.footer_copyright_text.replaceAll(oldTitle, nextTitle)
          : settings.footer_copyright_text;
      const res = await apiFetch('/api/cms/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          site_title: nextTitle,
          header_location_text: quickForm.header_location_text.trim(),
          footer_publisher_prefix: quickForm.footer_publisher_prefix.trim() || 'সম্পাদক ও প্রকাশক:',
          footer_publisher_name: quickForm.footer_publisher_name.trim() || 'শুভ মাহমুদুল হাসান চৌধুরী',
          footer_publisher_address: quickForm.footer_publisher_address.trim() || 'ফুলবাড়ীয়া, ময়মনসিংহ',
          footer_copyright_text: nextCopyright,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(d.error || 'তথ্য সংরক্ষণ করা যায়নি।', 'error');
        return;
      }
      await refreshBootstrap();
      setQuickBrandOpen(false);
      showToast('হেডার ও সম্পাদক-প্রকাশকের তথ্য হালনাগাদ হয়েছে।', 'success');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    setSearchOpen(false);
    setMobileMenuOpen(false);
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  return (
    <header className="bg-white dark:bg-[#0D1117] border-b border-stone-200 dark:border-stone-800 no-print">
      {/* Top Utility Row (Desktop) */}
      <div className="hidden md:block border-b border-stone-200/80 dark:border-stone-800 bg-[#FAF9F6] dark:bg-[#161B22]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-9 flex items-center justify-between text-xs text-stone-600 dark:text-stone-400">
          <div className="flex items-center gap-3">
            <span>{bnDate}</span>
            <span aria-hidden="true">|</span>
            <span>{enDate}</span>
            {settings.header_location_text && (
              <>
                <span aria-hidden="true">|</span>
                <span>{settings.header_location_text}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('/archive')}
              className="hover:text-red-700 dark:hover:text-red-400 transition-colors whitespace-nowrap"
            >
              আর্কাইভ
            </button>
            <button
              type="button"
              onClick={() => navigate('/jobs')}
              className="hover:text-red-700 dark:hover:text-red-400 transition-colors whitespace-nowrap"
            >
              চাকরি
            </button>
            <button
              type="button"
              onClick={() => navigate('/notices')}
              className="hover:text-red-700 dark:hover:text-red-400 transition-colors whitespace-nowrap"
            >
              নোটিশ
            </button>
            <button
              type="button"
              onClick={() => navigate('/photos')}
              className="hover:text-red-700 dark:hover:text-red-400 transition-colors whitespace-nowrap"
            >
              ছবি
            </button>
            {canManageHeaderSettings && (
              <button
                type="button"
                onClick={() => setQuickBrandOpen(true)}
                className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 font-medium hover:underline whitespace-nowrap"
              >
                <Pencil className="w-3 h-3" />
                <span>সম্পাদক ও শিরোনাম</span>
              </button>
            )}
            <PWAInstallButton />
          </div>
        </div>
      </div>

      {/* Main Masthead */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 md:h-20 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Mobile Hamburger + Masthead Title */}
        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="md:hidden p-1.5 sm:p-2 -ml-1 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 shrink-0"
            aria-label="মেনু খুলুন"
          >
            <Menu className="w-5 h-5" />
          </button>

          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            aria-label={settings.site_title}
            className="flex items-center gap-2 sm:gap-2.5 min-w-0 max-w-full group"
          >
            {settings.show_header_logo &&
              (settings.site_logo ? (
                <img
                  src={settings.site_logo}
                  alt={settings.site_title || 'লোগো'}
                  className="h-8 sm:h-9 md:h-10 w-auto max-w-[130px] sm:max-w-[180px] object-contain shrink-0"
                />
              ) : (
                <span className="w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 bg-red-700 text-white font-editorial font-bold text-base sm:text-lg md:text-xl flex items-center justify-center shrink-0">
                  {settings.header_logo_text || 'ফু'}
                </span>
              ))}
            {settings.show_header_title && (
              <span className="font-editorial text-base sm:text-2xl md:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-50 group-hover:text-red-700 dark:group-hover:text-red-400 transition-colors truncate">
                {settings.site_title}
              </span>
            )}
            {!settings.show_header_logo && !settings.show_header_title && (
              <span className="p-1.5 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 inline-flex items-center justify-center">
                <Home className="w-4 h-4" />
              </span>
            )}
          </a>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            className="p-1.5 sm:p-2 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            aria-label="সংবাদ খুঁজুন"
          >
            <Search className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={toggleDarkMode}
            className="p-1.5 sm:p-2 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            aria-label={darkMode ? 'লাইট মোড' : 'ডার্ক মোড'}
          >
            {darkMode ? <Sun className="w-4 h-4 sm:w-5 sm:h-5" /> : <Moon className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>

          {/* Notifications Dropdown */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className="p-1.5 sm:p-2 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors relative"
              aria-label="নোটিফিকেশন"
            >
              <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-red-700 text-white text-[10px] font-bold font-num flex items-center justify-center rounded-full leading-none">
                  {unreadNotificationsCount > 9 ? `${toBanglaDigits(9, bn)}+` : toBanglaDigits(unreadNotificationsCount, bn)}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-lg z-50 p-3">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-stone-200 dark:border-stone-800 gap-2">
                  <span className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                    নোটিফিকেশন {unreadNotificationsCount > 0 ? `(${toBanglaDigits(unreadNotificationsCount, bn)} অপঠিত)` : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markNotificationsRead()}
                        className="text-[11px] font-medium text-red-700 dark:text-red-400 hover:underline"
                      >
                        সব পঠিত
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                      aria-label="বন্ধ করুন"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
                  {unreadNotifications.length === 0 ? (
                    <p className="py-4 text-xs text-stone-500 text-center">কোনো অপঠিত নোটিফিকেশন নেই</p>
                  ) : (
                    unreadNotifications.slice(0, 10).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          void markNotificationsRead(n.id);
                          setNotifOpen(false);
                          if (n.link_url) navigate(n.link_url);
                        }}
                        className="w-full text-left py-2.5 px-2 transition-colors bg-red-50/50 dark:bg-red-950/20 hover:bg-stone-50 dark:hover:bg-stone-800/60"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-700 mr-1.5 align-middle" />
                            {n.title}
                          </p>
                          <span className="text-[10px] text-stone-400 whitespace-nowrap shrink-0">
                            {formatRelativeBangla(n.created_at, bn)}
                          </span>
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-2 mt-0.5">{n.message}</p>
                      </button>
                    ))
                  )}
                </div>
                {user && (
                  <div className="pt-2 mt-2 border-t border-stone-200 dark:border-stone-800 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/dashboard?tab=notifications');
                      }}
                      className="text-xs font-medium text-red-700 dark:text-red-400 hover:underline"
                    >
                      সব নোটিফিকেশন দেখুন
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {user ? (
            <div className="flex items-center gap-1 sm:gap-2">
              {isStaff && (
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:border-red-700 hover:text-red-700 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  নিউজরুম সিএমএস
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-900 transition-colors whitespace-nowrap shrink-0"
              >
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.name}
                    className="w-4 h-4 rounded-full object-cover"
                  />
                ) : (
                  <User className="w-3.5 h-3.5" />
                )}
                <span className="max-w-[54px] sm:max-w-[90px] truncate">{user.name.split(' ')[0]}</span>
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="p-1.5 sm:p-2 text-stone-500 hover:text-red-700 dark:hover:text-red-400"
                title="লগআউট"
                aria-label="লগআউট"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-medium bg-red-700 text-white hover:bg-red-800 transition-colors whitespace-nowrap shrink-0"
            >
              <User className="w-3.5 h-3.5" />
              <span>লগইন</span>
            </button>
          )}
        </div>
      </div>

      {/* Expandable Search Bar */}
      {searchOpen && (
        <div className="border-t border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-[#161B22] py-3">
          <form onSubmit={handleSearchSubmit} className="max-w-3xl mx-auto px-4 flex gap-2">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="শিরোনাম, ফুলবাড়ীয়া, বিষয় বা লেখকের নাম লিখে খুঁজুন..."
              className="flex-1 px-3.5 py-2 text-sm bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:border-red-700"
              autoFocus
            />
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium bg-red-700 text-white hover:bg-red-800 whitespace-nowrap shrink-0"
            >
              খুঁজুন
            </button>
          </form>
        </div>
      )}

      {/* Sticky Category Navigation */}
      <nav
        aria-label="প্রধান বিভাগ"
        className="sticky top-0 z-40 bg-white/95 dark:bg-[#0D1117]/95 backdrop-blur-sm border-t border-stone-200 dark:border-stone-800"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-6 overflow-x-auto h-11 text-sm font-medium">
          <button
            type="button"
            onClick={() => navigate('/')}
            className={`whitespace-nowrap shrink-0 h-full border-b-2 transition-colors ${
              path === '/'
                ? 'border-red-700 text-red-700 dark:text-red-400'
                : 'border-transparent text-stone-700 dark:text-stone-300 hover:text-red-700 dark:hover:text-red-400'
            }`}
          >
            {settings.home_nav_label || 'প্রচ্ছদ'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/latest')}
            className={`whitespace-nowrap shrink-0 h-full border-b-2 transition-colors ${
              path === '/latest'
                ? 'border-red-700 text-red-700 dark:text-red-400'
                : 'border-transparent text-stone-700 dark:text-stone-300 hover:text-red-700 dark:hover:text-red-400'
            }`}
          >
            {settings.latest_nav_label || 'সর্বশেষ'}
          </button>
          {navCategories.map((cat) => {
            const active = path === `/${cat.slug}`;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(`/${cat.slug}`)}
                className={`whitespace-nowrap shrink-0 h-full border-b-2 transition-colors ${
                  active
                    ? 'border-red-700 text-red-700 dark:text-red-400'
                    : 'border-transparent text-stone-700 dark:text-stone-300 hover:text-red-700 dark:hover:text-red-400'
                }`}
              >
                {cat.name_bn}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Breaking News Ticker */}
      {breaking.length > 0 && (
        <div className="bg-stone-900 dark:bg-stone-950 text-white border-t border-stone-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-10 flex items-center gap-3 overflow-hidden">
            <span className="bg-red-700 text-white px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0">
              {settings.breaking_badge_text || 'ব্রেকিং'}
            </span>
            <div className="flex-1 overflow-hidden relative">
              <div className="animate-ticker flex items-center gap-10 text-xs sm:text-sm">
                {[...breaking, ...breaking].map((item, idx) => (
                  <button
                    key={`${item.id}-${idx}`}
                    type="button"
                    onClick={() => item.link_slug && navigate(`/${item.link_slug}`)}
                    className="whitespace-nowrap hover:text-red-300 transition-colors"
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[100] flex md:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0D1117] h-full overflow-y-auto p-5 flex flex-col justify-between border-r border-stone-200 dark:border-stone-800">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-stone-200 dark:border-stone-800 gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {settings.show_header_logo &&
                    (settings.site_logo ? (
                      <img
                        src={settings.site_logo}
                        alt={settings.site_title || 'লোগো'}
                        className="h-7 w-auto max-w-[110px] object-contain shrink-0"
                      />
                    ) : (
                      <span className="w-7 h-7 bg-red-700 text-white font-editorial font-bold text-sm flex items-center justify-center shrink-0">
                        {settings.header_logo_text || 'ফু'}
                      </span>
                    ))}
                  {settings.show_header_title && (
                    <span className="font-editorial font-bold text-base text-stone-900 dark:text-stone-50 truncate">
                      {settings.site_title}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 text-stone-500"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-3 mb-4">
                {bnDate} · {enDate}
              </p>

              <div className="flex flex-col divide-y divide-stone-100 dark:divide-stone-800 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/');
                  }}
                  className="py-2.5 text-left font-medium text-stone-900 dark:text-stone-100"
                >
                  {settings.home_nav_label || 'প্রচ্ছদ'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/latest');
                  }}
                  className="py-2.5 text-left font-medium text-stone-900 dark:text-stone-100"
                >
                  {settings.latest_nav_label || 'সর্বশেষ'}
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigate(`/${c.slug}`);
                    }}
                    className="py-2.5 text-left text-stone-700 dark:text-stone-300"
                  >
                    {c.name_bn}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/photos');
                  }}
                  className="py-2.5 text-left text-stone-700 dark:text-stone-300"
                >
                  ফটো গ্যালারি
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/jobs');
                  }}
                  className="py-2.5 text-left text-stone-700 dark:text-stone-300"
                >
                  চাকরি ও নিয়োগ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/notices');
                  }}
                  className="py-2.5 text-left text-stone-700 dark:text-stone-300"
                >
                  নোটিশ বোর্ড
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/archive');
                  }}
                  className="py-2.5 text-left text-stone-700 dark:text-stone-300"
                >
                  আর্কাইভ
                </button>
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-stone-200 dark:border-stone-800 space-y-2">
              {canManageHeaderSettings && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setQuickBrandOpen(true);
                  }}
                  className="w-full py-2 text-xs font-medium border border-red-700 text-red-700 dark:text-red-400 inline-flex items-center justify-center gap-1.5"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>সম্পাদক ও শিরোনাম সম্পাদনা</span>
                </button>
              )}
              {isStaff && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/admin');
                  }}
                  className="w-full py-2 text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                >
                  নিউজরুম ও অ্যাডমিন প্যানেল
                </button>
              )}
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}

      {/* Quick Header & Publisher Edit Modal */}
      {quickBrandOpen && canManageHeaderSettings && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[110] bg-black/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <h2 className="font-editorial text-lg font-bold text-stone-900 dark:text-stone-100">
                  হেডার শিরোনাম ও সম্পাদক তথ্য
                </h2>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  পরিবর্তনগুলো ওয়েবসাইটের হেডার, ফুটার, প্রিন্ট ও PDF-এ প্রতিফলিত হবে।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickBrandOpen(false)}
                className="p-1 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleQuickBrandSave(e)} className="space-y-3 text-xs">
              <div>
                <label className="block mb-1 font-medium text-stone-800 dark:text-stone-200">পত্রিকার নাম</label>
                <input
                  type="text"
                  required
                  value={quickForm.site_title}
                  onChange={(e) => setQuickForm({ ...quickForm, site_title: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium text-stone-800 dark:text-stone-200">হেডার লোকেশন লেখা</label>
                <input
                  type="text"
                  value={quickForm.header_location_text}
                  onChange={(e) => setQuickForm({ ...quickForm, header_location_text: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium text-stone-800 dark:text-stone-200">প্রকাশক পদবি/উপসর্গ</label>
                <input
                  type="text"
                  required
                  value={quickForm.footer_publisher_prefix}
                  onChange={(e) => setQuickForm({ ...quickForm, footer_publisher_prefix: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-medium text-stone-800 dark:text-stone-200">সম্পাদক ও প্রকাশকের নাম</label>
                  <input
                    type="text"
                    required
                    value={quickForm.footer_publisher_name}
                    onChange={(e) => setQuickForm({ ...quickForm, footer_publisher_name: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block mb-1 font-medium text-stone-800 dark:text-stone-200">ঠিকানা / স্থান</label>
                  <input
                    type="text"
                    required
                    value={quickForm.footer_publisher_address}
                    onChange={(e) => setQuickForm({ ...quickForm, footer_publisher_address: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => {
                    setQuickBrandOpen(false);
                    navigate('/admin?tab=settings');
                  }}
                  className="inline-flex items-center gap-1 text-stone-600 dark:text-stone-300 hover:text-red-700"
                >
                  <Settings className="w-3.5 h-3.5" /> সব সেটিংস খুলুন
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickBrandOpen(false)}
                    className="px-3 py-1.5 border border-stone-300 dark:border-stone-700"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={quickSaving}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-red-700 text-white font-medium hover:bg-red-800 disabled:opacity-60"
                  >
                    {quickSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>{quickSaving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
};
