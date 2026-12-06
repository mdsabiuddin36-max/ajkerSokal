import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  BarChart3,
  BookOpen,
  Briefcase,
  Check,
  Copy,
  Eye,
  FileText,
  Flag,
  FolderTree,
  Globe,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Megaphone,
  MessageSquare,
  Pencil,
  Plus,
  Radio,
  ScrollText,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AccountRequestItem,
  Advertisement,
  ArticleReportItem,
  ArticleStatus,
  ArticleSummary,
  BreakingNewsItem,
  Category,
  CommentItem,
  CommentReportItem,
  HomepageSection,
  JobItem,
  MediaAsset,
  NoticeItem,
  PollItem,
  SiteSettings,
} from '../types/news.ts';
import { useApp } from '../context/AppContext.tsx';
import { formatDhakaDateTime, toBanglaDigits } from '../utils/bangla.ts';
import { apiFetch } from '../utils/authToken.ts';
import { CmsArticleEditor } from '../components/CmsArticleEditor.tsx';
import { ErrorStateView } from './CategoryArchiveSearchPages.tsx';

type CmsModule =
  | 'dashboard'
  | 'articles'
  | 'editor'
  | 'media'
  | 'gallery'
  | 'breaking'
  | 'categories'
  | 'comments'
  | 'reports'
  | 'users'
  | 'homepage'
  | 'ads'
  | 'civic'
  | 'guideline'
  | 'newsletter'
  | 'seo'
  | 'settings'
  | 'audit';

interface AnalyticsPayload {
  summary: {
    total_articles: number;
    published_articles: number;
    drafts: number;
    pending_review: number;
    total_users: number;
    total_views: number;
    total_comments: number;
    total_bookmarks: number;
  };
  dailyViews: { day: string; views: number }[];
  topArticles: { id: string; headline: string; views: number; shares: number; category_name_bn: string }[];
  topCategories: { name_bn: string; slug: string; article_count: number; total_views: number }[];
  topAuthors: { name: string; designation: string; article_count: number; total_views: number }[];
  devices: { device: string; count: number }[];
  auditLogs: { id: string; user_name: string; action: string; entity_type: string; details: string; created_at: string }[];
}

