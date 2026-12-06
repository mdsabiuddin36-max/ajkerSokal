import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  FileText,
  MapPin,
  MessageCircle,
  Phone,
  Settings,
  Share2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { PublicAuthorProfile } from '../types/news.ts';
import { useApp } from '../context/AppContext.tsx';
import { toBanglaDigits } from '../utils/bangla.ts';
import { apiFetch } from '../utils/authToken.ts';
import { MediumNewsCard } from '../components/NewsCards.tsx';

function buildWhatsAppHref(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.startsWith('01') && digits.length === 11 ? `88${digits}` : digits;
  return `https://wa.me/${normalized}`;
}

function buildSafeFacebookHref(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return null;
  } catch {
    return null;
  }
}

export const AuthorProfilePage: React.FC<{ authorId: string }> = ({ authorId }) => {
  const { user, setAuthModalOpen, navigate, settings, showToast } = useApp();
  const [profile, setProfile] = useState<PublicAuthorProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [followBusy, setFollowBusy] = useState(false);

  const bn = settings.use_bengali_numerals;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiFetch(`/api/authors/${encodeURIComponent(authorId)}`, { credentials: 'include' })
      .then(async (res) => {
        if (!active) return;
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.profile) {
          setError(data.error || 'প্রতিবেদক বা লেখকের প্রোফাইল পাওয়া যায়নি।');
          return;
        }
        setProfile(data.profile);
        document.title = `${data.profile.name} — ${settings.site_title}`;
      })
      .catch(() => {
        if (active) setError('প্রোফাইল লোড করতে সমস্যা হয়েছে।');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authorId, settings.site_title, user?.id]);

  const handleToggleFollow = async () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!profile || followBusy) return;
    setFollowBusy(true);
    try {
      const res = await apiFetch('/api/user/follow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ target_type: 'author', target_id: profile.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'অনুসরণ প্রক্রিয়া সম্পন্ন করা যায়নি।', 'error');
        return;
      }
      const nextFollowing = Boolean(data.following);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              is_following: nextFollowing,
              follower_count: Math.max(0, prev.follower_count + (nextFollowing ? 1 : -1)),
            }
          : prev
      );
      showToast(
        nextFollowing ? `${profile.name}-কে অনুসরণ করছেন।` : `${profile.name}-এর অনুসরণ বাতিল হয়েছে।`,
        'success'
      );
    } finally {
      setFollowBusy(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="animate-pulse space-y-4">
          <div className="h-4 w-48 bg-stone-200 dark:bg-stone-800" />
          <div className="h-44 bg-stone-200 dark:bg-stone-800" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="h-60 bg-stone-200 dark:bg-stone-800" />
            <div className="h-60 bg-stone-200 dark:bg-stone-800" />
            <div className="h-60 bg-stone-200 dark:bg-stone-800" />
          </div>
        </div>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-editorial text-3xl font-bold text-stone-900 dark:text-stone-100">
          {error || 'প্রোফাইল পাওয়া যায়নি'}
        </h1>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? window.history.back() : navigate('/'))}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-stone-300 dark:border-stone-700 text-sm font-medium hover:border-red-700"
          >
            <ArrowLeft className="w-4 h-4" /> পেছনে যান
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-5 py-2.5 bg-red-700 text-white text-sm font-medium hover:bg-red-800"
          >
            প্রচ্ছদে ফিরে যান
          </button>
        </div>
      </main>
    );
  }

  const isOwnProfile = Boolean(user && profile.user_id && user.id === profile.user_id);
  const waHref = profile.whatsapp_number ? buildWhatsAppHref(profile.whatsapp_number) : null;
  const fbHref = profile.facebook_url ? buildSafeFacebookHref(profile.facebook_url) : null;
  const telHref = profile.phone ? `tel:${profile.phone.replace(/[^\d+]/g, '')}` : null;

  const handleGoBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigate('/');
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-9">
      {/* Top Bar: Back Button & Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <button
          type="button"
          onClick={handleGoBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-800 dark:text-stone-100 hover:border-red-700 hover:text-red-700 dark:hover:text-red-400 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>পেছনে যান</span>
        </button>

        <nav className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
          <button type="button" onClick={() => navigate('/')} className="hover:text-red-700">
            প্রচ্ছদ
          </button>
          <span aria-hidden="true">/</span>
          <span>প্রতিবেদক প্রোফাইল</span>
          <span aria-hidden="true">/</span>
          <span className="text-stone-800 dark:text-stone-200 font-medium">{profile.name}</span>
        </nav>
      </div>

      {/* Author Profile Header Card */}
      <section className="border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-6 sm:p-8 mb-8">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-start gap-5">
            <div className="w-24 h-24 rounded-full bg-stone-200 dark:bg-stone-800 border-2 border-stone-300 dark:border-stone-700 flex items-center justify-center font-editorial font-bold text-3xl text-stone-800 dark:text-stone-100 overflow-hidden shrink-0">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.name} className="w-full h-full object-cover" />
              ) : (
                profile.name.slice(0, 1)
              )}
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-50">
                  {profile.name}
                </h1>
                {profile.designation && (
                  <span className="px-2.5 py-0.5 text-xs font-medium border border-red-700/40 bg-red-50/70 text-red-800 dark:bg-red-950/40 dark:text-red-300">
                    {profile.designation}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-stone-600 dark:text-stone-400">
                {profile.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                    {profile.location}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 font-num font-semibold text-stone-800 dark:text-stone-200">
                  <Users className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                  অনুসারী: {toBanglaDigits(profile.follower_count, bn)} জন
                </span>
                <span className="inline-flex items-center gap-1 font-num">
                  <FileText className="w-3.5 h-3.5 text-stone-500" />
                  প্রকাশিত সংবাদ: {toBanglaDigits(profile.article_count, bn)} টি
                </span>
              </div>

              {profile.bio && (
                <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed max-w-2xl pt-1">
                  {profile.bio}
                </p>
              )}

              {/* One-Click Public Contact Buttons */}
              {(waHref || fbHref || telHref) && (
                <div className="pt-3 flex flex-wrap items-center gap-2.5">
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-700 text-white hover:bg-emerald-800 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>হোয়াটসঅ্যাপে বার্তা দিন</span>
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </a>
                  )}
                  {fbHref && (
                    <a
                      href={fbHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-blue-700 text-white hover:bg-blue-800 transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>ফেসবুক প্রোফাইল</span>
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </a>
                  )}
                  {telHref && profile.phone && (
                    <a
                      href={telHref}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-100 hover:border-red-700 hover:text-red-700 dark:hover:text-red-400 transition-colors font-num"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>কল করুন ({profile.phone})</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isOwnProfile ? (
              <button
                type="button"
                onClick={() => navigate('/dashboard?tab=profile')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-stone-900 dark:border-stone-200 text-stone-900 dark:text-stone-100 hover:bg-stone-900 hover:text-white dark:hover:bg-stone-100 dark:hover:text-stone-900 transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
                প্রোফাইল ও যোগাযোগ সম্পাদনা
              </button>
            ) : (
              <button
                type="button"
                disabled={followBusy}
                onClick={() => void handleToggleFollow()}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border transition-colors ${
                  profile.is_following
                    ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
                    : 'border-red-700 bg-red-700 text-white hover:bg-red-800'
                }`}
              >
                {profile.is_following ? <Check className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                <span>{profile.is_following ? 'অনুসরণ করছেন' : 'অনুসরণ করুন'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Author Published Articles */}
      <section>
        <div className="pb-3 mb-5 border-b-2 border-stone-900 dark:border-stone-700 flex items-center justify-between">
          <h2 className="font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-50">
            {profile.name}-এর প্রকাশিত সংবাদসমূহ ({toBanglaDigits(profile.articles.length, bn)})
          </h2>
        </div>

        {profile.articles.length === 0 ? (
          <div className="p-8 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] text-center text-sm text-stone-500">
            এই প্রতিবেদকের এখনো কোনো প্রকাশিত সংবাদ নেই।
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {profile.articles.map((article) => (
              <MediumNewsCard key={article.id} article={article} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
};
