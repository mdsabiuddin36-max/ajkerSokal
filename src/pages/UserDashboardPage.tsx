import React, { useEffect, useState } from 'react';
import { ArrowLeft, Bell, BookOpen, Bookmark, Camera, Clock, Eye, EyeOff, Loader2, LogOut, MessageSquare, Shield, Trash2, User, Users } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatDhakaDateTime, toBanglaDigits } from '../utils/bangla.ts';
import { apiFetch, clearAuthToken } from '../utils/authToken.ts';
import { ErrorStateView } from './CategoryArchiveSearchPages.tsx';

interface UserDashData {
  bookmarks: { id: string; headline: string; slug: string; category_slug: string; category_name_bn: string; saved_at: string }[];
  history: { id: string; headline: string; slug: string; category_slug: string; category_name_bn: string; read_at: string }[];
  comments: { id: string; content: string; status: string; created_at: string; article_headline: string; article_slug: string; category_slug: string }[];
  follows: { id: string; target_type: string; target_id: string }[];
  sessions: { id: string; user_agent: string; ip_address: string; is_revoked: number; last_seen_at: string }[];
  notifications: { id: string; title: string; message: string; link_url: string | null; is_read: number; read_at?: string | null; created_at: string }[];
  follower_count?: number | null;
  followers?: { id: string; name: string; avatar_url: string | null; followed_at: string }[];
  can_set_avatar?: boolean;
}