export const CmsWorkspacePage: React.FC = () => {
  const {
    path,
    user,
    settings,
    refreshBootstrap,
    refreshNotifications,
    showToast,
    confirmToast,
    navigate,
    setGuidelineModalOpen,
  } = useApp();
  const [module, setModule] = useState<CmsModule>(() => {
    const qTab = new URLSearchParams(window.location.search).get('tab');
    const allowed: CmsModule[] = [
      'dashboard', 'articles', 'editor', 'media', 'gallery', 'breaking', 'categories',
      'comments', 'reports', 'users', 'homepage', 'ads', 'civic', 'guideline', 'newsletter', 'seo', 'settings', 'audit',
    ];
    return allowed.includes(qTab as CmsModule) ? (qTab as CmsModule) : 'dashboard';
  });
  const [editArticleId, setEditArticleId] = useState<string | null>(null);
  const [articleFilter, setArticleFilter] = useState<'all' | ArticleStatus>('all');
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [analyticsDays, setAnalyticsDays] = useState<7 | 30 | 90>(7);
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [mediaStats, setMediaStats] = useState<{ total_count: number; total_bytes: number }>({
    total_count: 0,
    total_bytes: 0,
  });
  const [mediaQuery, setMediaQuery] = useState('');
  const [breakingList, setBreakingList] = useState<BreakingNewsItem[]>([]);
  const [newBreakingTitle, setNewBreakingTitle] = useState('');
  const [commentsList, setCommentsList] = useState<CommentItem[]>([]);
  const [articleReports, setArticleReports] = useState<ArticleReportItem[]>([]);
  const [commentReports, setCommentReports] = useState<CommentReportItem[]>([]);
  const [reportSubTab, setReportSubTab] = useState<'articles' | 'comments'>('articles');
  const [usersList, setUsersList] = useState<
    {
      id: string;
      name: string;
      email: string;
      phone?: string | null;
      is_banned: number;
      created_by?: string | null;
      created_password?: string | null;
      application?: AccountRequestItem | null;
      created_at?: string;
      roles: string[];
    }[]
  >([]);
  const [accountRequests, setAccountRequests] = useState<AccountRequestItem[]>([]);
  const [requestFilter, setRequestFilter] = useState<'pending' | 'all'>('pending');
  const [selectedRequestForCreate, setSelectedRequestForCreate] = useState<AccountRequestItem | null>(null);
  const staffCreateFormRef = useRef<HTMLFormElement | null>(null);
  const staffPasswordInputRef = useRef<HTMLInputElement | null>(null);
  const [viewCredentialUser, setViewCredentialUser] = useState<{
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    created_password?: string | null;
    application?: AccountRequestItem | null;
    roles: string[];
  } | null>(null);
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);
  const [rolesList, setRolesList] = useState<{ id: string; name: string }[]>([]);
  const [hpSections, setHpSections] = useState<HomepageSection[]>([]);
  const [adsList, setAdsList] = useState<Advertisement[]>([]);
  const [subscribers, setSubscribers] = useState<{ id: string; email: string; frequency: string; created_at: string }[]>([]);
  const [localSettings, setLocalSettings] = useState<SiteSettings>(settings);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingGuideline, setSavingGuideline] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [tabLoading, setTabLoading] = useState(false);

  // Forms for Categories, Ads, Polls, Jobs, Notices, Gallery
  const [catBn, setCatBn] = useState('');
  const [catEn, setCatEn] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [adForm, setAdForm] = useState({
    advertiser: '',
    title: '',
    image_url: '/src/assets/images/news_mymensingh_agriculture_1796314107865.jpg',
    target_url: '/fulbaria',
    placement: 'homepage' as Advertisement['placement'],
  });
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('হ্যাঁ\nনা\nমতামত নেই');
  const [pollIsActive, setPollIsActive] = useState(true);
  const [pollsList, setPollsList] = useState<PollItem[]>([]);
  const [editingPollId, setEditingPollId] = useState<string | null>(null);
  const [jobForm, setJobForm] = useState({
    company: '',
    position: '',
    location: 'ফুলবাড়ীয়া, ময়মনসিংহ',
    salary: '',
    deadline: '2026-12-31',
    requirements: '',
    application_url: '/contact',
    description: '',
    is_active: true,
  });
  const [jobsList, setJobsList] = useState<JobItem[]>([]);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [noticeForm, setNoticeForm] = useState({
    title: '',
    notice_type: 'public' as NoticeItem['notice_type'],
    body: '',
    is_active: true,
  });
  const [noticesList, setNoticesList] = useState<NoticeItem[]>([]);
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role_name: 'Reporter' as 'Reporter' | 'Editor',
  });
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [albumForm, setAlbumForm] = useState({
    title: '',
    description: '',
    image_url: '/src/assets/images/hero_fulbaria_bridge_1796314107173.jpg',
    caption: '',
  });

  const bn = settings.use_bengali_numerals;
  const isSuperAdmin = !!user?.roles.includes('Super Admin');

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  const hasPerm = useCallback(
    (perm: string) =>
      !!user && (user.permissions.includes(perm as never) || user.roles.includes('Super Admin')),
    [user]
  );

  const loadArticles = useCallback(() => {
    const mine = !hasPerm('publish_article') ? '&mine=1' : '';
    apiFetch(`/api/cms/articles?status=${articleFilter}${mine}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setArticles(d.items || []));
  }, [articleFilter, hasPerm]);

  const loadAnalytics = useCallback(() => {
    if (!hasPerm('view_analytics')) return;
    apiFetch(`/api/cms/analytics?days=${analyticsDays}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setAnalytics(d));
  }, [analyticsDays, hasPerm]);

  const loadMedia = useCallback(() => {
    if (!hasPerm('manage_media')) return;
    apiFetch(`/api/cms/media?q=${encodeURIComponent(mediaQuery)}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setMedia(d.items || []);
          setMediaStats(d.stats || { total_count: 0, total_bytes: 0 });
        }
      });
  }, [hasPerm, mediaQuery]);

  useEffect(() => {
    if (!user) return;
    apiFetch('/api/cms/categories', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setCategories(d.items || []));
    apiFetch('/api/bootstrap')
      .then((r) => r.json())
      .then((d) => setHpSections(d.sections || []));
    loadArticles();
    loadAnalytics();
  }, [user, loadArticles, loadAnalytics]);

  useEffect(() => {
    const searchStr = path.includes('?') ? path.slice(path.indexOf('?')) : '';
    const qTab = new URLSearchParams(searchStr).get('tab');
    const allowed: CmsModule[] = [
      'dashboard', 'articles', 'editor', 'media', 'gallery', 'breaking', 'categories',
      'comments', 'reports', 'users', 'homepage', 'ads', 'civic', 'guideline', 'newsletter', 'seo', 'settings', 'audit',
    ];
    if (qTab && allowed.includes(qTab as CmsModule)) {
      setModule(qTab as CmsModule);
    }
  }, [path]);

  useEffect(() => {
    let active = true;
    const tasks: Promise<unknown>[] = [];

    if (module === 'media') loadMedia();
    if (module === 'breaking' && hasPerm('publish_article')) {
      tasks.push(
        apiFetch('/api/cms/breaking', { credentials: 'include' })
          .then((r) => r.json())
          .then((d) => {
            if (active) setBreakingList(d.items || []);
          })
      );
    }
    if (module === 'comments' && hasPerm('manage_comments')) {
      tasks.push(
        apiFetch('/api/cms/comments', { credentials: 'include' })
          .then((r) => r.json())
          .then((d) => {
            if (active) setCommentsList(d.items || []);
          })
      );
    }
    if (module === 'reports' && isSuperAdmin) {
      tasks.push(
        Promise.all([
          apiFetch('/api/cms/article-reports', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
          apiFetch('/api/cms/comment-reports', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
        ]).then(([aRep, cRep]) => {
          if (!active) return;
          if (aRep) setArticleReports(aRep.items || []);
          if (cRep) setCommentReports(cRep.items || []);
        })
      );
    }
    if (module === 'users' && hasPerm('manage_users')) {
      tasks.push(
        Promise.all([
          apiFetch('/api/cms/users', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
          isSuperAdmin
            ? apiFetch('/api/cms/account-requests', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null))
            : Promise.resolve(null),
        ]).then(([uData, reqData]) => {
          if (!active) return;
          if (uData) {
            setUsersList(uData.items || []);
            setRolesList(uData.roles || []);
          }
          if (reqData) {
            setAccountRequests(reqData.items || []);
          }
        })
      );
    }
    if (module === 'ads' && hasPerm('manage_ads')) {
      tasks.push(
        apiFetch('/api/cms/ads', { credentials: 'include' })
          .then((r) => r.json())
          .then((d) => {
            if (active) setAdsList(d.items || []);
          })
      );
    }
    if (module === 'newsletter' && hasPerm('manage_settings')) {
      tasks.push(
        apiFetch('/api/cms/newsletter', { credentials: 'include' })
          .then((r) => r.json())
          .then((d) => {
            if (active) setSubscribers(d.items || []);
          })
      );
    }
    if (module === 'civic' && isSuperAdmin) {
      tasks.push(
        Promise.all([
          apiFetch('/api/cms/polls', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
          apiFetch('/api/cms/jobs', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
          apiFetch('/api/cms/notices', { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)),
        ]).then(([pData, jData, nData]) => {
          if (!active) return;
          if (pData) setPollsList(pData.items || []);
          if (jData) setJobsList(jData.items || []);
          if (nData) setNoticesList(nData.items || []);
        })
      );
    }

    if (tasks.length > 0) {
      setTabLoading(true);
      Promise.allSettled(tasks).finally(() => {
        if (active) setTabLoading(false);
      });
    } else {
      setTabLoading(false);
    }

    return () => {
      active = false;
    };
  }, [module, hasPerm, isSuperAdmin, loadMedia]);

  if (!user) return <ErrorStateView code={401} />;
  if (!hasPerm('create_article') && !hasPerm('manage_comments') && !hasPerm('manage_ads') && !hasPerm('view_analytics')) {
    return <ErrorStateView code={403} />;
  }

  const navItems: { id: CmsModule; label: string; icon: React.ComponentType<{ className?: string }>; show: boolean }[] = [
    { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: BarChart3, show: true },
    { id: 'articles', label: 'সংবাদ তালিকা', icon: FileText, show: hasPerm('create_article') },
    { id: 'editor', label: 'নতুন সংবাদ', icon: Plus, show: hasPerm('create_article') },
    { id: 'media', label: 'মিডিয়া লাইব্রেরি', icon: ImageIcon, show: hasPerm('manage_media') },
    { id: 'gallery', label: 'ফটো গ্যালারি', icon: ImageIcon, show: hasPerm('manage_media') },
    { id: 'breaking', label: 'ব্রেকিং নিউজ', icon: Radio, show: hasPerm('publish_article') },
    { id: 'categories', label: 'ক্যাটাগরি ও মেনু', icon: FolderTree, show: hasPerm('manage_categories') },
    { id: 'comments', label: 'মন্তব্য মডারেশন', icon: MessageSquare, show: hasPerm('manage_comments') },
    { id: 'reports', label: 'রিপোর্ট ও অভিযোগ', icon: Flag, show: isSuperAdmin },
    { id: 'users', label: 'ব্যবহারকারী ও RBAC', icon: Users, show: hasPerm('manage_users') },
    { id: 'homepage', label: 'হোমপেজ বিল্ডার', icon: LayoutGrid, show: hasPerm('manage_settings') },
    { id: 'ads', label: 'বিজ্ঞাপন ও CTR', icon: Megaphone, show: hasPerm('manage_ads') },
    { id: 'civic', label: 'পোল, চাকরি ও নোটিশ', icon: Briefcase, show: isSuperAdmin },
    { id: 'guideline', label: 'গাইডলাইন', icon: BookOpen, show: true },
    { id: 'newsletter', label: 'নিউজলেটার', icon: Globe, show: hasPerm('manage_settings') },
    { id: 'seo', label: 'SEO ও সাইটম্যাপ', icon: Globe, show: hasPerm('manage_seo') },
    { id: 'settings', label: 'হেডার ও সেটিংস', icon: Settings, show: hasPerm('manage_settings') },
    { id: 'audit', label: 'অডিট লগ', icon: ScrollText, show: hasPerm('view_analytics') },
  ];

  const changeArticleStatus = async (id: string, status: ArticleStatus) => {
    const res = await apiFetch(`/api/cms/articles/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast('সংবাদের অবস্থা হালনাগাদ হয়েছে।', 'success');
      loadArticles();
      loadAnalytics();
      await refreshBootstrap();
      await refreshNotifications();
    }
  };

  const uploadMediaFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('শুধুমাত্র ছবি আপলোড করা যাবে, ভিডিও নয়।', 'error');
      return;
    }
    const fd = new FormData();
    fd.append('image', file);
    fd.append('folder', 'general');
    const res = await apiFetch('/api/cms/media/upload', { method: 'POST', credentials: 'include', body: fd });
    const d = await res.json();
    if (!res.ok) return showToast(d.error || 'আপলোড ব্যর্থ।', 'error');
    showToast('ছবি মিডিয়া লাইব্রেরিতে যুক্ত হয়েছে।', 'success');
    loadMedia();
  };

  const moveSection = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= hpSections.length) return;
    const copy = [...hpSections];
    const tmp = copy[index];
    copy[index] = copy[target];
    copy[target] = tmp;
    setHpSections(copy.map((s, i) => ({ ...s, sort_order: i + 1 })));
  };

  const saveHomepageSections = async () => {
    const res = await apiFetch('/api/cms/homepage-sections', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ sections: hpSections }),
    });
    if (res.ok) {
      await refreshBootstrap();
      showToast('হোমপেজ বিন্যাস সংরক্ষিত হয়েছে।', 'success');
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const payload: Record<string, unknown> = { ...localSettings };
      if (!isSuperAdmin) {
        delete payload.staff_guideline;
        delete payload.staff_guideline_title;
      }
      const res = await apiFetch('/api/cms/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(d.error || 'সাইট সেটিংস সংরক্ষণ করা যায়নি।', 'error');
        return;
      }
      await refreshBootstrap();
      showToast('সাইট সেটিংস সংরক্ষিত হয়েছে।', 'success');
    } finally {
      setSavingSettings(false);
    }
  };

  const uploadBrandLogoFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('শুধুমাত্র ছবি আপলোড করা যাবে।', 'error');
      return;
    }
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('folder', 'branding');
      const res = await apiFetch('/api/cms/media/upload', { method: 'POST', credentials: 'include', body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(d.error || 'লোগো আপলোড ব্যর্থ হয়েছে।', 'error');
        return;
      }
      const url = String(d.media?.url || '');
      setLocalSettings((prev) => ({ ...prev, site_logo: url }));
      showToast('লোগো আপলোড হয়েছে। কার্যকর করতে "সেটিংস সংরক্ষণ করুন" চাপুন।', 'success');
    } finally {
      setUploadingLogo(false);
    }
  };

  const buildCredentialShareText = (u: {
    name: string;
    email: string;
    phone?: string | null;
    roles: string[];
    created_password?: string | null;
    application?: AccountRequestItem | null;
  }) => {
    const roleText = u.roles.join(', ') || 'Reporter';
    const siteName = (settings.site_title || localSettings.site_title || 'আমাদের সংবাদপত্র').trim();
    const lines: string[] = [
      `পোর্টাল: ${siteName}`,
      `ইমেইল: ${u.email}`,
      `পাসওয়ার্ড: ${u.created_password || ''}`,
      `রোল: ${roleText}`,
    ];
    if (u.application) {
      lines.push(
        '',
        '--- আবেদনকারীর এনআইডি ও যোগাযোগ তথ্য ---',
        `পূর্ণ নাম: ${u.application.applicant_name}`,
        `পিতার নাম: ${u.application.father_name}`,
        `মাতার নাম: ${u.application.mother_name}`,
        `জন্ম তারিখ: ${u.application.date_of_birth}`,
        `এনআইডি নম্বর: ${u.application.nid_number}`,
        `ফোন নম্বর: ${u.application.phone}`,
        `স্থায়ী ঠিকানা: ${u.application.permanent_address}`
      );
      if (u.application.present_address) {
        lines.push(`বর্তমান ঠিকানা: ${u.application.present_address}`);
      }
      if (u.application.reason) {
        lines.push(`আবেদনের বিবরণ: ${u.application.reason}`);
      }
    } else {
      lines.push(`নাম: ${u.name}`);
      if (u.phone) lines.push(`ফোন নম্বর: ${u.phone}`);
    }
    lines.push(
      '',
      `অভিনন্দন! ${siteName} পরিবারের একজন সম্মানিত ${roleText} হিসেবে আপনাকে আন্তরিক স্বাগতম। সত্য ও নিষ্ঠার সাথে দায়িত্বশীল সাংবাদিকতায় আপনার পথচলা সফল ও গৌরবময় হোক।`
    );
    return lines.join('\n');
  };

  const copyCredentialText = async (userId: string, text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard unavailable');
      }
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopiedUserId(userId);
    setTimeout(() => setCopiedUserId((cur) => (cur === userId ? null : cur)), 2500);
    showToast('ইমেইল, পাসওয়ার্ড, রোল ও শুভেচ্ছাবার্তা কপি করা হয়েছে।', 'success');
  };

  const maxDaily = Math.max(1, ...(analytics?.dailyViews.map((d) => d.views) || [1]));

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* Top Bar */}
      <div className="pb-4 mb-5 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-red-700 dark:text-red-400">
            নিউজরুম সিএমএস · {user.roles.join(' / ')}
          </span>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-50">
            {settings.site_title} — ব্যবস্থাপনা প্যানেল
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-3 py-2 text-xs border border-stone-300 dark:border-stone-700 hover:border-stone-500"
          >
            পাবলিক সাইট দেখুন
          </button>
          {hasPerm('create_article') && (
            <button
              type="button"
              onClick={() => {
                setEditArticleId(null);
                setModule('editor');
              }}
              className="px-4 py-2 text-xs font-medium bg-red-700 text-white hover:bg-red-800 inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> নতুন সংবাদ
            </button>
          )}
        </div>
      </div>

      <div className="space-y-6">
        {/* 6-Buttons-Per-Row Top Module Bar (Tablet / Laptop / Desktop) */}
        <nav aria-label="নিউজরুম সিএমএস মেনু" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
          {navItems
            .filter((i) => i.show)
            .map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'editor') setEditArticleId(null);
                    setModule(item.id);
                  }}
                  className={`flex items-center gap-2 px-3 py-2.5 text-xs sm:text-sm font-medium text-left border transition-colors min-w-0 ${
                    module === item.id
                      ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900'
                      : 'bg-white dark:bg-[#161B22] border-stone-200 dark:border-stone-800 hover:border-stone-400 text-stone-800 dark:text-stone-200'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
        </nav>

        {/* Main Workspace Viewport */}
        <section className="min-w-0">
          {tabLoading && (
            <div className="mb-4 px-4 py-2.5 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] flex items-center gap-2 text-xs text-stone-600 dark:text-stone-300">
              <Loader2 className="w-4 h-4 animate-spin text-red-700 shrink-0" />
              <span>তথ্য লোড হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন...</span>
            </div>
          )}
          {module === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-xl font-bold">সংবাদ ও পাঠক সারসংক্ষেপ</h2>
                <select
                  value={analyticsDays}
                  onChange={(e) => setAnalyticsDays(Number(e.target.value) as 7 | 30 | 90)}
                  className="px-3 py-1.5 text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                >
                  <option value={7}>গত ৭ দিন</option>
                  <option value={30}>গত ৩০ দিন</option>
                  <option value={90}>গত ৯০ দিন</option>
                </select>
              </div>

              {analytics ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                      { label: 'মোট সংবাদ', val: analytics.summary.total_articles },
                      { label: 'প্রকাশিত', val: analytics.summary.published_articles },
                      { label: 'খসড়া', val: analytics.summary.drafts },
                      { label: 'অনুমোদনের অপেক্ষায়', val: analytics.summary.pending_review },
                      { label: 'মোট পাঠক ভিউ', val: analytics.summary.total_views },
                      { label: 'নিবন্ধিত পাঠক', val: analytics.summary.total_users },
                      { label: 'মন্তব্য', val: analytics.summary.total_comments },
                      { label: 'বুকমার্ক', val: analytics.summary.total_bookmarks },
                    ].map((k) => (
                      <div
                        key={k.label}
                        className="p-4 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22]"
                      >
                        <span className="text-xs text-stone-500 block">{k.label}</span>
                        <span className="font-num text-2xl font-bold text-stone-900 dark:text-stone-100 mt-1 block">
                          {toBanglaDigits(k.val, bn)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Daily Views Chart */}
                  <div className="p-5 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22]">
                    <h3 className="text-sm font-bold mb-4">দৈনিক পাঠক প্রবাহ (Daily Views)</h3>
                    <div className="flex items-end gap-2 h-40">
                      {analytics.dailyViews.map((d) => (
                        <div key={d.day} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                          <span className="text-[11px] font-num text-stone-500">{toBanglaDigits(d.views, bn)}</span>
                          <div
                            className="w-full bg-red-700/85 hover:bg-red-700 transition-colors"
                            style={{ height: `${Math.max(8, Math.round((d.views / maxDaily) * 100))}%` }}
                          />
                          <span className="text-[10px] font-num text-stone-400 truncate max-w-full">
                            {d.day.slice(5)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Top Articles & Categories */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="p-5 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22]">
                      <h3 className="text-sm font-bold mb-3">শীর্ষ পঠিত সংবাদ</h3>
                      <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                        {analytics.topArticles.map((a) => (
                          <div key={a.id} className="py-2 flex justify-between gap-3">
                            <span className="line-clamp-1 font-medium">{a.headline}</span>
                            <span className="font-num text-stone-500 shrink-0">{toBanglaDigits(a.views, bn)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-5 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22]">
                      <h3 className="text-sm font-bold mb-3">শীর্ষ বিভাগ ও ডিভাইস</h3>
                      <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs mb-4">
                        {analytics.topCategories.slice(0, 5).map((c) => (
                          <div key={c.slug} className="py-2 flex justify-between">
                            <span>{c.name_bn}</span>
                            <span className="font-num text-stone-500">{toBanglaDigits(c.total_views, bn)} ভিউ</span>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-3 text-xs text-stone-500 pt-2 border-t border-stone-200 dark:border-stone-800">
                        {analytics.devices.map((dev) => (
                          <span key={dev.device} className="font-num">
                            {dev.device}: {toBanglaDigits(dev.count, bn)}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-6 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] text-sm">
                  সংবাদ তৈরি ও সম্পাদনা শুরু করতে উপরের মেনু ব্যবহার করুন।
                </div>
              )}
            </div>
          )}

          {module === 'articles' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-editorial text-xl font-bold">সংবাদ ব্যবস্থাপনা</h2>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {(
                    [
                      ['all', 'সব'],
                      ['published', 'প্রকাশিত'],
                      ['pending_review', 'অনুমোদনের অপেক্ষায়'],
                      ['draft', 'খসড়া'],
                      ['scheduled', 'নির্ধারিত'],
                      ['trash', 'ট্র্যাশ'],
                    ] as ['all' | ArticleStatus, string][]
                  ).map(([st, lbl]) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setArticleFilter(st)}
                      className={`px-3 py-1.5 border ${
                        articleFilter === st
                          ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900'
                          : 'border-stone-300 dark:border-stone-700'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-stone-200 dark:border-stone-800 text-stone-500">
                    <tr>
                      <th className="py-2 pr-3">শিরোনাম</th>
                      <th className="py-2 pr-3">বিভাগ</th>
                      <th className="py-2 pr-3">প্রতিবেদক</th>
                      <th className="py-2 pr-3">অবস্থা</th>
                      <th className="py-2 pr-3 text-right">ভিউ</th>
                      <th className="py-2 text-right">কার্যক্রম</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {articles.map((a) => (
                      <tr key={a.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/40">
                        <td className="py-2.5 pr-3 font-medium max-w-xs truncate">{a.headline}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{a.category_name_bn}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{a.author_name}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{a.status}</td>
                        <td className="py-2.5 pr-3 text-right font-num">{toBanglaDigits(a.views, bn)}</td>
                        <td className="py-2.5 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditArticleId(a.id);
                              setModule('editor');
                            }}
                            className="text-red-700 hover:underline"
                          >
                            সম্পাদনা
                          </button>
                          {hasPerm('publish_article') && a.status !== 'published' && (
                            <button
                              type="button"
                              onClick={() => void changeArticleStatus(a.id, 'published')}
                              className="text-emerald-700 hover:underline"
                            >
                              প্রকাশ
                            </button>
                          )}
                          {hasPerm('delete_article') && a.status !== 'trash' && (
                            <button
                              type="button"
                              onClick={() =>
                                confirmToast('আপনি কি নিশ্চিতভাবে এই সংবাদটি ট্র্যাশে পাঠাতে চান?', async () => {
                                  const res = await apiFetch(`/api/cms/articles/${a.id}`, {
                                    method: 'DELETE',
                                    credentials: 'include',
                                  });
                                  if (!res.ok) {
                                    const d = await res.json().catch(() => ({}));
                                    showToast(d.error || 'সংবাদ ট্র্যাশে পাঠানো যায়নি।', 'error');
                                    return;
                                  }
                                  showToast('সংবাদটি সফলভাবে ট্র্যাশে পাঠানো হয়েছে।', 'success');
                                  loadArticles();
                                  loadAnalytics();
                                  await refreshBootstrap();
                                })
                              }
                              className="text-stone-500 hover:text-red-700"
                            >
                              ট্র্যাশ
                            </button>
                          )}
                          {hasPerm('delete_article') && a.status === 'trash' && (
                            <button
                              type="button"
                              onClick={() =>
                                confirmToast('আপনি কি নিশ্চিতভাবে এই সংবাদটি স্থায়ীভাবে মুছে ফেলতে চান?', async () => {
                                  const res = await apiFetch(`/api/cms/articles/${a.id}?hard=1`, {
                                    method: 'DELETE',
                                    credentials: 'include',
                                  });
                                  if (!res.ok) {
                                    const d = await res.json().catch(() => ({}));
                                    showToast(d.error || 'সংবাদ স্থায়ীভাবে মুছে ফেলা যায়নি।', 'error');
                                    return;
                                  }
                                  showToast('সংবাদটি স্থায়ীভাবে মুছে ফেলা হয়েছে।', 'success');
                                  loadArticles();
                                  loadAnalytics();
                                  await refreshBootstrap();
                                })
                              }
                              className="text-red-700 hover:underline"
                            >
                              স্থায়ীভাবে মুছুন
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {module === 'editor' && (
            <CmsArticleEditor
              articleId={editArticleId}
              categories={categories}
              onSaved={() => {
                loadArticles();
                loadAnalytics();
                void refreshBootstrap();
                setModule('articles');
              }}
              onCancel={() => setModule('articles')}
            />
          )}

          {module === 'media' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-editorial text-xl font-bold">মিডিয়া লাইব্রেরি (শুধুমাত্র ছবি)</h2>
                  <p className="text-xs text-stone-500 font-num">
                    মোট ছবি: {toBanglaDigits(mediaStats.total_count, bn)} · ব্যবহার:{' '}
                    {toBanglaDigits((mediaStats.total_bytes / (1024 * 1024)).toFixed(2), bn)} MB
                  </p>
                </div>
                <label className="px-4 py-2 text-xs font-medium bg-red-700 text-white cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" /> নতুন ছবি আপলোড
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadMediaFile(f);
                    }}
                  />
                </label>
              </div>

              <input
                type="text"
                value={mediaQuery}
                onChange={(e) => setMediaQuery(e.target.value)}
                placeholder="ফাইলের নাম বা Alt টেক্সট দিয়ে খুঁজুন..."
                className="w-full px-3 py-2 text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
              />

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {media.map((m) => (
                  <div key={m.id} className="border border-stone-200 dark:border-stone-800 p-2 text-xs space-y-1.5">
                    <img src={m.url} alt={m.alt_text || m.filename} className="w-full aspect-[4/3] object-cover" />
                    <p className="font-medium truncate">{m.filename}</p>
                    <p className="text-[11px] text-stone-500 font-num">
                      ব্যবহৃত: {toBanglaDigits(m.usage_count || 0, bn)} বার
                      {(m.usage_count || 0) === 0 ? ' (অব্যবহৃত)' : ''}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(m.url);
                          showToast('URL কপি হয়েছে।', 'success');
                        }}
                        className="inline-flex items-center gap-1 text-stone-600 hover:text-red-700"
                      >
                        <Copy className="w-3 h-3" /> URL
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmToast('আপনি কি নিশ্চিতভাবে এই ছবিটি মিডিয়া লাইব্রেরি থেকে মুছে ফেলতে চান?', async () => {
                            const res = await apiFetch(`/api/cms/media/${m.id}`, {
                              method: 'DELETE',
                              credentials: 'include',
                            });
                            if (!res.ok) {
                              const d = await res.json().catch(() => ({}));
                              showToast(d.error || 'ছবি মুছে ফেলা যায়নি।', 'error');
                              return;
                            }
                            loadMedia();
                            showToast('ছবিটি সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                          })
                        }
                        className="text-red-600 hover:underline"
                        aria-label="ছবি মুছুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {module === 'gallery' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-4">
              <h2 className="font-editorial text-xl font-bold">নতুন ফটো অ্যালবাম তৈরি করুন</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await apiFetch('/api/cms/photos', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                      title: albumForm.title,
                      description: albumForm.description,
                      images: [{ image_url: albumForm.image_url, caption: albumForm.caption }],
                    }),
                  });
                  if (res.ok) {
                    setAlbumForm({ ...albumForm, title: '', description: '', caption: '' });
                    showToast('ফটো অ্যালবাম যুক্ত হয়েছে।', 'success');
                  }
                }}
                className="space-y-3 text-sm max-w-xl"
              >
                <input
                  type="text"
                  required
                  value={albumForm.title}
                  onChange={(e) => setAlbumForm({ ...albumForm, title: e.target.value })}
                  placeholder="অ্যালবামের শিরোনাম"
                  className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
                <input
                  type="text"
                  required
                  value={albumForm.image_url}
                  onChange={(e) => setAlbumForm({ ...albumForm, image_url: e.target.value })}
                  placeholder="ছবির URL"
                  className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
                <input
                  type="text"
                  value={albumForm.caption}
                  onChange={(e) => setAlbumForm({ ...albumForm, caption: e.target.value })}
                  placeholder="ক্যাপশন"
                  className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
                <button type="submit" className="px-4 py-2 text-xs bg-red-700 text-white">
                  অ্যালবাম প্রকাশ করুন
                </button>
              </form>
            </div>
          )}

          {module === 'breaking' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-4">
              <h2 className="font-editorial text-xl font-bold">ব্রেকিং নিউজ টিকার নিয়ন্ত্রণ</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newBreakingTitle.trim()) return;
                  const res = await apiFetch('/api/cms/breaking', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ title: newBreakingTitle, priority: 1, is_active: true }),
                  });
                  if (res.ok) {
                    setNewBreakingTitle('');
                    const d = await apiFetch('/api/cms/breaking', { credentials: 'include' }).then((r) => r.json());
                    setBreakingList(d.items || []);
                    await refreshBootstrap();
                    showToast('ব্রেকিং নিউজ যুক্ত হয়েছে।', 'success');
                  }
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newBreakingTitle}
                  onChange={(e) => setNewBreakingTitle(e.target.value)}
                  placeholder="জরুরি ব্রেকিং সংবাদ লিখুন..."
                  className="flex-1 px-3 py-2 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
                <button type="submit" className="px-4 py-2 text-xs bg-red-700 text-white whitespace-nowrap">
                  যুক্ত করুন
                </button>
              </form>

              <div className="divide-y divide-stone-200 dark:divide-stone-800 text-sm">
                {breakingList.map((b) => (
                  <div key={b.id} className="py-3 flex items-center justify-between gap-4">
                    <span>{b.title}</span>
                    <div className="flex items-center gap-2 text-xs shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/cms/breaking/${b.id}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            credentials: 'include',
                            body: JSON.stringify({ is_active: b.is_active !== 1 }),
                          });
                          const d = await apiFetch('/api/cms/breaking', { credentials: 'include' }).then((r) => r.json());
                          setBreakingList(d.items || []);
                          await refreshBootstrap();
                        }}
                        className="px-2.5 py-1 border border-stone-300 dark:border-stone-700"
                      >
                        {b.is_active ? 'সক্রিয় (নিষ্ক্রিয় করুন)' : 'নিষ্ক্রিয় (সক্রিয় করুন)'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmToast('আপনি কি নিশ্চিতভাবে এই ব্রেকিং নিউজটি মুছে ফেলতে চান?', async () => {
                            const res = await apiFetch(`/api/cms/breaking/${b.id}`, {
                              method: 'DELETE',
                              credentials: 'include',
                            });
                            if (!res.ok) {
                              showToast('ব্রেকিং নিউজ মুছে ফেলা যায়নি।', 'error');
                              return;
                            }
                            setBreakingList((prev) => prev.filter((x) => x.id !== b.id));
                            await refreshBootstrap();
                            showToast('ব্রেকিং নিউজ সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                          })
                        }
                        className="text-red-600 hover:underline"
                      >
                        মুছুন
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {module === 'categories' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-5">
              <h2 className="font-editorial text-xl font-bold">ক্যাটাগরি ও নেভিগেশন মেনু</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await apiFetch('/api/cms/categories', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ name_bn: catBn, name_en: catEn, slug: catSlug, is_in_nav: true }),
                  });
                  if (res.ok) {
                    setCatBn('');
                    setCatEn('');
                    setCatSlug('');
                    const d = await apiFetch('/api/cms/categories', { credentials: 'include' }).then((r) => r.json());
                    setCategories(d.items || []);
                    await refreshBootstrap();
                    showToast('নতুন বিভাগ যুক্ত হয়েছে।', 'success');
                  }
                }}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs"
              >
                <input
                  type="text"
                  required
                  value={catBn}
                  onChange={(e) => setCatBn(e.target.value)}
                  placeholder="বাংলা নাম (যেমন: কৃষি)"
                  className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
                <input
                  type="text"
                  required
                  value={catEn}
                  onChange={(e) => setCatEn(e.target.value)}
                  placeholder="English Name"
                  className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
                <input
                  type="text"
                  required
                  value={catSlug}
                  onChange={(e) => setCatSlug(e.target.value)}
                  placeholder="slug (e.g. agriculture)"
                  className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
                <button type="submit" className="px-4 py-2 bg-red-700 text-white font-medium">
                  বিভাগ যোগ করুন
                </button>
              </form>

              <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                {categories.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-sm">{c.name_bn}</span>{' '}
                      <span className="text-stone-500">({c.slug})</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/cms/categories/${c.id}`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            credentials: 'include',
                            body: JSON.stringify({ is_in_nav: c.is_in_nav !== 1 }),
                          });
                          const d = await apiFetch('/api/cms/categories', { credentials: 'include' }).then((r) => r.json());
                          setCategories(d.items || []);
                          await refreshBootstrap();
                        }}
                        className="px-2.5 py-1 border border-stone-300 dark:border-stone-700"
                      >
                        {c.is_in_nav ? 'নেভ মেনুতে আছে' : 'মেনুতে যোগ করুন'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmToast(`আপনি কি নিশ্চিতভাবে "${c.name_bn}" বিভাগটি মুছে ফেলতে চান?`, async () => {
                            const res = await apiFetch(`/api/cms/categories/${c.id}`, {
                              method: 'DELETE',
                              credentials: 'include',
                            });
                            const d = await res.json().catch(() => ({}));
                            if (!res.ok) {
                              showToast(d.error || 'বিভাগ মুছে ফেলা যায়নি।', 'error');
                              return;
                            }
                            setCategories((prev) => prev.filter((x) => x.id !== c.id));
                            await refreshBootstrap();
                            showToast('বিভাগটি সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                          })
                        }
                        className="px-2.5 py-1 border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                      >
                        মুছুন
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {module === 'comments' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-4">
              <h2 className="font-editorial text-xl font-bold">মন্তব্য মডারেশন</h2>
              <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                {commentsList.map((cm) => (
                  <div key={cm.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-sm">
                        {cm.user_name} · <span className="text-stone-500">{cm.article_headline}</span>
                      </p>
                      <p className="text-stone-700 dark:text-stone-300 mt-1">{cm.content}</p>
                      <span className="text-stone-400">অবস্থা: {cm.status}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/cms/comments/${cm.id}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            credentials: 'include',
                            body: JSON.stringify({ status: 'approved' }),
                          });
                          setCommentsList((prev) => prev.map((x) => (x.id === cm.id ? { ...x, status: 'approved' } : x)));
                        }}
                        className="px-2.5 py-1 border border-emerald-600 text-emerald-700"
                      >
                        অনুমোদন
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/cms/comments/${cm.id}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            credentials: 'include',
                            body: JSON.stringify({ status: 'hidden' }),
                          });
                          setCommentsList((prev) => prev.map((x) => (x.id === cm.id ? { ...x, status: 'hidden' } : x)));
                        }}
                        className="px-2.5 py-1 border border-amber-600 text-amber-700"
                      >
                        লুকান
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmToast('আপনি কি নিশ্চিতভাবে এই মন্তব্যটি মুছে ফেলতে চান?', async () => {
                            const res = await apiFetch(`/api/comments/${cm.id}`, {
                              method: 'DELETE',
                              credentials: 'include',
                            });
                            if (!res.ok) {
                              showToast('মন্তব্য মুছে ফেলা যায়নি।', 'error');
                              return;
                            }
                            setCommentsList((prev) => prev.filter((x) => x.id !== cm.id));
                            showToast('মন্তব্যটি সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                          })
                        }
                        className="px-2.5 py-1 border border-red-600 text-red-700"
                      >
                        মুছুন
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {module === 'reports' && isSuperAdmin && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-editorial text-xl font-bold flex items-center gap-2">
                  <Flag className="w-5 h-5 text-red-700" />
                  পাঠকের পোস্ট ও কমেন্ট রিপোর্ট
                </h2>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setReportSubTab('articles')}
                    className={`px-3 py-1.5 border font-medium ${
                      reportSubTab === 'articles'
                        ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900'
                        : 'border-stone-300 dark:border-stone-700 hover:border-stone-500'
                    }`}
                  >
                    পোস্ট রিপোর্ট ({toBanglaDigits(articleReports.length, bn)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportSubTab('comments')}
                    className={`px-3 py-1.5 border font-medium ${
                      reportSubTab === 'comments'
                        ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900'
                        : 'border-stone-300 dark:border-stone-700 hover:border-stone-500'
                    }`}
                  >
                    কমেন্ট রিপোর্ট ({toBanglaDigits(commentReports.length, bn)})
                  </button>
                </div>
              </div>

              {reportSubTab === 'articles' ? (
                articleReports.length === 0 ? (
                  <p className="text-sm text-stone-500 py-4">এখনো কোনো পোস্টে রিপোর্ট আসেনি।</p>
                ) : (
                  <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                    {articleReports.map((rep) => {
                      const statusLabels: Record<ArticleReportItem['status'], string> = {
                        pending: 'অপেক্ষমাণ',
                        reviewed: 'পর্যালোচিত',
                        resolved: 'সমাধানকৃত',
                        dismissed: 'বাতিল',
                      };
                      return (
                        <div key={rep.id} className="py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 font-semibold border border-red-300 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-300">
                                {rep.reason}
                              </span>
                              <span
                                className={`px-2 py-0.5 border font-medium ${
                                  rep.status === 'pending'
                                    ? 'border-amber-400 text-amber-800 dark:text-amber-300 bg-amber-50/60 dark:bg-amber-950/30'
                                    : rep.status === 'resolved'
                                      ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300'
                                      : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                                }`}
                              >
                                {statusLabels[rep.status]}
                              </span>
                              <span className="text-stone-500 font-num">
                                {formatDhakaDateTime(rep.created_at, bn)}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => navigate(`/${rep.category_slug}/${rep.article_slug}`)}
                              className="font-editorial text-base font-bold text-stone-900 dark:text-stone-100 hover:text-red-700 text-left block"
                            >
                              {rep.article_headline}
                            </button>

                            {rep.details && (
                              <p className="text-stone-700 dark:text-stone-300 leading-relaxed bg-stone-50 dark:bg-stone-900/50 p-2.5 border border-stone-200 dark:border-stone-800">
                                {rep.details}
                              </p>
                            )}

                            <p className="text-stone-500">
                              রিপোর্টকারী: {rep.reporter_name || 'অতিথি পাঠক'}
                              {rep.reporter_email ? ` (${rep.reporter_email})` : ''} · বিভাগ: {rep.category_name_bn}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditArticleId(rep.article_id);
                                setModule('editor');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 hover:border-red-700"
                            >
                              <Pencil className="w-3 h-3" /> সংবাদ সম্পাদনা
                            </button>
                            <select
                              value={rep.status}
                              onChange={async (e) => {
                                const status = e.target.value as ArticleReportItem['status'];
                                const res = await apiFetch(`/api/cms/article-reports/${rep.id}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  credentials: 'include',
                                  body: JSON.stringify({ status }),
                                });
                                if (res.ok) {
                                  setArticleReports((prev) =>
                                    prev.map((x) => (x.id === rep.id ? { ...x, status } : x))
                                  );
                                  showToast('রিপোর্টের অবস্থা হালনাগাদ হয়েছে।', 'success');
                                } else {
                                  showToast('অবস্থা হালনাগাদ করা যায়নি।', 'error');
                                }
                              }}
                              className="px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                            >
                              <option value="pending">অপেক্ষমাণ</option>
                              <option value="reviewed">পর্যালোচিত</option>
                              <option value="resolved">সমাধানকৃত</option>
                              <option value="dismissed">বাতিল</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                confirmToast('আপনি কি নিশ্চিতভাবে এই রিপোর্টটি মুছে ফেলতে চান?', async () => {
                                  const res = await apiFetch(`/api/cms/article-reports/${rep.id}`, {
                                    method: 'DELETE',
                                    credentials: 'include',
                                  });
                                  if (!res.ok) {
                                    showToast('রিপোর্টটি মুছে ফেলা যায়নি।', 'error');
                                    return;
                                  }
                                  setArticleReports((prev) => prev.filter((x) => x.id !== rep.id));
                                  showToast('রিপোর্টটি সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                            >
                              <Trash2 className="w-3 h-3" /> মুছুন
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : commentReports.length === 0 ? (
                <p className="text-sm text-stone-500 py-4">এখনো কোনো মন্তব্যে রিপোর্ট আসেনি।</p>
              ) : (
                <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                  {commentReports.map((rep) => {
                    const statusLabels: Record<CommentReportItem['status'], string> = {
                      pending: 'অপেক্ষমাণ',
                      reviewed: 'পর্যালোচিত',
                      resolved: 'সমাধানকৃত',
                      dismissed: 'বাতিল',
                    };
                    return (
                      <div key={rep.id} className="py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 font-semibold border border-red-300 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-300">
                              {rep.reason}
                            </span>
                            <span
                              className={`px-2 py-0.5 border font-medium ${
                                rep.status === 'pending'
                                  ? 'border-amber-400 text-amber-800 dark:text-amber-300 bg-amber-50/60 dark:bg-amber-950/30'
                                  : rep.status === 'resolved'
                                    ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300'
                                    : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                              }`}
                            >
                              {statusLabels[rep.status]}
                            </span>
                            <span className="text-stone-500">মন্তব্য অবস্থা: {rep.comment_status}</span>
                            <span className="text-stone-500 font-num">
                              {formatDhakaDateTime(rep.created_at, bn)}
                            </span>
                          </div>

                          <p className="text-sm text-stone-900 dark:text-stone-100 bg-stone-50 dark:bg-stone-900/60 p-3 border border-stone-200 dark:border-stone-800 leading-relaxed">
                            “{rep.comment_content}”
                          </p>

                          {rep.details && (
                            <p className="text-stone-600 dark:text-stone-300">
                              রিপোর্টের বিবরণ: {rep.details}
                            </p>
                          )}

                          <div className="text-stone-500 flex flex-wrap gap-x-3 gap-y-1">
                            <span>মন্তব্যকারী: {rep.commenter_name} ({rep.commenter_email})</span>
                            <span>
                              রিপোর্টকারী: {rep.reporter_name || 'পাঠক'}
                              {rep.reporter_email ? ` (${rep.reporter_email})` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => navigate(`/${rep.category_slug}/${rep.article_slug}`)}
                              className="text-red-700 dark:text-red-400 hover:underline"
                            >
                              সংবাদ: {rep.article_headline}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {rep.comment_status !== 'hidden' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await apiFetch(`/api/cms/comment-reports/${rep.id}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  credentials: 'include',
                                  body: JSON.stringify({ status: 'resolved', comment_status: 'hidden' }),
                                });
                                if (res.ok) {
                                  setCommentReports((prev) =>
                                    prev.map((x) =>
                                      x.id === rep.id
                                        ? { ...x, status: 'resolved', comment_status: 'hidden' }
                                        : x
                                    )
                                  );
                                  showToast('মন্তব্যটি লুকানো হয়েছে ও রিপোর্ট সমাধানকৃত হিসেবে চিহ্নিত হয়েছে।', 'success');
                                }
                              }}
                              className="px-2.5 py-1.5 border border-amber-600 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                            >
                              মন্তব্য লুকান
                            </button>
                          )}
                          <select
                            value={rep.status}
                            onChange={async (e) => {
                              const status = e.target.value as CommentReportItem['status'];
                              const res = await apiFetch(`/api/cms/comment-reports/${rep.id}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                credentials: 'include',
                                body: JSON.stringify({ status }),
                              });
                              if (res.ok) {
                                setCommentReports((prev) =>
                                  prev.map((x) => (x.id === rep.id ? { ...x, status } : x))
                                );
                                showToast('মন্তব্য রিপোর্টের অবস্থা হালনাগাদ হয়েছে।', 'success');
                              }
                            }}
                            className="px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                          >
                            <option value="pending">অপেক্ষমাণ</option>
                            <option value="reviewed">পর্যালোচিত</option>
                            <option value="resolved">সমাধানকৃত</option>
                            <option value="dismissed">বাতিল</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              confirmToast('আপনি কি রিপোর্টসহ মূল মন্তব্যটি স্থায়ীভাবে মুছে ফেলতে চান?', async () => {
                                const res = await apiFetch(`/api/cms/comments/${rep.comment_id}`, {
                                  method: 'DELETE',
                                  credentials: 'include',
                                });
                                if (!res.ok) {
                                  showToast('মন্তব্যটি মুছে ফেলা যায়নি।', 'error');
                                  return;
                                }
                                setCommentReports((prev) => prev.filter((x) => x.comment_id !== rep.comment_id));
                                showToast('মন্তব্যটি স্থায়ীভাবে মুছে ফেলা হয়েছে।', 'success');
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                          >
                            <Trash2 className="w-3 h-3" /> মন্তব্য মুছুন
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              confirmToast('আপনি কি শুধু এই রিপোর্টটি মুছে ফেলতে চান?', async () => {
                                const res = await apiFetch(`/api/cms/comment-reports/${rep.id}`, {
                                  method: 'DELETE',
                                  credentials: 'include',
                                });
                                if (!res.ok) {
                                  showToast('রিপোর্টটি মুছে ফেলা যায়নি।', 'error');
                                  return;
                                }
                                setCommentReports((prev) => prev.filter((x) => x.id !== rep.id));
                                showToast('মন্তব্য রিপোর্টটি মুছে ফেলা হয়েছে।', 'success');
                              })
                            }
                            className="px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 hover:border-red-700"
                          >
                            রিপোর্ট মুছুন
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {module === 'users' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-xl font-bold flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-red-700" /> ব্যবহারকারী ও ভূমিকা (RBAC)
                </h2>
                <span className="text-[11px] text-stone-500">
                  সাধারণ পাঠক (User) অ্যাকাউন্ট শুধুমাত্র পাবলিক নিবন্ধন থেকে ব্যবহারকারী নিজে তৈরি করতে পারবেন।
                </span>
              </div>

              {isSuperAdmin && (
                <div className="p-4 border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/40 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-200 dark:border-stone-800">
                    <div>
                      <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                        অ্যাকাউন্টের জন্য আগত আবেদনসমূহ (বাংলাদেশী এনআইডি তথ্যসহ)
                      </h3>
                      <p className="text-[11px] text-stone-500">
                        অপেক্ষমাণ আবেদন থেকে এক ক্লিকে ইমেইল ও পাসওয়ার্ড সেট করে অ্যাকাউন্ট তৈরি করুন
                      </p>
                    </div>
                    <div className="flex items-center gap-1 p-0.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950">
                      <button
                        type="button"
                        onClick={() => setRequestFilter('pending')}
                        className={`px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                          requestFilter === 'pending'
                            ? 'bg-red-700 text-white'
                            : 'text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        অপেক্ষমাণ ({toBanglaDigits(accountRequests.filter((r) => r.status === 'pending').length, bn)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setRequestFilter('all')}
                        className={`px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                          requestFilter === 'all'
                            ? 'bg-red-700 text-white'
                            : 'text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        সকল আবেদন ({toBanglaDigits(accountRequests.length, bn)})
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const visibleReqs =
                      requestFilter === 'pending'
                        ? accountRequests.filter((r) => r.status === 'pending')
                        : accountRequests;
                    if (visibleReqs.length === 0) {
                      return (
                        <p className="text-stone-500 py-2">
                          {requestFilter === 'pending'
                            ? 'বর্তমানে কোনো অপেক্ষমাণ অ্যাকাউন্ট আবেদন নেই।'
                            : 'এখনো কোনো অ্যাকাউন্ট আবেদন জমা পড়েনি।'}
                        </p>
                      );
                    }
                    return (
                      <div className="divide-y divide-stone-200 dark:divide-stone-800">
                        {visibleReqs.map((reqItem) => {
                          const isSelected = selectedRequestForCreate?.id === reqItem.id;
                          return (
                            <div key={reqItem.id} className="py-3 space-y-2">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <p className="font-bold text-sm text-stone-900 dark:text-stone-100">
                                    {reqItem.applicant_name}
                                  </p>
                                  <p className="text-[11px] text-stone-500">
                                    আবেদনকৃত পদ: <span className="font-semibold text-red-700 dark:text-red-400">{reqItem.requested_role}</span>
                                    {' · '}আবেদনের সময়: {formatDhakaDateTime(reqItem.created_at, bn)}
                                    {' · '}অবস্থা:{' '}
                                    <span
                                      className={`font-semibold ${
                                        reqItem.status === 'pending'
                                          ? 'text-amber-700 dark:text-amber-400'
                                          : reqItem.status === 'approved'
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : 'text-red-700 dark:text-red-400'
                                      }`}
                                    >
                                      {reqItem.status === 'pending'
                                        ? 'অপেক্ষমাণ'
                                        : reqItem.status === 'approved'
                                          ? 'অনুমোদিত (অ্যাকাউন্ট তৈরি হয়েছে)'
                                          : 'প্রত্যাখ্যাত'}
                                    </span>
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  {reqItem.status === 'pending' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedRequestForCreate(reqItem);
                                          setStaffForm({
                                            name: reqItem.applicant_name,
                                            email: reqItem.email,
                                            phone: reqItem.phone,
                                            password: '',
                                            role_name: reqItem.requested_role,
                                          });
                                          staffCreateFormRef.current?.scrollIntoView({
                                            behavior: 'smooth',
                                            block: 'center',
                                          });
                                          setTimeout(() => staffPasswordInputRef.current?.focus(), 180);
                                        }}
                                        className={`px-3 py-1.5 font-medium whitespace-nowrap ${
                                          isSelected
                                            ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                                            : 'bg-red-700 text-white hover:bg-red-800'
                                        }`}
                                      >
                                        {isSelected ? 'ফর্মে নির্বাচিত আছে' : 'ইমেইল ও পাসওয়ার্ড দিয়ে অ্যাকাউন্ট তৈরি করুন'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          confirmToast(
                                            `আপনি কি "${reqItem.applicant_name}"-এর আবেদনটি প্রত্যাখ্যান করতে চান?`,
                                            async () => {
                                              const res = await apiFetch(`/api/cms/account-requests/${reqItem.id}`, {
                                                method: 'PATCH',
                                                headers: { 'Content-Type': 'application/json' },
                                                credentials: 'include',
                                                body: JSON.stringify({ status: 'rejected' }),
                                              });
                                              if (!res.ok) {
                                                showToast('আবেদন প্রত্যাখ্যান করা যায়নি।', 'error');
                                                return;
                                              }
                                              setAccountRequests((prev) =>
                                                prev.map((x) =>
                                                  x.id === reqItem.id ? { ...x, status: 'rejected' } : x
                                                )
                                              );
                                              if (selectedRequestForCreate?.id === reqItem.id) {
                                                setSelectedRequestForCreate(null);
                                              }
                                              showToast('আবেদনটি প্রত্যাখ্যান করা হয়েছে।', 'success');
                                            },
                                            'হ্যাঁ, প্রত্যাখ্যান করুন'
                                          )
                                        }
                                        className="px-2.5 py-1.5 border border-amber-600 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 whitespace-nowrap"
                                      >
                                        প্রত্যাখ্যান
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      confirmToast(
                                        `আপনি কি "${reqItem.applicant_name}"-এর আবেদনটি তালিকা থেকে মুছে ফেলতে চান?`,
                                        async () => {
                                          const res = await apiFetch(`/api/cms/account-requests/${reqItem.id}`, {
                                            method: 'DELETE',
                                            credentials: 'include',
                                          });
                                          if (!res.ok) {
                                            showToast('আবেদন মুছে ফেলা যায়নি।', 'error');
                                            return;
                                          }
                                          setAccountRequests((prev) => prev.filter((x) => x.id !== reqItem.id));
                                          if (selectedRequestForCreate?.id === reqItem.id) {
                                            setSelectedRequestForCreate(null);
                                          }
                                          showToast('আবেদনটি মুছে ফেলা হয়েছে।', 'success');
                                        }
                                      )
                                    }
                                    className="px-2.5 py-1.5 border border-red-300 text-red-700 dark:border-red-900 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
                                  >
                                    মুছুন
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1 text-stone-700 dark:text-stone-300 pt-1">
                                <span>
                                  <strong>পিতার নাম:</strong> {reqItem.father_name}
                                </span>
                                <span>
                                  <strong>মাতার নাম:</strong> {reqItem.mother_name}
                                </span>
                                <span className="font-num">
                                  <strong>জন্ম তারিখ:</strong> {reqItem.date_of_birth}
                                </span>
                                <span className="font-num">
                                  <strong>এনআইডি নম্বর:</strong> {reqItem.nid_number}
                                </span>
                                <span>
                                  <strong>ইমেইল:</strong> {reqItem.email}
                                </span>
                                <span className="font-num">
                                  <strong>ফোন নম্বর:</strong> {reqItem.phone}
                                </span>
                                <span className="sm:col-span-2 lg:col-span-3">
                                  <strong>স্থায়ী ঠিকানা:</strong> {reqItem.permanent_address}
                                  {reqItem.present_address ? ` · বর্তমান ঠিকানা: ${reqItem.present_address}` : ''}
                                </span>
                                {reqItem.reason && (
                                  <span className="sm:col-span-2 lg:col-span-3 text-stone-500">
                                    <strong>আবেদনের কারণ/অভিজ্ঞতা:</strong> {reqItem.reason}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}

              {isSuperAdmin ? (
                <form
                  ref={staffCreateFormRef}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setCreatingStaff(true);
                    try {
                      const payload = {
                        ...staffForm,
                        ...(selectedRequestForCreate ? { request_id: selectedRequestForCreate.id } : {}),
                      };
                      const res = await apiFetch('/api/cms/users', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify(payload),
                      });
                      const d = await res.json();
                      if (!res.ok) {
                        showToast(d.error || 'ব্যবহারকারী তৈরি করা যায়নি।', 'error');
                        return;
                      }
                      setUsersList((prev) => [d.user, ...prev]);
                      if (selectedRequestForCreate) {
                        setAccountRequests((prev) =>
                          prev.map((x) =>
                            x.id === selectedRequestForCreate.id
                              ? { ...x, status: 'approved', created_user_id: d.user.id }
                              : x
                          )
                        );
                        setSelectedRequestForCreate(null);
                      }
                      setStaffForm({ name: '', email: '', phone: '', password: '', role_name: 'Reporter' });
                      showToast(`নতুন ${d.user.roles[0]} ব্যবহারকারী সফলভাবে তৈরি হয়েছে।`, 'success');
                    } finally {
                      setCreatingStaff(false);
                    }
                  }}
                  className="p-4 border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                      নতুন Reporter বা Editor তৈরি করুন (সুপার অ্যাডমিন)
                    </h3>
                    <span className="text-[11px] text-stone-500">অনুমোদিত ভূমিকা: Reporter / Editor</span>
                  </div>
                  {selectedRequestForCreate && (
                    <div className="p-2.5 border border-red-300 bg-red-50 dark:bg-red-950/30 dark:border-red-900 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-red-900 dark:text-red-200 font-medium">
                        আবেদনকারী <strong>{selectedRequestForCreate.applicant_name}</strong> (NID:{' '}
                        <span className="font-num">{selectedRequestForCreate.nid_number}</span>)-এর আবেদন থেকে অ্যাকাউন্ট তৈরি হচ্ছে — প্রয়োজনে ইমেইল পরিবর্তন করুন ও পাসওয়ার্ড লিখুন।
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRequestForCreate(null);
                          setStaffForm({ name: '', email: '', phone: '', password: '', role_name: 'Reporter' });
                        }}
                        className="px-2 py-1 border border-red-400 text-red-800 dark:text-red-200 text-[11px]"
                      >
                        বাতিল
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      required
                      value={staffForm.name}
                      onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                      placeholder="পূর্ণ নাম *"
                      className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <input
                      type="email"
                      required
                      value={staffForm.email}
                      onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                      placeholder="ইমেইল *"
                      className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <input
                      type="text"
                      value={staffForm.phone}
                      onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                      placeholder="মোবাইল নম্বর (ঐচ্ছিক)"
                      className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <input
                      ref={staffPasswordInputRef}
                      type="password"
                      required
                      minLength={6}
                      value={staffForm.password}
                      onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                      placeholder="পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *"
                      className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <select
                      value={staffForm.role_name}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, role_name: e.target.value as 'Reporter' | 'Editor' })
                      }
                      className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-medium"
                    >
                      <option value="Reporter">Reporter (প্রতিবেদক)</option>
                      <option value="Editor">Editor (সম্পাদক)</option>
                    </select>
                    <button
                      type="submit"
                      disabled={creatingStaff}
                      className="px-4 py-2 bg-red-700 text-white font-medium hover:bg-red-800 disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
                    >
                      {creatingStaff && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{creatingStaff ? 'তৈরি হচ্ছে...' : 'ব্যবহারকারী তৈরি করুন'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <p className="p-3 border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                  শুধুমাত্র সুপার অ্যাডমিন নতুন Reporter এবং Editor অ্যাকাউন্ট তৈরি করতে পারবেন।
                </p>
              )}

              <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                {usersList.map((u) => {
                  const isRowSuperAdmin = u.roles.includes('Super Admin');
                  const isSelf = u.id === user.id;
                  return (
                    <div key={u.id} className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-sm text-stone-900 dark:text-stone-100">{u.name}</p>
                          {isSelf && (
                            <span className="text-[10px] px-1.5 py-0.5 border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300">
                              আপনি
                            </span>
                          )}
                          {u.is_banned === 1 && (
                            <span className="text-[10px] px-1.5 py-0.5 border border-red-400 bg-red-50 text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300 font-semibold">
                              ব্যানকৃত
                            </span>
                          )}
                        </div>
                        <p className="text-stone-600 dark:text-stone-400">
                          ইমেইল: <span className="font-medium text-stone-800 dark:text-stone-200">{u.email}</span>
                          {u.phone ? ` · ফোন: ${u.phone}` : ''} · ভূমিকা:{' '}
                          <span className="font-medium text-stone-800 dark:text-stone-200">
                            {u.roles.join(', ')}
                          </span>
                          {isSuperAdmin && u.application ? (
                            <span className="font-num"> · এনআইডি: {u.application.nid_number}</span>
                          ) : null}
                        </p>

                        {isSuperAdmin && (u.created_password || u.application) && (
                          <div className="mt-1 inline-flex flex-wrap items-center gap-2 px-2.5 py-1 border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/60">
                            <span className="text-stone-500">
                              {u.application ? 'আবেদন ও অ্যাকাউন্ট তথ্য:' : 'তৈরিকৃত অ্যাকাউন্ট তথ্য:'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setViewCredentialUser(u)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-800 dark:text-stone-100 hover:border-red-700 hover:text-red-700 font-medium"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View (সব তথ্য ও পাসওয়ার্ড)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void copyCredentialText(u.id, buildCredentialShareText(u))}
                              className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 hover:underline font-medium"
                            >
                              {copiedUserId === u.id ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>কপি করুন</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          value={u.roles[0] || 'User'}
                          disabled={isRowSuperAdmin || isSelf}
                          onChange={async (e) => {
                            const role_name = e.target.value;
                            const res = await apiFetch(`/api/cms/users/${u.id}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              credentials: 'include',
                              body: JSON.stringify({ role_name }),
                            });
                            const d = await res.json().catch(() => ({}));
                            if (!res.ok) {
                              showToast(d.error || 'ভূমিকা হালনাগাদ করা যায়নি।', 'error');
                              return;
                            }
                            setUsersList((prev) =>
                              prev.map((x) => (x.id === u.id ? { ...x, roles: [role_name] } : x))
                            );
                            showToast('ব্যবহারকারীর ভূমিকা হালনাগাদ হয়েছে।', 'success');
                          }}
                          className="px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 disabled:opacity-60"
                        >
                          {rolesList
                            .filter((r) => isSuperAdmin || (r.name !== 'Super Admin' && r.name !== 'Admin'))
                            .map((r) => (
                              <option key={r.id} value={r.name}>
                                {r.name}
                              </option>
                            ))}
                        </select>

                        {!isRowSuperAdmin && !isSelf && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = u.is_banned !== 1;
                              const runBanUpdate = async () => {
                                const res = await apiFetch(`/api/cms/users/${u.id}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  credentials: 'include',
                                  body: JSON.stringify({ is_banned: next }),
                                });
                                const d = await res.json().catch(() => ({}));
                                if (!res.ok) {
                                  showToast(d.error || 'অবস্থা পরিবর্তন করা যায়নি।', 'error');
                                  return;
                                }
                                setUsersList((prev) =>
                                  prev.map((x) => (x.id === u.id ? { ...x, is_banned: next ? 1 : 0 } : x))
                                );
                                showToast(
                                  next ? `${u.name}-কে ব্যান করা হয়েছে।` : `${u.name}-এর ব্যান প্রত্যাহার করা হয়েছে।`,
                                  'success'
                                );
                              };
                              if (next) {
                                confirmToast(`আপনি কি নিশ্চিতভাবে ${u.name}-কে ব্যান করতে চান?`, runBanUpdate);
                              } else {
                                void runBanUpdate();
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 border ${
                              u.is_banned
                                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                                : 'border-amber-600 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                            }`}
                          >
                            <Ban className="w-3 h-3" />
                            <span>{u.is_banned ? 'ব্যান তুলুন' : 'ব্যান করুন'}</span>
                          </button>
                        )}

                        {isSuperAdmin && !isRowSuperAdmin && !isSelf && (
                          <button
                            type="button"
                            onClick={() =>
                              confirmToast(
                                `আপনি কি নিশ্চিতভাবে "${u.name}" (${u.email}) অ্যাকাউন্টটি স্থায়ীভাবে মুছে ফেলতে চান?`,
                                async () => {
                                  const res = await apiFetch(`/api/cms/users/${u.id}`, {
                                    method: 'DELETE',
                                    credentials: 'include',
                                  });
                                  const d = await res.json().catch(() => ({}));
                                  if (!res.ok) {
                                    showToast(d.error || 'ব্যবহারকারীকে মুছে ফেলা যায়নি।', 'error');
                                    return;
                                  }
                                  setUsersList((prev) => prev.filter((x) => x.id !== u.id));
                                  showToast('ব্যবহারকারীকে সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                                }
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>মুছুন</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {module === 'homepage' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-xl font-bold">হোমপেজ সেকশন বিল্ডার</h2>
                <button
                  type="button"
                  onClick={() => void saveHomepageSections()}
                  className="px-4 py-2 text-xs font-medium bg-red-700 text-white"
                >
                  বিন্যাস সংরক্ষণ করুন
                </button>
              </div>
              <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                {hpSections.map((s, idx) => (
                  <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="font-num text-stone-400 w-5">{toBanglaDigits(idx + 1, bn)}</span>
                      <input
                        type="text"
                        value={s.title_bn}
                        onChange={(e) =>
                          setHpSections((prev) =>
                            prev.map((x) => (x.id === s.id ? { ...x, title_bn: e.target.value } : x))
                          )
                        }
                        className="px-2.5 py-1 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-medium"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={s.is_visible === 1}
                          onChange={(e) =>
                            setHpSections((prev) =>
                              prev.map((x) => (x.id === s.id ? { ...x, is_visible: e.target.checked ? 1 : 0 } : x))
                            )
                          }
                        />
                        দৃশ্যমান
                      </label>
                      <button
                        type="button"
                        onClick={() => moveSection(idx, -1)}
                        className="p-1.5 border border-stone-300 dark:border-stone-700"
                        aria-label="উপরে তুলুন"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSection(idx, 1)}
                        className="p-1.5 border border-stone-300 dark:border-stone-700"
                        aria-label="নিচে নামান"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {module === 'ads' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-5">
              <h2 className="font-editorial text-xl font-bold">বিজ্ঞাপন ও CTR ব্যবস্থাপনা</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await apiFetch('/api/cms/ads', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify(adForm),
                  });
                  if (res.ok) {
                    setAdForm({ ...adForm, advertiser: '', title: '' });
                    const d = await apiFetch('/api/cms/ads', { credentials: 'include' }).then((r) => r.json());
                    setAdsList(d.items || []);
                    await refreshBootstrap();
                    showToast('বিজ্ঞাপন যুক্ত হয়েছে।', 'success');
                  }
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
              >
                <input
                  type="text"
                  required
                  value={adForm.advertiser}
                  onChange={(e) => setAdForm({ ...adForm, advertiser: e.target.value })}
                  placeholder="বিজ্ঞাপনদাতার নাম"
                  className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
                <input
                  type="text"
                  required
                  value={adForm.title}
                  onChange={(e) => setAdForm({ ...adForm, title: e.target.value })}
                  placeholder="বিজ্ঞাপনের শিরোনাম"
                  className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
                <select
                  value={adForm.placement}
                  onChange={(e) => setAdForm({ ...adForm, placement: e.target.value as Advertisement['placement'] })}
                  className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                >
                  <option value="homepage">হোমপেজ ব্যানার</option>
                  <option value="sidebar">সাইডবার</option>
                  <option value="article">আর্টিকেল</option>
                  <option value="header">হেডার</option>
                </select>
                <button type="submit" className="px-4 py-2 bg-red-700 text-white font-medium">
                  নতুন বিজ্ঞাপন যোগ করুন
                </button>
              </form>

              <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                {adsList.map((ad) => {
                  const ctr = ad.impressions > 0 ? ((ad.clicks / ad.impressions) * 100).toFixed(2) : '0.00';
                  return (
                    <div key={ad.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm">{ad.advertiser} — {ad.title}</p>
                        <p className="text-stone-500 font-num">
                          অবস্থান: {ad.placement} · ইম্প্রেশন: {toBanglaDigits(ad.impressions, bn)} · ক্লিক:{' '}
                          {toBanglaDigits(ad.clicks, bn)} · CTR: {toBanglaDigits(ctr, bn)}%
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const next = ad.status === 'active' ? 'paused' : 'active';
                            await apiFetch(`/api/cms/ads/${ad.id}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              credentials: 'include',
                              body: JSON.stringify({ status: next }),
                            });
                            setAdsList((prev) => prev.map((x) => (x.id === ad.id ? { ...x, status: next } : x)));
                          }}
                          className="px-3 py-1 border border-stone-300 dark:border-stone-700"
                        >
                          {ad.status === 'active' ? 'চালু (বিরতি দিন)' : 'বিরতি (চালু করুন)'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            confirmToast('আপনি কি নিশ্চিতভাবে এই বিজ্ঞাপনটি মুছে ফেলতে চান?', async () => {
                              const res = await apiFetch(`/api/cms/ads/${ad.id}`, {
                                method: 'DELETE',
                                credentials: 'include',
                              });
                              if (!res.ok) {
                                showToast('বিজ্ঞাপন মুছে ফেলা যায়নি।', 'error');
                                return;
                              }
                              setAdsList((prev) => prev.filter((x) => x.id !== ad.id));
                              await refreshBootstrap();
                              showToast('বিজ্ঞাপনটি সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                            })
                          }
                          className="px-3 py-1 border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                        >
                          মুছুন
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {module === 'civic' && isSuperAdmin && (
            <div className="space-y-6">
              {/* Polls Management (Super Admin) */}
              <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-editorial text-lg font-bold">
                    {editingPollId ? 'জনমত জরিপ সম্পাদনা (সুপার অ্যাডমিন)' : 'নতুন জনমত জরিপ (Poll)'}
                  </h3>
                  {editingPollId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPollId(null);
                        setPollQuestion('');
                        setPollOptionsText('হ্যাঁ\nনা\nমতামত নেই');
                        setPollIsActive(true);
                      }}
                      className="text-xs text-stone-500 hover:text-red-700"
                    >
                      নতুন যোগ করুন
                    </button>
                  )}
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const opts = pollOptionsText
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (editingPollId) {
                      const res = await apiFetch(`/api/cms/polls/${editingPollId}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({
                          question: pollQuestion,
                          options: opts,
                          is_active: pollIsActive,
                        }),
                      });
                      const d = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        showToast(d.error || 'জরিপ হালনাগাদ করা যায়নি।', 'error');
                        return;
                      }
                      setEditingPollId(null);
                      setPollQuestion('');
                      setPollOptionsText('হ্যাঁ\nনা\nমতামত নেই');
                      setPollIsActive(true);
                      const refreshed = await apiFetch('/api/cms/polls', { credentials: 'include' }).then((r) => r.json());
                      setPollsList(refreshed.items || []);
                      showToast('জরিপ সফলভাবে হালনাগাদ হয়েছে।', 'success');
                      return;
                    }
                    const res = await apiFetch('/api/cms/polls', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      credentials: 'include',
                      body: JSON.stringify({
                        question: pollQuestion,
                        options: opts,
                        is_active: pollIsActive,
                      }),
                    });
                    const d = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      showToast(d.error || 'জরিপ প্রকাশ করা যায়নি।', 'error');
                      return;
                    }
                    setPollQuestion('');
                    setPollOptionsText('হ্যাঁ\nনা\nমতামত নেই');
                    setPollIsActive(true);
                    const refreshed = await apiFetch('/api/cms/polls', { credentials: 'include' }).then((r) => r.json());
                    setPollsList(refreshed.items || []);
                    void refreshNotifications();
                    showToast('নতুন জরিপ প্রকাশিত হয়েছে।', 'success');
                  }}
                  className="space-y-2.5 text-xs"
                >
                  <input
                    type="text"
                    required
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="জরিপের প্রশ্ন লিখুন..."
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                  <textarea
                    rows={3}
                    required
                    value={pollOptionsText}
                    onChange={(e) => setPollOptionsText(e.target.value)}
                    placeholder="প্রতি লাইনে একটি করে বিকল্প লিখুন..."
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={pollIsActive}
                      onChange={(e) => setPollIsActive(e.target.checked)}
                    />
                    <span>সক্রিয় রাখুন</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <button type="submit" className="px-4 py-2 bg-red-700 text-white font-medium">
                      {editingPollId ? 'জরিপ হালনাগাদ করুন' : 'জরিপ প্রকাশ করুন'}
                    </button>
                    {editingPollId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPollId(null);
                          setPollQuestion('');
                          setPollOptionsText('হ্যাঁ\nনা\nমতামত নেই');
                          setPollIsActive(true);
                        }}
                        className="px-4 py-2 border border-stone-300 dark:border-stone-700"
                      >
                        বাতিল
                      </button>
                    )}
                  </div>
                </form>

                <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-2">
                  <h4 className="text-sm font-bold">
                    সকল জনমত জরিপ ({toBanglaDigits(pollsList.length, bn)})
                  </h4>
                  {pollsList.length === 0 ? (
                    <p className="text-xs text-stone-500">এখনো কোনো জরিপ প্রকাশিত হয়নি।</p>
                  ) : (
                    <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                      {pollsList.map((p) => (
                        <div key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-sm text-stone-900 dark:text-stone-100">
                                {p.question}
                              </span>
                              {!p.is_active && <span className="text-[11px] text-stone-400">[নিষ্ক্রিয়]</span>}
                            </div>
                            <p className="text-stone-500 mt-1 font-num">
                              বিকল্প: {p.options.map((o) => `${o.label} (${toBanglaDigits(o.votes_count, bn)})`).join(' · ')}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPollId(p.id);
                                setPollQuestion(p.question);
                                setPollOptionsText(p.options.map((o) => o.label).join('\n'));
                                setPollIsActive(p.is_active === 1);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-stone-700 hover:border-stone-500"
                            >
                              <Pencil className="w-3 h-3" /> সম্পাদনা
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                confirmToast('আপনি কি নিশ্চিতভাবে এই জনমত জরিপটি মুছে ফেলতে চান?', async () => {
                                  const res = await apiFetch(`/api/cms/polls/${p.id}`, {
                                    method: 'DELETE',
                                    credentials: 'include',
                                  });
                                  const d = await res.json().catch(() => ({}));
                                  if (!res.ok) {
                                    showToast(d.error || 'জরিপটি মুছে ফেলা যায়নি।', 'error');
                                    return;
                                  }
                                  if (editingPollId === p.id) {
                                    setEditingPollId(null);
                                    setPollQuestion('');
                                    setPollOptionsText('হ্যাঁ\nনা\nমতামত নেই');
                                  }
                                  setPollsList((prev) => prev.filter((x) => x.id !== p.id));
                                  showToast('জরিপটি সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                            >
                              <Trash2 className="w-3 h-3" /> মুছুন
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Jobs Create / Edit Form */}
                <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-editorial text-lg font-bold">
                      {editingJobId ? 'চাকরি বিজ্ঞপ্তি সম্পাদনা (সুপার অ্যাডমিন)' : 'চাকরি বিজ্ঞপ্তি যোগ'}
                    </h3>
                    {editingJobId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingJobId(null);
                          setJobForm({
                            company: '',
                            position: '',
                            location: 'ফুলবাড়ীয়া, ময়মনসিংহ',
                            salary: '',
                            deadline: '2026-12-31',
                            requirements: '',
                            application_url: '/contact',
                            description: '',
                            is_active: true,
                          });
                        }}
                        className="text-xs text-stone-500 hover:text-red-700"
                      >
                        নতুন যোগ করুন
                      </button>
                    )}
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (editingJobId) {
                        const res = await apiFetch(`/api/cms/jobs/${editingJobId}`, {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          credentials: 'include',
                          body: JSON.stringify(jobForm),
                        });
                        const d = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          showToast(d.error || 'চাকরির বিজ্ঞপ্তি হালনাগাদ করা যায়নি।', 'error');
                          return;
                        }
                        setEditingJobId(null);
                        setJobForm({
                          company: '',
                          position: '',
                          location: 'ফুলবাড়ীয়া, ময়মনসিংহ',
                          salary: '',
                          deadline: '2026-12-31',
                          requirements: '',
                          application_url: '/contact',
                          description: '',
                          is_active: true,
                        });
                        const refreshed = await apiFetch('/api/cms/jobs', { credentials: 'include' }).then((r) => r.json());
                        setJobsList(refreshed.items || []);
                        showToast('চাকরির বিজ্ঞপ্তি সফলভাবে হালনাগাদ হয়েছে।', 'success');
                        return;
                      }
                      const res = await apiFetch('/api/cms/jobs', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify(jobForm),
                      });
                      const d = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        showToast(d.error || 'চাকরির বিজ্ঞপ্তি প্রকাশ করা যায়নি।', 'error');
                        return;
                      }
                      setJobForm({
                        company: '',
                        position: '',
                        location: 'ফুলবাড়ীয়া, ময়মনসিংহ',
                        salary: '',
                        deadline: '2026-12-31',
                        requirements: '',
                        application_url: '/contact',
                        description: '',
                        is_active: true,
                      });
                      const refreshed = await apiFetch('/api/cms/jobs', { credentials: 'include' }).then((r) => r.json());
                      setJobsList(refreshed.items || []);
                      void refreshNotifications();
                      showToast('চাকরির বিজ্ঞপ্তি যুক্ত হয়েছে।', 'success');
                    }}
                    className="space-y-2 text-xs"
                  >
                    <input
                      type="text"
                      required
                      value={jobForm.company}
                      onChange={(e) => setJobForm({ ...jobForm, company: e.target.value })}
                      placeholder="প্রতিষ্ঠানের নাম"
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <input
                      type="text"
                      required
                      value={jobForm.position}
                      onChange={(e) => setJobForm({ ...jobForm, position: e.target.value })}
                      placeholder="পদের নাম"
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={jobForm.location}
                        onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
                        placeholder="কর্মস্থল"
                        className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                      <input
                        type="text"
                        value={jobForm.salary}
                        onChange={(e) => setJobForm({ ...jobForm, salary: e.target.value })}
                        placeholder="বেতন (ঐচ্ছিক)"
                        className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="date"
                        required
                        value={jobForm.deadline}
                        onChange={(e) => setJobForm({ ...jobForm, deadline: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                      <input
                        type="text"
                        value={jobForm.application_url}
                        onChange={(e) => setJobForm({ ...jobForm, application_url: e.target.value })}
                        placeholder="আবেদনের লিংক (/contact)"
                        className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      value={jobForm.requirements}
                      onChange={(e) => setJobForm({ ...jobForm, requirements: e.target.value })}
                      placeholder="শিক্ষাগত যোগ্যতা"
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <textarea
                      rows={2}
                      required
                      value={jobForm.description}
                      onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                      placeholder="বিস্তারিত বিবরণ"
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={jobForm.is_active}
                        onChange={(e) => setJobForm({ ...jobForm, is_active: e.target.checked })}
                      />
                      <span>সক্রিয় রাখুন</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button type="submit" className="px-4 py-2 bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900">
                        {editingJobId ? 'চাকরি হালনাগাদ করুন' : 'চাকরি প্রকাশ করুন'}
                      </button>
                      {editingJobId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingJobId(null);
                            setJobForm({
                              company: '',
                              position: '',
                              location: 'ফুলবাড়ীয়া, ময়মনসিংহ',
                              salary: '',
                              deadline: '2026-12-31',
                              requirements: '',
                              application_url: '/contact',
                              description: '',
                              is_active: true,
                            });
                          }}
                          className="px-4 py-2 border border-stone-300 dark:border-stone-700"
                        >
                          বাতিল
                        </button>
                      )}
                    </div>
                  </form>
                </div>

                {/* Notices Create / Edit Form */}
                <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-editorial text-lg font-bold">
                      {editingNoticeId ? 'নোটিশ সম্পাদনা করুন (সুপার অ্যাডমিন)' : 'নোটিশ বোর্ড যোগ'}
                    </h3>
                    {editingNoticeId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoticeId(null);
                          setNoticeForm({ title: '', notice_type: 'public', body: '', is_active: true });
                        }}
                        className="text-xs text-stone-500 hover:text-red-700"
                      >
                        নতুন যোগ করুন
                      </button>
                    )}
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (editingNoticeId) {
                        const res = await apiFetch(`/api/cms/notices/${editingNoticeId}`, {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          credentials: 'include',
                          body: JSON.stringify(noticeForm),
                        });
                        const d = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          showToast(d.error || 'নোটিশ হালনাগাদ করা যায়নি।', 'error');
                          return;
                        }
                        setEditingNoticeId(null);
                        setNoticeForm({ title: '', notice_type: 'public', body: '', is_active: true });
                        const refreshed = await apiFetch('/api/cms/notices', { credentials: 'include' }).then((r) =>
                          r.json()
                        );
                        setNoticesList(refreshed.items || []);
                        showToast('নোটিশ সফলভাবে হালনাগাদ হয়েছে।', 'success');
                        return;
                      }
                      const res = await apiFetch('/api/cms/notices', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify(noticeForm),
                      });
                      const d = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        showToast(d.error || 'নোটিশ প্রকাশ করা যায়নি।', 'error');
                        return;
                      }
                      setNoticeForm({ title: '', notice_type: 'public', body: '', is_active: true });
                      const refreshed = await apiFetch('/api/cms/notices', { credentials: 'include' }).then((r) =>
                        r.json()
                      );
                      setNoticesList(refreshed.items || []);
                      void refreshNotifications();
                      showToast('নোটিশ প্রকাশিত হয়েছে।', 'success');
                    }}
                    className="space-y-2 text-xs"
                  >
                    <input
                      type="text"
                      required
                      value={noticeForm.title}
                      onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                      placeholder="নোটিশের শিরোনাম"
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <select
                      value={noticeForm.notice_type}
                      onChange={(e) =>
                        setNoticeForm({ ...noticeForm, notice_type: e.target.value as NoticeItem['notice_type'] })
                      }
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    >
                      <option value="public">জনস্বার্থ নোটিশ</option>
                      <option value="education">শিক্ষা নোটিশ</option>
                      <option value="job">নিয়োগ নোটিশ</option>
                      <option value="emergency">জরুরি বিজ্ঞপ্তি</option>
                      <option value="announcement">সাধারণ ঘোষণা</option>
                    </select>
                    <textarea
                      rows={4}
                      required
                      value={noticeForm.body}
                      onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })}
                      placeholder="নোটিশের বিস্তারিত..."
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={noticeForm.is_active}
                        onChange={(e) => setNoticeForm({ ...noticeForm, is_active: e.target.checked })}
                      />
                      <span>সক্রিয় রাখুন</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        className="px-4 py-2 bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                      >
                        {editingNoticeId ? 'নোটিশ হালনাগাদ করুন' : 'নোটিশ প্রকাশ করুন'}
                      </button>
                      {editingNoticeId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoticeId(null);
                            setNoticeForm({ title: '', notice_type: 'public', body: '', is_active: true });
                          }}
                          className="px-4 py-2 border border-stone-300 dark:border-stone-700"
                        >
                          বাতিল
                        </button>
                      )}
                    </div>
                  </form>
                </div>
              </div>

              {/* Published Jobs List */}
              <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-3">
                <h3 className="font-editorial text-lg font-bold">
                  প্রকাশিত চাকরি বিজ্ঞপ্তিসমূহ ({toBanglaDigits(jobsList.length, bn)})
                </h3>
                {jobsList.length === 0 ? (
                  <p className="text-xs text-stone-500">এখনো কোনো চাকরি বিজ্ঞপ্তি প্রকাশিত হয়নি।</p>
                ) : (
                  <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                    {jobsList.map((j) => (
                      <div key={j.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-stone-900 dark:text-stone-100">
                              {j.position}
                            </span>
                            <span className="text-stone-500">({j.company})</span>
                            {!j.is_active && <span className="text-[11px] text-stone-400">[নিষ্ক্রিয়]</span>}
                          </div>
                          <p className="text-stone-600 dark:text-stone-400 mt-0.5 font-num">
                            {j.location} {j.salary ? `· বেতন: ${j.salary}` : ''} · শেষ তারিখ: {toBanglaDigits(j.deadline, bn)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingJobId(j.id);
                              setJobForm({
                                company: j.company,
                                position: j.position,
                                location: j.location,
                                salary: j.salary || '',
                                deadline: j.deadline,
                                requirements: j.requirements,
                                application_url: j.application_url || '/contact',
                                description: j.description,
                                is_active: j.is_active === 1,
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-stone-700 hover:border-stone-500"
                          >
                            <Pencil className="w-3 h-3" /> সম্পাদনা
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              confirmToast('আপনি কি নিশ্চিতভাবে এই চাকরি বিজ্ঞপ্তিটি মুছে ফেলতে চান?', async () => {
                                const res = await apiFetch(`/api/cms/jobs/${j.id}`, {
                                  method: 'DELETE',
                                  credentials: 'include',
                                });
                                const d = await res.json().catch(() => ({}));
                                if (!res.ok) {
                                  showToast(d.error || 'চাকরির বিজ্ঞপ্তি মুছে ফেলা যায়নি।', 'error');
                                  return;
                                }
                                if (editingJobId === j.id) {
                                  setEditingJobId(null);
                                }
                                setJobsList((prev) => prev.filter((x) => x.id !== j.id));
                                showToast('চাকরি বিজ্ঞপ্তিটি সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                          >
                            <Trash2 className="w-3 h-3" /> মুছুন
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Published Notices List */}
              <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-3">
                <h3 className="font-editorial text-lg font-bold">
                  প্রকাশিত নোটিশসমূহ ({toBanglaDigits(noticesList.length, bn)})
                </h3>
                {noticesList.length === 0 ? (
                  <p className="text-xs text-stone-500">এখনো কোনো নোটিশ প্রকাশিত হয়নি।</p>
                ) : (
                  <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                    {noticesList.map((n) => (
                      <div key={n.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-stone-900 dark:text-stone-100">
                              {n.title}
                            </span>
                            <span className="text-[11px] text-red-700 dark:text-red-400">({n.notice_type})</span>
                            {!n.is_active && <span className="text-[11px] text-stone-400">[নিষ্ক্রিয়]</span>}
                          </div>
                          <p className="text-stone-600 dark:text-stone-400 mt-1 line-clamp-2">{n.body}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoticeId(n.id);
                              setNoticeForm({
                                title: n.title,
                                notice_type: n.notice_type,
                                body: n.body,
                                is_active: n.is_active === 1,
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-stone-700 hover:border-stone-500"
                          >
                            <Pencil className="w-3 h-3" /> সম্পাদনা
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              confirmToast('আপনি কি নিশ্চিতভাবে এই নোটিশটি মুছে ফেলতে চান?', async () => {
                                const res = await apiFetch(`/api/cms/notices/${n.id}`, {
                                  method: 'DELETE',
                                  credentials: 'include',
                                });
                                const d = await res.json().catch(() => ({}));
                                if (!res.ok) {
                                  showToast(d.error || 'নোটিশ মুছে ফেলা যায়নি।', 'error');
                                  return;
                                }
                                if (editingNoticeId === n.id) {
                                  setEditingNoticeId(null);
                                  setNoticeForm({ title: '', notice_type: 'public', body: '', is_active: true });
                                }
                                setNoticesList((prev) => prev.filter((x) => x.id !== n.id));
                                showToast('নোটিশটি সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                          >
                            <Trash2 className="w-3 h-3" /> মুছুন
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {module === 'guideline' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-200 dark:border-stone-800">
                <div>
                  <h2 className="font-editorial text-xl font-bold flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-red-700" />
                    নিউজরুম কর্মী গাইডলাইন ও নীতিমালা
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    সাধারণ পাঠক (User) ছাড়া সকল কর্মী (Super Admin, Editor, Reporter ইত্যাদি) লগইন করার সাথে সাথেই এই নির্দেশিকা দেখতে পাবেন।
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGuidelineModalOpen(true)}
                  className="px-3.5 py-2 text-xs border border-stone-300 dark:border-stone-700 hover:border-red-700 inline-flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" /> পপআপ প্রিভিউ দেখুন
                </button>
              </div>

              {isSuperAdmin ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSavingGuideline(true);
                    try {
                      const res = await apiFetch('/api/cms/settings', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({
                          staff_guideline_title: localSettings.staff_guideline_title,
                          staff_guideline: localSettings.staff_guideline,
                        }),
                      });
                      const d = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        showToast(d.error || 'গাইডলাইন সংরক্ষণ করা যায়নি।', 'error');
                        return;
                      }
                      await refreshBootstrap();
                      showToast('কর্মী গাইডলাইন সফলভাবে সংরক্ষিত হয়েছে।', 'success');
                    } finally {
                      setSavingGuideline(false);
                    }
                  }}
                  className="space-y-4 text-xs"
                >
                  <div>
                    <label className="block mb-1.5 font-semibold text-stone-800 dark:text-stone-200">
                      গাইডলাইনের শিরোনাম
                    </label>
                    <input
                      type="text"
                      required
                      value={localSettings.staff_guideline_title}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({ ...prev, staff_guideline_title: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1.5 font-semibold text-stone-800 dark:text-stone-200">
                      বিস্তারিত নির্দেশিকা (প্রতিটি অনুচ্ছেদ আলাদা লাইনে লিখুন)
                    </label>
                    <textarea
                      rows={10}
                      required
                      value={localSettings.staff_guideline}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({ ...prev, staff_guideline: e.target.value }))
                      }
                      className="w-full px-3 py-2.5 text-sm leading-relaxed border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingGuideline}
                    className="px-4 py-2 bg-red-700 text-white font-medium hover:bg-red-800 disabled:opacity-60 inline-flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {savingGuideline ? 'সংরক্ষণ হচ্ছে...' : 'গাইডলাইন সংরক্ষণ করুন'}
                  </button>
                </form>
              ) : (
                <div className="space-y-3 text-sm">
                  <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-stone-100">
                    {settings.staff_guideline_title}
                  </h3>
                  {(settings.staff_guideline || '')
                    .split(/\n+/)
                    .map((line) => line.trim())
                    .filter(Boolean)
                    .map((line, i) => (
                      <div
                        key={i}
                        className="p-3 border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-950/50 leading-relaxed"
                      >
                        {line}
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {module === 'newsletter' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5">
              <h2 className="font-editorial text-xl font-bold mb-4">
                নিউজলেটার সাবস্ক্রাইবার ({toBanglaDigits(subscribers.length, bn)})
              </h2>
              <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                {subscribers.length === 0 ? (
                  <p className="text-stone-500">এখনো কোনো সাবস্ক্রাইবার যুক্ত হয়নি।</p>
                ) : (
                  subscribers.map((s) => (
                    <div key={s.id} className="py-2.5 flex justify-between">
                      <span className="font-medium">{s.email}</span>
                      <span className="text-stone-500">
                        {s.frequency} · {formatDhakaDateTime(s.created_at, bn)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {module === 'seo' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-4 text-sm">
              <h2 className="font-editorial text-xl font-bold">SEO, Google News এবং ফিড এন্ডপয়েন্ট</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="p-3 border border-stone-200 dark:border-stone-800 hover:border-red-700 flex justify-between">
                  <span>স্ট্যান্ডার্ড Sitemap XML</span>
                  <span className="text-red-700">/sitemap.xml</span>
                </a>
                <a href="/news-sitemap.xml" target="_blank" rel="noreferrer" className="p-3 border border-stone-200 dark:border-stone-800 hover:border-red-700 flex justify-between">
                  <span>Google News Sitemap</span>
                  <span className="text-red-700">/news-sitemap.xml</span>
                </a>
                <a href="/rss.xml" target="_blank" rel="noreferrer" className="p-3 border border-stone-200 dark:border-stone-800 hover:border-red-700 flex justify-between">
                  <span>RSS 2.0 সংবাদ ফিড</span>
                  <span className="text-red-700">/rss.xml</span>
                </a>
                <a href="/robots.txt" target="_blank" rel="noreferrer" className="p-3 border border-stone-200 dark:border-stone-800 hover:border-red-700 flex justify-between">
                  <span>Robots.txt নির্দেশিকা</span>
                  <span className="text-red-700">/robots.txt</span>
                </a>
              </div>
            </div>
          )}

          {module === 'settings' && (
            <form
              onSubmit={saveSettings}
              className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-6 text-xs"
            >
              <div>
                <h2 className="font-editorial text-xl font-bold">সাইট, হেডার, ফুটার ও লোগো সেটিংস</h2>
                <p className="text-stone-500 mt-1">
                  এখান থেকে হেডার, ফুটার, লোগো ও পত্রিকার নামের প্রদর্শন নিয়ন্ত্রণ করুন — যা ওয়েবসাইট, প্রিন্ট এবং PDF-এ সাথে সাথে প্রতিফলিত হবে।
                </p>
              </div>

              {/* Logo & Show/Hide Branding Controls */}
              <div className="p-4 border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/40 space-y-4">
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  ওয়েবসাইট লোগো ও নাম প্রদর্শন (হেডার, ফুটার ও প্রিন্ট/PDF)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-3 flex items-center gap-3">
                    {localSettings.site_logo ? (
                      <img
                        src={localSettings.site_logo}
                        alt="ওয়েবসাইট লোগো"
                        className="h-12 w-auto max-w-[140px] object-contain border border-stone-300 dark:border-stone-700 bg-white p-1"
                      />
                    ) : (
                      <div className="w-12 h-12 bg-red-700 text-white font-editorial font-bold text-xl flex items-center justify-center shrink-0">
                        {localSettings.header_logo_text || 'ফু'}
                      </div>
                    )}
                  </div>
                  <div className="md:col-span-6">
                    <label className="block mb-1 font-medium">লোগো ছবির URL (ঐচ্ছিক — খালি থাকলে মনোগ্রাম অক্ষর দেখাবে)</label>
                    <input
                      type="text"
                      value={localSettings.site_logo}
                      onChange={(e) => setLocalSettings({ ...localSettings, site_logo: e.target.value })}
                      placeholder="/uploads/logo.png বা https://..."
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div className="md:col-span-3 flex flex-wrap gap-2 pt-4 md:pt-5">
                    <label className="px-3 py-2 bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 cursor-pointer inline-flex items-center gap-1.5 font-medium">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingLogo ? 'আপলোড...' : 'লোগো আপলোড'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        className="hidden"
                        disabled={uploadingLogo}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void uploadBrandLogoFile(f);
                        }}
                      />
                    </label>
                    {localSettings.site_logo && (
                      <button
                        type="button"
                        onClick={() => setLocalSettings({ ...localSettings, site_logo: '' })}
                        className="px-2.5 py-2 border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                      >
                        লোগো সরান
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2">
                  <div>
                    <label className="block mb-1 font-medium">মনোগ্রাম সংক্ষিপ্ত অক্ষর (ছবি না থাকলে)</label>
                    <input
                      type="text"
                      maxLength={4}
                      value={localSettings.header_logo_text}
                      onChange={(e) => setLocalSettings({ ...localSettings, header_logo_text: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">পত্রিকার নাম (সব জায়গায় পরিবর্তিত হবে)</label>
                    <input
                      type="text"
                      value={localSettings.site_title}
                      onChange={(e) => {
                        const nextTitle = e.target.value;
                        setLocalSettings((prev) => {
                          const oldTitle = prev.site_title;
                          const nextCopyright =
                            oldTitle && prev.footer_copyright_text.includes(oldTitle)
                              ? prev.footer_copyright_text.replaceAll(oldTitle, nextTitle)
                              : prev.footer_copyright_text;
                          const nextGuidelineTitle =
                            oldTitle && prev.staff_guideline_title.includes(oldTitle)
                              ? prev.staff_guideline_title.replaceAll(oldTitle, nextTitle)
                              : prev.staff_guideline_title;
                          return {
                            ...prev,
                            site_title: nextTitle,
                            footer_copyright_text: nextCopyright,
                            staff_guideline_title: nextGuidelineTitle,
                          };
                        });
                      }}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">পত্রিকার স্লোগান (Tagline)</label>
                    <input
                      type="text"
                      value={localSettings.site_tagline}
                      onChange={(e) => setLocalSettings({ ...localSettings, site_tagline: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-stone-800 dark:text-stone-200">
                      লোগোতে ছবি এবং লেখা হাইড / আনহাইড করুন:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setLocalSettings({
                            ...localSettings,
                            show_header_logo: true,
                            show_header_title: true,
                            show_footer_logo: true,
                            show_footer_title: true,
                          })
                        }
                        className={`px-2.5 py-1 border text-[11px] font-medium ${
                          localSettings.show_header_logo && localSettings.show_header_title
                            ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900'
                            : 'border-stone-300 dark:border-stone-700 hover:border-red-700'
                        }`}
                      >
                        ছবি + লেখা উভয়ই দেখান
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLocalSettings({
                            ...localSettings,
                            show_header_logo: true,
                            show_header_title: false,
                            show_footer_logo: true,
                            show_footer_title: false,
                          })
                        }
                        className={`px-2.5 py-1 border text-[11px] font-medium ${
                          localSettings.show_header_logo && !localSettings.show_header_title
                            ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900'
                            : 'border-stone-300 dark:border-stone-700 hover:border-red-700'
                        }`}
                      >
                        শুধু ছবি (লেখা হাইড)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLocalSettings({
                            ...localSettings,
                            show_header_logo: false,
                            show_header_title: true,
                            show_footer_logo: false,
                            show_footer_title: true,
                          })
                        }
                        className={`px-2.5 py-1 border text-[11px] font-medium ${
                          !localSettings.show_header_logo && localSettings.show_header_title
                            ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900'
                            : 'border-stone-300 dark:border-stone-700 hover:border-red-700'
                        }`}
                      >
                        শুধু লেখা (ছবি হাইড)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {(
                      [
                        ['show_header_logo', 'হেডার ও প্রিন্টে লোগো ছবি দেখান'],
                        ['show_header_title', 'হেডার ও প্রিন্টে লেখা/নাম দেখান'],
                        ['show_header_tagline', 'প্রিন্ট ও PDF-এ স্লোগান দেখান'],
                        ['show_footer_logo', 'ফুটারে লোগো ছবি দেখান'],
                        ['show_footer_title', 'ফুটারে লেখা/নাম দেখান'],
                      ] as [keyof SiteSettings, string][]
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 font-medium">
                        <input
                          type="checkbox"
                          checked={Boolean(localSettings[key])}
                          onChange={(e) => setLocalSettings({ ...localSettings, [key]: e.target.checked })}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Editable Header & Footer Copy */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  হেডার ও ফুটারের সকল লেখা সম্পাদনা
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block mb-1 font-medium">হেডার লোকেশন লেখা</label>
                    <input
                      type="text"
                      value={localSettings.header_location_text}
                      onChange={(e) => setLocalSettings({ ...localSettings, header_location_text: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">ব্রেকিং ব্যাজ লেখা</label>
                    <input
                      type="text"
                      value={localSettings.breaking_badge_text}
                      onChange={(e) => setLocalSettings({ ...localSettings, breaking_badge_text: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">প্রথম মেনু বাটন (প্রচ্ছদ)</label>
                    <input
                      type="text"
                      value={localSettings.home_nav_label}
                      onChange={(e) => setLocalSettings({ ...localSettings, home_nav_label: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">দ্বিতীয় মেনু বাটন (সর্বশেষ)</label>
                    <input
                      type="text"
                      value={localSettings.latest_nav_label}
                      onChange={(e) => setLocalSettings({ ...localSettings, latest_nav_label: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block mb-1 font-medium">ফুটারের পরিচিতি বিবরণ</label>
                    <input
                      type="text"
                      value={localSettings.site_description}
                      onChange={(e) => setLocalSettings({ ...localSettings, site_description: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">কার্যালয়ের ঠিকানা</label>
                    <input
                      type="text"
                      value={localSettings.office_address}
                      onChange={(e) => setLocalSettings({ ...localSettings, office_address: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">যোগাযোগের ইমেইল</label>
                    <input
                      type="text"
                      value={localSettings.contact_email}
                      onChange={(e) => setLocalSettings({ ...localSettings, contact_email: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">যোগাযোগের ফোন</label>
                    <input
                      type="text"
                      value={localSettings.contact_phone}
                      onChange={(e) => setLocalSettings({ ...localSettings, contact_phone: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">ফুটার বিভাগ শিরোনাম</label>
                    <input
                      type="text"
                      value={localSettings.footer_categories_heading}
                      onChange={(e) =>
                        setLocalSettings({ ...localSettings, footer_categories_heading: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">ফুটার নীতিমালা শিরোনাম</label>
                    <input
                      type="text"
                      value={localSettings.footer_links_heading}
                      onChange={(e) => setLocalSettings({ ...localSettings, footer_links_heading: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">প্রকাশক লেখা উপসর্গ (যেমন: সম্পাদক ও প্রকাশক:)</label>
                    <input
                      type="text"
                      value={localSettings.footer_publisher_prefix}
                      onChange={(e) =>
                        setLocalSettings({ ...localSettings, footer_publisher_prefix: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">সম্পাদক ও প্রকাশকের নাম (ফুটার ও প্রিন্ট/PDF)</label>
                    <input
                      type="text"
                      value={localSettings.footer_publisher_name ?? ''}
                      onChange={(e) =>
                        setLocalSettings({ ...localSettings, footer_publisher_name: e.target.value })
                      }
                      placeholder="শুভ মাহমুদুল হাসান চৌধুরী"
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">প্রকাশকের ঠিকানা / স্থান (ফুটার ও প্রিন্ট/PDF)</label>
                    <input
                      type="text"
                      value={localSettings.footer_publisher_address ?? ''}
                      onChange={(e) =>
                        setLocalSettings({ ...localSettings, footer_publisher_address: e.target.value })
                      }
                      placeholder="ফুলবাড়ীয়া, ময়মনসিংহ"
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">ফুটার কপিরাইট লেখা (প্রিন্ট/PDF সহ)</label>
                    <input
                      type="text"
                      value={localSettings.footer_copyright_text}
                      onChange={(e) => setLocalSettings({ ...localSettings, footer_copyright_text: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-stone-200 dark:border-stone-800">
                {(
                  [
                    ['use_bengali_numerals', 'বাংলা সংখ্যা ব্যবহার (০-৯)'],
                    ['enable_comments', 'মন্তব্য চালু'],
                    ['enable_reactions', 'প্রতিক্রিয়া (Reactions)'],
                    ['enable_newsletter', 'নিউজলেটার'],
                    ['enable_ads', 'বিজ্ঞাপন সিস্টেম'],
                    ['enable_ai', 'এআই সহায়তা (CMS)'],
                    ['enable_registration', 'নতুন পাঠক নিবন্ধন'],
                    ['maintenance_mode', 'রক্ষণাবেক্ষণ মোড (Maintenance)'],
                  ] as [keyof SiteSettings, string][]
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(localSettings[key])}
                      onChange={(e) => setLocalSettings({ ...localSettings, [key]: e.target.checked })}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="px-4 py-2 bg-red-700 text-white font-medium inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {savingSettings ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                {savingSettings ? 'সংরক্ষণ হচ্ছে...' : 'সেটিংস সংরক্ষণ করুন'}
              </button>
            </form>
          )}

          {module === 'audit' && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5">
              <h2 className="font-editorial text-xl font-bold mb-4">নিরাপত্তা ও অডিট লগ</h2>
              <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                {analytics?.auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 flex justify-between gap-4">
                    <div>
                      <span className="font-semibold">{log.user_name || 'System'}</span> —{' '}
                      <span className="text-red-700 dark:text-red-400">{log.action}</span> ({log.entity_type})
                      {log.details && <p className="text-stone-500 mt-0.5">{log.details}</p>}
                    </div>
                    <span className="font-num text-stone-400 whitespace-nowrap">
                      {formatDhakaDateTime(log.created_at, bn)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Super Admin Created-Account Credential & NID Details View Modal */}
      {viewCredentialUser && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[105] flex items-center justify-center bg-black/55 p-4 no-print"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-stone-200 dark:border-stone-800">
              <div>
                <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-stone-100">
                  তৈরিকৃত অ্যাকাউন্ট ও আবেদনকারীর সম্পূর্ণ তথ্য — {viewCredentialUser.name}
                </h3>
                <p className="text-xs text-stone-500">
                  সুপার অ্যাডমিন প্রদত্ত লগইন তথ্য এবং ব্যবহারকারীর এনআইডি ও যোগাযোগের সকল তথ্য দেখুন ও কপি করুন
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewCredentialUser(null)}
                className="p-1 text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs bg-[#FAF9F6] dark:bg-stone-950/60 p-3.5 border border-stone-200 dark:border-stone-800">
              <p className="font-bold text-stone-800 dark:text-stone-200 border-b border-stone-200 dark:border-stone-800 pb-1.5">
                সুপার অ্যাডমিন প্রদত্ত লগইন তথ্য
              </p>
              <div className="flex justify-between gap-2">
                <span className="text-stone-500">ইমেইল:</span>
                <code className="font-semibold text-stone-900 dark:text-stone-100">{viewCredentialUser.email}</code>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-stone-500">পাসওয়ার্ড:</span>
                <code className="font-semibold text-stone-900 dark:text-stone-100">
                  {viewCredentialUser.created_password || 'নিরাপত্তার কারণে সংরক্ষিত নয়'}
                </code>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-stone-500">রোল:</span>
                <span className="font-semibold text-red-700 dark:text-red-400">
                  {viewCredentialUser.roles.join(', ')}
                </span>
              </div>
            </div>

            {viewCredentialUser.application && (
              <div className="space-y-2 text-xs bg-stone-50 dark:bg-stone-950/40 p-3.5 border border-stone-200 dark:border-stone-800">
                <p className="font-bold text-stone-800 dark:text-stone-200 border-b border-stone-200 dark:border-stone-800 pb-1.5">
                  আবেদনকারীর প্রদত্ত বাংলাদেশী এনআইডি ও যোগাযোগ তথ্য
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-stone-700 dark:text-stone-300">
                  <span>
                    <strong>পূর্ণ নাম (NID):</strong> {viewCredentialUser.application.applicant_name}
                  </span>
                  <span className="font-num">
                    <strong>এনআইডি নম্বর:</strong> {viewCredentialUser.application.nid_number}
                  </span>
                  <span>
                    <strong>পিতার নাম:</strong> {viewCredentialUser.application.father_name}
                  </span>
                  <span>
                    <strong>মাতার নাম:</strong> {viewCredentialUser.application.mother_name}
                  </span>
                  <span className="font-num">
                    <strong>জন্ম তারিখ:</strong> {viewCredentialUser.application.date_of_birth}
                  </span>
                  <span className="font-num">
                    <strong>ফোন নম্বর:</strong> {viewCredentialUser.application.phone}
                  </span>
                  <span className="sm:col-span-2">
                    <strong>আবেদনের ইমেইল:</strong> {viewCredentialUser.application.email}
                  </span>
                  <span className="sm:col-span-2">
                    <strong>স্থায়ী ঠিকানা:</strong> {viewCredentialUser.application.permanent_address}
                  </span>
                  {viewCredentialUser.application.present_address && (
                    <span className="sm:col-span-2">
                      <strong>বর্তমান ঠিকানা:</strong> {viewCredentialUser.application.present_address}
                    </span>
                  )}
                  {viewCredentialUser.application.reason && (
                    <span className="sm:col-span-2 text-stone-500">
                      <strong>আবেদনের বিবরণ:</strong> {viewCredentialUser.application.reason}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-stone-700 dark:text-stone-300">কপি করার পর পেস্ট প্রিভিউ:</p>
              <pre className="whitespace-pre-wrap p-3 border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-950 text-stone-800 dark:text-stone-200 font-sans leading-relaxed">
                {buildCredentialShareText(viewCredentialUser)}
              </pre>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setViewCredentialUser(null)}
                className="px-3.5 py-2 text-xs border border-stone-300 dark:border-stone-700"
              >
                বন্ধ করুন
              </button>
              <button
                type="button"
                onClick={() =>
                  void copyCredentialText(viewCredentialUser.id, buildCredentialShareText(viewCredentialUser))
                }
                className="px-4 py-2 text-xs bg-red-700 text-white font-medium hover:bg-red-800 inline-flex items-center gap-1.5"
              >
                {copiedUserId === viewCredentialUser.id ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>কপি করুন (সকল তথ্য ও শুভেচ্ছাবার্তাসহ)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
