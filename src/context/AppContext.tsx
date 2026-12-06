import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { apiFetch, clearAuthToken, getAuthToken } from '../utils/authToken.ts';
import { parseServerDate } from '../utils/bangla.ts';
import type {
  Advertisement,
  BreakingNewsItem,
  Category,
  HomepageSection,
  NotificationItem,
  PublisherInfo,
  SiteSettings,
  UserSessionInfo,
} from '../types/news.ts';

interface ToastMessage {
  id: string;
  text: string;
  type: 'info' | 'success' | 'error';
}

interface PendingConfirm {
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void> | void;
}

interface AppContextValue {
  path: string;
  navigate: (to: string) => void;
  categories: Category[];
  breaking: BreakingNewsItem[];
  sections: HomepageSection[];
  ads: Advertisement[];
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  refreshNotifications: () => Promise<void>;
  markNotificationsRead: (notificationId?: string) => Promise<void>;
  settings: SiteSettings;
  publisher: PublisherInfo;
  user: UserSessionInfo | null;
  setUser: (u: UserSessionInfo | null) => void;
  loading: boolean;
  isNavigating: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  authModalOpen: boolean;
  setAuthModalOpen: (v: boolean) => void;
  authModalMode: 'login' | 'register' | 'apply';
  setAuthModalMode: (m: 'login' | 'register' | 'apply') => void;
  openAuthModal: (m?: 'login' | 'register' | 'apply') => void;
  guidelineModalOpen: boolean;
  setGuidelineModalOpen: (v: boolean) => void;
  refreshBootstrap: () => Promise<void>;
  logout: () => Promise<void>;
  showToast: (text: string, type?: 'info' | 'success' | 'error') => void;
  confirmToast: (message: string, onConfirm: () => Promise<void> | void, confirmLabel?: string) => void;
}

const DEFAULT_SETTINGS: SiteSettings = {
  site_title: 'দৈনিক ফুলবাড়ীয়া সংবাদ',
  site_tagline: 'সত্যের সন্ধানে, ফুলবাড়ীয়া ও বাংলার কণ্ঠস্বর',
  site_description: 'ফুলবাড়ীয়া, ময়মনসিংহ ও বাংলাদেশের সর্বশেষ নির্ভরযোগ্য বাংলা ডিজিটাল সংবাদপত্র।',
  site_logo: '',
  header_logo_text: 'ফু',
  show_header_logo: true,
  show_header_title: true,
  show_header_tagline: true,
  header_location_text: 'ময়মনসিংহ · ফুলবাড়ীয়া',
  breaking_badge_text: 'ব্রেকিং',
  home_nav_label: 'প্রচ্ছদ',
  latest_nav_label: 'সর্বশেষ',
  show_footer_logo: true,
  show_footer_title: true,
  footer_categories_heading: 'সংবাদ বিভাগ',
  footer_links_heading: 'নীতিমালা ও সেবা',
  footer_copyright_text: '© ২০২৬ দৈনিক ফুলবাড়ীয়া সংবাদ। সর্বস্বত্ব সংরক্ষিত।',
  footer_publisher_prefix: 'সম্পাদক ও প্রকাশক:',
  footer_publisher_name: 'শুভ মাহমুদুল হাসান চৌধুরী',
  footer_publisher_address: 'ফুলবাড়ীয়া, ময়মনসিংহ',
  staff_guideline_title: 'নিউজরুম কর্মীদের জন্য বিশেষ নির্দেশিকা ও নীতিমালা',
  staff_guideline: '',
  contact_email: 'newsroom@fulbariasangbad.com',
  contact_phone: '+৮৮০ ১৭১১-০০০১০১',
  office_address: 'কলেজ রোড, ফুলবাড়ীয়া, ময়মনসিংহ-২২১৬',
  use_bengali_numerals: true,
  maintenance_mode: false,
  default_dark_mode: false,
  enable_comments: true,
  enable_reactions: true,
  enable_newsletter: true,
  enable_push: true,
  enable_ads: true,
  enable_ai: true,
  enable_registration: true,
  facebook_url: 'https://facebook.com',
  youtube_url: 'https://youtube.com',
  x_url: 'https://x.com',
};

const DEFAULT_PUBLISHER: PublisherInfo = {
  name: 'শুভ মাহমুদুল হাসান চৌধুরী',
  address: 'ফুলবাড়ীয়া, ময়মনসিংহ',
};

const GUEST_READ_STORAGE_KEY = 'fulbaria_read_notifs';
const NOTIF_READ_TTL_MS = 60 * 60 * 1000;
const NOTIF_UNREAD_TTL_MS = 2 * 60 * 60 * 1000;

function loadGuestReadMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(GUEST_READ_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const now = Date.now();
    if (Array.isArray(parsed)) {
      const migrated: Record<string, number> = {};
      for (const id of parsed) {
        if (typeof id === 'string') migrated[id] = now;
      }
      return migrated;
    }
    if (parsed && typeof parsed === 'object') {
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v) && now - v < NOTIF_READ_TTL_MS * 2) {
          out[k] = v;
        }
      }
      return out;
    }
    return {};
  } catch {
    return {};
  }
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [path, setPath] = useState<string>(() => window.location.pathname + window.location.search);
  const [categories, setCategories] = useState<Category[]>([]);
  const [breaking, setBreaking] = useState<BreakingNewsItem[]>([]);
  const [sections, setSections] = useState<HomepageSection[]>([]);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [rawNotifications, setRawNotifications] = useState<NotificationItem[]>([]);
  const [guestReadMap, setGuestReadMap] = useState<Record<string, number>>(loadGuestReadMap);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [publisher, setPublisher] = useState<PublisherInfo>(DEFAULT_PUBLISHER);
  const [user, setUser] = useState<UserSessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [isNavigating, setIsNavigating] = useState(false);
  const navTimerRef = useRef<number | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'apply'>('login');
  const openAuthModal = useCallback((m: 'login' | 'register' | 'apply' = 'login') => {
    setAuthModalMode(m);
    setAuthModalOpen(true);
  }, []);
  const [guidelineModalOpen, setGuidelineModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => localStorage.getItem('fulbaria_dark') === '1');

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('fulbaria_dark', darkMode ? '1' : '0');
  }, [darkMode]);

  const toggleDarkMode = useCallback(() => setDarkMode((prev) => !prev), []);

  const showToast = useCallback((text: string, type: 'info' | 'success' | 'error' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const confirmToast = useCallback(
    (message: string, onConfirm: () => Promise<void> | void, confirmLabel = 'হ্যাঁ, মুছুন') => {
      setPendingConfirm({ message, onConfirm, confirmLabel });
    },
    []
  );

  const navigate = useCallback((to: string) => {
    const target = to.startsWith('/') ? to : `/${to}`;
    const current = window.location.pathname + window.location.search;
    if (current !== target) {
      window.history.pushState({}, '', target);
      if (navTimerRef.current) window.clearTimeout(navTimerRef.current);
      setIsNavigating(true);
      navTimerRef.current = window.setTimeout(() => {
        setIsNavigating(false);
      }, 360);
    }
    setPath(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (navTimerRef.current) window.clearTimeout(navTimerRef.current);
    };
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await apiFetch('/api/notifications', { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      setRawNotifications(data.items || []);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const res = await apiFetch('/api/bootstrap', { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      setCategories(data.categories || []);
      setBreaking(data.breaking || []);
      setSections(data.sections || []);
      setAds(data.ads || []);
      setRawNotifications(data.notifications || []);
      if (data.publisher) setPublisher(data.publisher);
      if (data.settings) setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
      if (!data.user && getAuthToken()) {
        clearAuthToken();
      }
      setUser(data.user ?? null);
    } catch {
      // Keep graceful offline/fallback state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  useEffect(() => {
    const title = settings.site_title || DEFAULT_SETTINGS.site_title;
    const tagline = settings.site_tagline || '';
    const pathname = (path.split('?')[0] || '/').replace(/\/+$/, '') || '/';
    const segments = pathname.split('/').filter(Boolean);
    const isCustomTitledPage =
      segments.length === 2 &&
      !['admin', 'editor', 'reporter', 'dashboard'].includes(segments[0]);

    if (!isCustomTitledPage) {
      document.title = tagline ? `${title} — ${tagline}` : title;
    }

    const setMeta = (selector: string, attr: string, value: string) => {
      const el = document.querySelector(selector);
      if (el && value) el.setAttribute(attr, value);
    };
    setMeta('meta[name="description"]', 'content', settings.site_description || DEFAULT_SETTINGS.site_description);
    setMeta('meta[property="og:site_name"]', 'content', title);
    setMeta('meta[property="og:title"]', 'content', tagline ? `${title} — ${tagline}` : title);
    setMeta('meta[name="twitter:title"]', 'content', title);
    setMeta('meta[name="apple-mobile-web-app-title"]', 'content', title);
    setMeta('link[rel="alternate"][type="application/rss+xml"]', 'title', `${title} RSS`);
  }, [path, settings.site_title, settings.site_tagline, settings.site_description]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowTick(Date.now());
      void refreshNotifications();
    }, 30000);
    return () => clearInterval(timer);
  }, [refreshNotifications]);

  const notifications = useMemo<NotificationItem[]>(() => {
    return rawNotifications
      .map((n) => {
        if (user) return n;
        const guestReadAt = guestReadMap[n.id];
        if (guestReadAt) {
          return {
            ...n,
            is_read: 1,
            read_at: new Date(guestReadAt).toISOString(),
          };
        }
        return n;
      })
      .filter((n) => {
        if (n.is_read === 1) {
          const readMs = parseServerDate(n.read_at || n.created_at).getTime();
          return Number.isFinite(readMs) && nowTick - readMs < NOTIF_READ_TTL_MS;
        }
        const createdMs = parseServerDate(n.created_at).getTime();
        return Number.isFinite(createdMs) && nowTick - createdMs < NOTIF_UNREAD_TTL_MS;
      });
  }, [rawNotifications, user, guestReadMap, nowTick]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => n.is_read !== 1).length,
    [notifications]
  );

  const markNotificationsRead = useCallback(
    async (notificationId?: string) => {
      const nowIso = new Date().toISOString();
      if (user) {
        setRawNotifications((prev) =>
          prev.map((n) =>
            !notificationId || n.id === notificationId
              ? { ...n, is_read: 1, read_at: n.read_at || nowIso }
              : n
          )
        );
        try {
          await apiFetch('/api/user/notifications/read', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(notificationId ? { notification_id: notificationId } : {}),
          });
        } catch {
          // Ignore transient errors
        }
      } else {
        const toAdd = notificationId ? [notificationId] : rawNotifications.map((n) => n.id);
        const nowMs = Date.now();
        setGuestReadMap((prev) => {
          const next = { ...prev };
          for (const id of toAdd) {
            if (!next[id]) next[id] = nowMs;
          }
          const entries = Object.entries(next)
            .filter(([, ts]) => nowMs - ts < NOTIF_READ_TTL_MS * 2)
            .slice(-100);
          const trimmed = Object.fromEntries(entries);
          try {
            localStorage.setItem(GUEST_READ_STORAGE_KEY, JSON.stringify(trimmed));
          } catch {
            // ignore storage errors
          }
          return trimmed;
        });
      }
    },
    [user, rawNotifications]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      clearAuthToken();
      setUser(null);
      showToast('সফলভাবে লগআউট হয়েছেন।', 'success');
      await refreshBootstrap();
    }
  }, [refreshBootstrap, showToast]);

  return (
    <AppContext.Provider
      value={{
        path,
        navigate,
        categories,
        breaking,
        sections,
        ads,
        notifications,
        unreadNotificationsCount,
        refreshNotifications,
        markNotificationsRead,
        settings,
        publisher,
        user,
        setUser,
        loading,
        isNavigating,
        darkMode,
        toggleDarkMode,
        authModalOpen,
        setAuthModalOpen,
        authModalMode,
        setAuthModalMode,
        openAuthModal,
        guidelineModalOpen,
        setGuidelineModalOpen,
        refreshBootstrap,
        logout,
        showToast,
        confirmToast,
      }}
    >
      {/* Global Site-Wide Loading Animation Bar */}
      {(loading || isNavigating) && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 h-[3px] z-[120] overflow-hidden bg-stone-200/60 dark:bg-stone-800/60 pointer-events-none no-print"
        >
          <div className="h-full bg-red-700 dark:bg-red-500 animate-top-progress" />
        </div>
      )}
      {children}
      {/* Pre-Delete Confirmation Toast Alert */}
      {pendingConfirm && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed top-5 right-4 z-[110] w-[calc(100vw-2rem)] max-w-sm bg-white dark:bg-stone-900 border-2 border-red-700 shadow-xl p-4 no-print"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-red-700 dark:text-red-400 uppercase tracking-wide mb-1">
                নিশ্চিতকরণ সতর্কবার্তা
              </p>
              <p className="text-sm text-stone-800 dark:text-stone-100 leading-snug">
                {pendingConfirm.message}
              </p>
              <div className="mt-3 flex items-center justify-end gap-2 text-xs">
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={() => setPendingConfirm(null)}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={async () => {
                    setConfirmBusy(true);
                    try {
                      await pendingConfirm.onConfirm();
                    } finally {
                      setConfirmBusy(false);
                      setPendingConfirm(null);
                    }
                  }}
                  className="px-3 py-1.5 bg-red-700 text-white font-medium hover:bg-red-800 disabled:opacity-60"
                >
                  {confirmBusy ? 'মুছে ফেলা হচ্ছে...' : pendingConfirm.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Toast Stack */}
      <div className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 max-w-sm pointer-events-none no-print">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto px-4 py-3 text-sm font-medium border shadow-sm transition-opacity ${
              t.type === 'error'
                ? 'bg-red-50 text-red-900 border-red-200 dark:bg-red-950 dark:text-red-100 dark:border-red-800'
                : t.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-100 dark:border-emerald-800'
                  : 'bg-white text-stone-900 border-stone-200 dark:bg-stone-900 dark:text-stone-100 dark:border-stone-700'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