export const UserDashboardPage: React.FC = () => {
  const {
    path,
    user,
    setUser,
    navigate,
    settings,
    showToast,
    confirmToast,
    refreshBootstrap,
    notifications: contextNotifications,
    markNotificationsRead,
    categories,
    setGuidelineModalOpen,
  } = useApp();
  const [tab, setTab] = useState<'bookmarks' | 'history' | 'comments' | 'follows' | 'notifications' | 'profile'>(() => {
    const qTab = new URLSearchParams(window.location.search).get('tab');
    if (qTab === 'notifications' || qTab === 'history' || qTab === 'comments' || qTab === 'follows' || qTab === 'profile') {
      return qTab;
    }
    return 'bookmarks';
  });
  const [data, setData] = useState<UserDashData | null>(null);
  const [dashLoading, setDashLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [showPhone, setShowPhone] = useState(user?.show_phone !== 0);
  const [whatsapp, setWhatsapp] = useState(user?.whatsapp_number || '');
  const [showWhatsapp, setShowWhatsapp] = useState(user?.show_whatsapp !== 0);
  const [facebookUrl, setFacebookUrl] = useState(user?.facebook_url || '');
  const [showFacebook, setShowFacebook] = useState(user?.show_facebook !== 0);
  const [address, setAddress] = useState(user?.address || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [twoFa, setTwoFa] = useState(Boolean(user?.two_factor_enabled));
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const bn = settings.use_bengali_numerals;

  useEffect(() => {
    const searchStr = path.includes('?') ? path.slice(path.indexOf('?')) : '';
    const qTab = new URLSearchParams(searchStr).get('tab');
    if (qTab === 'notifications' || qTab === 'bookmarks' || qTab === 'history' || qTab === 'comments' || qTab === 'follows' || qTab === 'profile') {
      setTab(qTab);
    }
  }, [path]);

  const loadData = () => {
    setDashLoading(true);
    apiFetch('/api/user/dashboard', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setData(d);
      })
      .finally(() => setDashLoading(false));
  };

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone || '');
      setShowPhone(user.show_phone !== 0);
      setWhatsapp(user.whatsapp_number || '');
      setShowWhatsapp(user.show_whatsapp !== 0);
      setFacebookUrl(user.facebook_url || '');
      setShowFacebook(user.show_facebook !== 0);
      setAddress(user.address || '');
      setBio(user.bio || '');
      setTwoFa(Boolean(user.two_factor_enabled));
      loadData();
    }
  }, [user]);

  if (!user) return <ErrorStateView code={401} />;

  const isNonReaderRole = user.roles.some((r) => r !== 'User');
  const isSuperAdmin = user.roles.includes('Super Admin');
  const staffRolesLabel = user.roles.filter((r) => r !== 'User').join(', ');
  const activeNotifications = contextNotifications;

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name,
          phone: phone.trim() || null,
          show_phone: showPhone,
          whatsapp_number: whatsapp.trim() || null,
          show_whatsapp: showWhatsapp,
          facebook_url: facebookUrl.trim() || null,
          show_facebook: showFacebook,
          address,
          bio,
          two_factor_enabled: twoFa,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        if (d.user) setUser(d.user);
        await refreshBootstrap();
        showToast('প্রোফাইল ও নিরাপত্তা সেটিংস সংরক্ষিত হয়েছে।', 'success');
      } else {
        showToast(d.error || 'প্রোফাইল সংরক্ষণ ব্যর্থ হয়েছে।', 'error');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const patchProfileField = async (payload: Record<string, unknown>, successMsg: string) => {
    const res = await apiFetch('/api/auth/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok && d.user) {
      setUser(d.user);
      showToast(successMsg, 'success');
    } else {
      showToast(d.error || 'হালনাগাদ করা যায়নি।', 'error');
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isNonReaderRole) return;

    const formData = new FormData();
    formData.append('image', file);
    setUploadingAvatar(true);
    try {
      const res = await apiFetch('/api/auth/avatar', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.user) {
        setUser(d.user);
        await refreshBootstrap();
        showToast('প্রোফাইল ফটো সফলভাবে হালনাগাদ হয়েছে।', 'success');
      } else {
        showToast(d.error || 'প্রোফাইল ফটো আপলোড ব্যর্থ হয়েছে।', 'error');
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!isNonReaderRole || !user.avatar_url) return;
    setUploadingAvatar(true);
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name,
          phone,
          address,
          bio,
          avatar_url: null,
          two_factor_enabled: twoFa,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.user) {
        setUser(d.user);
        await refreshBootstrap();
        showToast('প্রোফাইল ফটো সরানো হয়েছে।', 'success');
      } else {
        showToast(d.error || 'প্রোফাইল ফটো সরানো যায়নি।', 'error');
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  const toggleCategoryFollow = async (catId: string) => {
    await apiFetch('/api/user/follow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ target_type: 'category', target_id: catId }),
    });
    loadData();
  };

  const logoutAll = async () => {
    await apiFetch('/api/auth/logout-all', { method: 'POST', credentials: 'include' });
    clearAuthToken();
    await refreshBootstrap();
    showToast('সকল ডিভাইস থেকে লগআউট করা হয়েছে।', 'info');
    navigate('/');
  };

  const tabs = [
    { id: 'bookmarks', label: 'সংরক্ষিত সংবাদ', icon: Bookmark },
    { id: 'history', label: 'পঠন ইতিহাস', icon: Clock },
    { id: 'comments', label: 'আমার মন্তব্য', icon: MessageSquare },
    { id: 'follows', label: 'অনুসরণ', icon: User },
    { id: 'notifications', label: 'নোটিফিকেশন', icon: Bell },
    { id: 'profile', label: 'প্রোফাইল ও নিরাপত্তা', icon: Shield },
  ] as const;

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="pb-4 mb-6 border-b-2 border-stone-900 dark:border-stone-700 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-14 h-14 rounded-full bg-stone-200 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 flex items-center justify-center font-editorial font-bold text-xl text-stone-800 dark:text-stone-100 overflow-hidden shrink-0">
            {user.avatar_url ? (
              <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
            ) : (
              user.name.slice(0, 1)
            )}
          </div>
          <div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-50">
              {isNonReaderRole ? 'ড্যাশবোর্ড' : 'পাঠক ড্যাশবোর্ড'}: {user.name}
            </h1>
            <p className="text-xs text-stone-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{user.email}</span>
              <span aria-hidden="true">·</span>
              <span>ভূমিকা: {user.roles.join(', ')}</span>
              {user.address && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>ঠিকানা: {user.address}</span>
                </>
              )}
              {isNonReaderRole && typeof data?.follower_count === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-red-700 dark:text-red-400">
                    অনুসারী: {toBanglaDigits(data.follower_count, bn)} জন
                  </span>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? window.history.back() : navigate('/'))}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 dark:border-stone-700 hover:border-red-700 hover:text-red-700"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> পেছনে যান
          </button>
          {isNonReaderRole && settings.staff_guideline?.trim() && (
            <button
              type="button"
              onClick={() => setGuidelineModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] hover:border-red-700 hover:text-red-700"
            >
              <BookOpen className="w-3.5 h-3.5 text-red-700" /> কর্মী গাইডলাইন
            </button>
          )}
          {(user.permissions.includes('create_article') || user.roles.includes('Super Admin')) && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="px-4 py-2 text-xs font-medium bg-red-700 text-white hover:bg-red-800"
            >
              নিউজরুম সিএমএস খুলুন
            </button>
          )}
        </div>
      </div>

      <div className="space-y-5">
        <nav aria-label="প্রোফাইল নেভিগেশন" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-2.5 text-xs sm:text-[13px] font-medium border transition-colors min-w-0 ${
                  tab === t.id
                    ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900'
                    : 'bg-white dark:bg-[#161B22] border-stone-200 dark:border-stone-800 hover:border-stone-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </nav>

        <section className="min-w-0 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-5">
          {dashLoading && !data && tab !== 'profile' && (
            <div className="space-y-3 py-4 animate-pulse" aria-busy="true">
              <div className="flex items-center gap-2 text-xs text-stone-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-red-700" />
                <span>ড্যাশবোর্ডের তথ্য লোড হচ্ছে...</span>
              </div>
              <div className="h-10 bg-stone-200 dark:bg-stone-800" />
              <div className="h-10 bg-stone-200 dark:bg-stone-800" />
              <div className="h-10 bg-stone-200 dark:bg-stone-800 w-3/4" />
            </div>
          )}

          {(!dashLoading || data) && tab === 'bookmarks' && (
            <div>
              <h2 className="font-editorial text-xl font-bold mb-4">সংরক্ষিত সংবাদ ({toBanglaDigits(data?.bookmarks.length || 0, bn)})</h2>
              {!data?.bookmarks.length ? (
                <p className="text-sm text-stone-500">আপনি এখনো কোনো সংবাদ বুকমার্ক করেননি।</p>
              ) : (
                <div className="divide-y divide-stone-200 dark:divide-stone-800">
                  {data.bookmarks.map((b) => (
                    <div key={b.id} className="py-3 flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => navigate(`/${b.category_slug}/${b.slug}`)}
                        className="text-left font-editorial font-semibold text-stone-900 dark:text-stone-100 hover:text-red-700"
                      >
                        {b.headline}
                      </button>
                      <span className="text-xs text-stone-500 whitespace-nowrap">{b.category_name_bn}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div>
              <h2 className="font-editorial text-xl font-bold mb-4">পঠন ইতিহাস</h2>
              {!data?.history.length ? (
                <p className="text-sm text-stone-500">কোনো পঠন ইতিহাস নেই।</p>
              ) : (
                <div className="divide-y divide-stone-200 dark:divide-stone-800">
                  {data.history.map((h) => (
                    <div key={h.id} className="py-3 flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => navigate(`/${h.category_slug}/${h.slug}`)}
                        className="text-left font-editorial font-semibold text-stone-900 dark:text-stone-100 hover:text-red-700"
                      >
                        {h.headline}
                      </button>
                      <span className="text-xs text-stone-500 whitespace-nowrap">
                        {formatDhakaDateTime(h.read_at, bn)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'comments' && (
            <div>
              <h2 className="font-editorial text-xl font-bold mb-4">আমার মন্তব্যসমূহ</h2>
              {!data?.comments.length ? (
                <p className="text-sm text-stone-500">আপনি এখনো কোনো মন্তব্য করেননি।</p>
              ) : (
                <div className="space-y-3">
                  {data.comments.map((c) => (
                    <div key={c.id} className="p-3 border border-stone-200 dark:border-stone-800 text-sm">
                      <button
                        type="button"
                        onClick={() => navigate(`/${c.category_slug}/${c.article_slug}`)}
                        className="text-xs font-semibold text-red-700 hover:underline mb-1 block"
                      >
                        {c.article_headline}
                      </button>
                      <p className="text-stone-800 dark:text-stone-200">{c.content}</p>
                      <span className="text-xs text-stone-500 mt-1 block">
                        অবস্থা: {c.status === 'approved' ? 'প্রকাশিত' : c.status} · {formatDhakaDateTime(c.created_at, bn)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'follows' && (
            <div>
              <h2 className="font-editorial text-xl font-bold mb-4">পছন্দের বিভাগ অনুসরণ করুন</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {categories.map((cat) => {
                  const isFollowed = data?.follows.some((f) => f.target_type === 'category' && f.target_id === cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => void toggleCategoryFollow(cat.id)}
                      className={`p-3 border text-sm text-left flex items-center justify-between ${
                        isFollowed
                          ? 'border-red-700 bg-red-50/50 dark:bg-red-950/30 text-red-800 dark:text-red-200'
                          : 'border-stone-200 dark:border-stone-800'
                      }`}
                    >
                      <span>{cat.name_bn}</span>
                      <span className="text-xs">{isFollowed ? 'অনুসৃত' : '+ অনুসরণ'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="font-editorial text-xl font-bold">সব নোটিফিকেশন</h2>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    অপঠিত নোটিফিকেশন ২ ঘণ্টা এবং পঠিত নোটিফিকেশন ১ ঘণ্টা পর স্বয়ংক্রিয়ভাবে তালিকা থেকে সরে যাবে।
                  </p>
                </div>
                {activeNotifications.some((n) => n.is_read !== 1) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markNotificationsRead();
                      loadData();
                      showToast('সবগুলো পঠিত হিসেবে চিহ্নিত হয়েছে।', 'success');
                    }}
                    className="text-xs text-red-700 dark:text-red-400 hover:underline font-medium"
                  >
                    সব পঠিত চিহ্নিত করুন
                  </button>
                )}
              </div>
              {activeNotifications.length === 0 ? (
                <p className="text-sm text-stone-500">বর্তমানে কোনো সক্রিয় নোটিফিকেশন নেই।</p>
              ) : (
                <div className="divide-y divide-stone-200 dark:divide-stone-800">
                  {activeNotifications.map((n) => {
                    const isUnread = n.is_read !== 1;
                    return (
                      <div
                        key={n.id}
                        className={`py-3 px-2 -mx-2 ${isUnread ? 'bg-red-50/40 dark:bg-red-950/20' : ''}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              if (isUnread) {
                                await markNotificationsRead(n.id);
                              }
                              if (n.link_url) navigate(n.link_url);
                            }}
                            className={`text-sm text-left hover:text-red-700 dark:hover:text-red-400 ${
                              isUnread ? 'font-bold' : 'font-semibold'
                            }`}
                          >
                            {isUnread && (
                              <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-700 mr-1.5 align-middle" />
                            )}
                            {n.title}
                          </button>
                          <div className="flex items-center gap-2 text-[11px] text-stone-500">
                            <span>{isUnread ? 'অপঠিত' : 'পঠিত (১ ঘণ্টা থাকবে)'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatDhakaDateTime(n.created_at, bn)}</span>
                          </div>
                        </div>
                        <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">{n.message}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-6">
              {isNonReaderRole && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Role Follower Count Card */}
                  <div className="p-4 border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/50">
                    <div className="flex items-center gap-2 text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1">
                      <Users className="w-4 h-4 text-red-700" />
                      <span>অনুসারী পরিসংখ্যান ({staffRolesLabel})</span>
                    </div>
                    <p className="font-editorial text-2xl font-bold text-stone-900 dark:text-stone-50 font-num">
                      {toBanglaDigits(data?.follower_count ?? 0, bn)} জন অনুসারী
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                      মোট {toBanglaDigits(data?.follower_count ?? 0, bn)} জন ব্যবহারকারী আপনার {staffRolesLabel} প্রোফাইল অনুসরণ করছেন।
                    </p>
                    {data?.followers && data.followers.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-stone-200 dark:border-stone-800 flex flex-wrap gap-1.5">
                        {data.followers.slice(0, 6).map((f) => (
                          <span
                            key={f.id}
                            className="text-[11px] px-2 py-0.5 border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300"
                          >
                            {f.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Profile Photo Upload for Non-User Roles */}
                  <div className="p-4 border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/50 flex items-center gap-4">
                    <div className="w-16 h-16 rounded-full bg-stone-200 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 flex items-center justify-center font-editorial font-bold text-2xl text-stone-800 dark:text-stone-100 overflow-hidden shrink-0">
                      {user.avatar_url ? (
                        <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
                      ) : (
                        user.name.slice(0, 1)
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-stone-900 dark:text-stone-100 mb-1">প্রোফাইল ফটো</p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 mb-2.5">
                        JPG, PNG, WEBP বা AVIF (সর্বোচ্চ ৫ মেগাবাইট)
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:bg-red-700 dark:hover:bg-red-700 dark:hover:text-white cursor-pointer transition-colors">
                          <Camera className="w-3.5 h-3.5" />
                          <span>{uploadingAvatar ? 'আপলোড হচ্ছে...' : user.avatar_url ? 'ফটো পরিবর্তন' : 'ফটো আপলোড'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/avif"
                            disabled={uploadingAvatar}
                            onChange={(e) => void handleAvatarUpload(e)}
                            className="hidden"
                          />
                        </label>
                        {user.avatar_url && (
                          <button
                            type="button"
                            disabled={uploadingAvatar}
                            onClick={() => void handleRemoveAvatar()}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-red-700 hover:text-red-700"
                          >
                            <Trash2 className="w-3 h-3" /> সরান
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <form onSubmit={saveProfile} className="space-y-4 text-sm">
                <h2 className="font-editorial text-xl font-bold">প্রোফাইল ও নিরাপত্তা</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">নাম</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-xs font-medium">ফোন নম্বর</label>
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            const next = !showPhone;
                            setShowPhone(next);
                            void patchProfileField(
                              { show_phone: next },
                              next ? 'ফোন নম্বর পাবলিক প্রোফাইলে দেখানো হচ্ছে।' : 'ফোন নম্বর পাবলিক প্রোফাইল থেকে লুকানো হয়েছে।'
                            );
                          }}
                          className={`inline-flex items-center gap-1 hover:underline ${
                            showPhone ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {showPhone ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          {showPhone ? 'দৃশ্যমান' : 'লুকানো'}
                        </button>
                        {(phone || user.phone) && (
                          <button
                            type="button"
                            onClick={() =>
                              confirmToast('আপনি কি প্রোফাইল থেকে ফোন নম্বরটি মুছে ফেলতে চান?', async () => {
                                setPhone('');
                                await patchProfileField({ phone: null }, 'ফোন নম্বরটি সফলভাবে মুছে ফেলা হয়েছে।');
                              })
                            }
                            className="inline-flex items-center gap-0.5 text-red-700 dark:text-red-400 hover:underline"
                          >
                            <Trash2 className="w-3 h-3" /> মুছুন
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="যেমন: 017XXXXXXXX"
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-num"
                    />
                  </div>
                </div>

                {/* WhatsApp & Facebook Social Contact Controls */}
                <div className="p-4 border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/40 space-y-3">
                  <div>
                    <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      হোয়াটসঅ্যাপ ও ফেসবুক যোগাযোগ তথ্য
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                      প্রোফাইল ভিজিটররা এক ক্লিকে আপনার হোয়াটসঅ্যাপ বা ফেসবুকে যোগাযোগ করতে পারবেন। চাইলে লুকাতে বা মুছতেও পারবেন।
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-xs font-medium">হোয়াটসঅ্যাপ নম্বর</label>
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              const next = !showWhatsapp;
                              setShowWhatsapp(next);
                              void patchProfileField(
                                { show_whatsapp: next },
                                next
                                  ? 'হোয়াটসঅ্যাপ নম্বর পাবলিক প্রোফাইলে দেখানো হচ্ছে।'
                                  : 'হোয়াটসঅ্যাপ নম্বর পাবলিক প্রোফাইল থেকে লুকানো হয়েছে।'
                              );
                            }}
                            className={`inline-flex items-center gap-1 hover:underline ${
                              showWhatsapp ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {showWhatsapp ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            {showWhatsapp ? 'দৃশ্যমান' : 'লুকানো'}
                          </button>
                          {(whatsapp || user.whatsapp_number) && (
                            <button
                              type="button"
                              onClick={() =>
                                confirmToast('আপনি কি হোয়াটসঅ্যাপ নম্বরটি মুছে ফেলতে চান?', async () => {
                                  setWhatsapp('');
                                  await patchProfileField(
                                    { whatsapp_number: null },
                                    'হোয়াটসঅ্যাপ নম্বরটি সফলভাবে মুছে ফেলা হয়েছে।'
                                  );
                                })
                              }
                              className="inline-flex items-center gap-0.5 text-red-700 dark:text-red-400 hover:underline"
                            >
                              <Trash2 className="w-3 h-3" /> মুছুন
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="text"
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                        placeholder="যেমন: 017XXXXXXXX বা +88017XXXXXXXX"
                        className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-num"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-xs font-medium">ফেসবুক প্রোফাইল লিংক</label>
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              const next = !showFacebook;
                              setShowFacebook(next);
                              void patchProfileField(
                                { show_facebook: next },
                                next
                                  ? 'ফেসবুক লিংক পাবলিক প্রোফাইলে দেখানো হচ্ছে।'
                                  : 'ফেসবুক লিংক পাবলিক প্রোফাইল থেকে লুকানো হয়েছে।'
                              );
                            }}
                            className={`inline-flex items-center gap-1 hover:underline ${
                              showFacebook ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {showFacebook ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            {showFacebook ? 'দৃশ্যমান' : 'লুকানো'}
                          </button>
                          {(facebookUrl || user.facebook_url) && (
                            <button
                              type="button"
                              onClick={() =>
                                confirmToast('আপনি কি ফেসবুক প্রোফাইল লিংকটি মুছে ফেলতে চান?', async () => {
                                  setFacebookUrl('');
                                  await patchProfileField(
                                    { facebook_url: null },
                                    'ফেসবুক প্রোফাইল লিংকটি সফলভাবে মুছে ফেলা হয়েছে।'
                                  );
                                })
                              }
                              className="inline-flex items-center gap-0.5 text-red-700 dark:text-red-400 hover:underline"
                            >
                              <Trash2 className="w-3 h-3" /> মুছুন
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="text"
                        value={facebookUrl}
                        onChange={(e) => setFacebookUrl(e.target.value)}
                        placeholder="https://facebook.com/username"
                        className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">ঠিকানা</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="যেমন: ফুলবাড়ীয়া, ময়মনসিংহ"
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                  {isSuperAdmin && (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
                      প্রোফাইল ঠিকানা কেবল আপনার প্রোফাইল ও প্রতিবেদক পরিচিতিতে প্রদর্শিত হবে; ফুটারের ‘সম্পাদক ও প্রকাশক’ অংশ CMS হেডার ও সেটিংস থেকে আলাদাভাবে নিয়ন্ত্রিত হয়।
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">সংক্ষিপ্ত পরিচিতি</label>
                  <textarea
                    rows={2}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={twoFa}
                    onChange={(e) => setTwoFa(e.target.checked)}
                  />
                  <span>টু-ফ্যাক্টর প্রমাণীকরণ (2FA) সক্রিয় রাখুন</span>
                </label>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 text-xs font-medium disabled:opacity-60"
                >
                  {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{savingProfile ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}</span>
                </button>
              </form>

              <div className="pt-5 border-t border-stone-200 dark:border-stone-800">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold">সক্রিয় সেশন ও লগইন ইতিহাস</h3>
                  <button
                    type="button"
                    onClick={() => void logoutAll()}
                    className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline"
                  >
                    <LogOut className="w-3.5 h-3.5" /> সকল ডিভাইস থেকে লগআউট
                  </button>
                </div>
                <div className="space-y-2 text-xs">
                  {data?.sessions.map((s) => (
                    <div key={s.id} className="p-2.5 border border-stone-200 dark:border-stone-800 flex justify-between gap-2">
                      <span className="truncate">{s.user_agent}</span>
                      <span className="font-num text-stone-500 whitespace-nowrap">
                        {s.is_revoked ? 'বাতিল' : 'সক্রিয়'} · {formatDhakaDateTime(s.last_seen_at, bn)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
};
