import React, { useEffect, useState } from 'react';
import { ArrowRight, Briefcase, Loader2, MapPin, Megaphone } from 'lucide-react';
import type { ArticleSummary, JobItem, NoticeItem, PhotoAlbum, PollItem } from '../types/news.ts';
import { useApp } from '../context/AppContext.tsx';
import { toBanglaDigits } from '../utils/bangla.ts';
import { apiFetch } from '../utils/authToken.ts';
import {
  AdSlot,
  FeaturedNewsCard,
  LargeNewsCard,
  LatestNewsItem,
  MediumNewsCard,
  MostReadCard,
  PhotoCard,
  SkeletonCard,
  SmallNewsCard,
} from '../components/NewsCards.tsx';
import { PhotoLightbox } from '../components/PhotoLightbox.tsx';

const FULBARIA_UNIONS = [
  'সবগুলো',
  'পৌরসভা',
  'কুশমাইল',
  'বালিয়ান',
  'আছিম পাটুলী',
  'দেওখোলা',
  'পুটিজানা',
  'রাধাকানাই',
  'এনায়েতপুর',
];

export const HomePage: React.FC = () => {
  const { navigate, sections, ads, settings, showToast } = useApp();
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [mostRead, setMostRead] = useState<ArticleSummary[]>([]);
  const [trending, setTrending] = useState<ArticleSummary[]>([]);
  const [mostReadPeriod, setMostReadPeriod] = useState<'today' | 'week' | 'month'>('today');
  const [sideTab, setSideTab] = useState<'latest' | 'most_read' | 'trending'>('latest');
  const [albums, setAlbums] = useState<PhotoAlbum[]>([]);
  const [activeAlbum, setActiveAlbum] = useState<PhotoAlbum | null>(null);
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [localFilter, setLocalFilter] = useState('সবগুলো');
  const [nlEmail, setNlEmail] = useState('');
  const [nlFreq, setNlFreq] = useState<'daily' | 'weekly' | 'breaking'>('daily');
  const [nlSubmitting, setNlSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  const bn = settings.use_bengali_numerals;

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [artRes, trRes, albRes, pollRes, jobRes, notRes] = await Promise.all([
          apiFetch('/api/articles?limit=40'),
          apiFetch('/api/trending'),
          apiFetch('/api/photos'),
          apiFetch('/api/polls'),
          apiFetch('/api/jobs'),
          apiFetch('/api/notices'),
        ]);
        if (!active) return;
        const [artData, trData, albData, pollData, jobData, notData] = await Promise.all([
          artRes.json(),
          trRes.json(),
          albRes.json(),
          pollRes.json(),
          jobRes.json(),
          notRes.json(),
        ]);
        setArticles(artData.items || []);
        setTrending(trData.items || []);
        setAlbums(albData.items || []);
        setPolls(pollData.items || []);
        setJobs(jobData.items || []);
        setNotices(notData.items || []);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    apiFetch(`/api/most-read?period=${mostReadPeriod}`)
      .then((r) => r.json())
      .then((d) => setMostRead(d.items || []))
      .catch(() => {});
  }, [mostReadPeriod]);

  const handleVote = async (pollId: string, optionId: string) => {
    const res = await apiFetch(`/api/polls/${pollId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ option_id: optionId }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'ভোট গ্রহণ করা যায়নি।', 'error');
      return;
    }
    showToast('আপনার মূল্যবান ভোট গ্রহণ করা হয়েছে।', 'success');
    const refreshed = await apiFetch('/api/polls').then((r) => r.json());
    setPolls(refreshed.items || []);
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    setNlSubmitting(true);
    try {
      const res = await apiFetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: nlEmail, frequency: nlFreq }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'সাবস্ক্রিপশন ব্যর্থ হয়েছে।', 'error');
        return;
      }
      setNlEmail('');
      showToast(data.message || 'সাবস্ক্রিপশন সম্পন্ন হয়েছে।', 'success');
    } finally {
      setNlSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8" aria-busy="true">
        <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-red-700" />
          <span>প্রচ্ছদ ও সর্বশেষ সংবাদ লোড হচ্ছে...</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-pulse">
          <div className="lg:col-span-8 space-y-5">
            <div className="aspect-[16/9] bg-stone-200 dark:bg-stone-800" />
            <div className="h-7 bg-stone-200 dark:bg-stone-800 w-3/4" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          </div>
          <div className="lg:col-span-4 space-y-4">
            <div className="h-10 bg-stone-200 dark:bg-stone-800" />
            <div className="h-20 bg-stone-200 dark:bg-stone-800" />
            <div className="h-20 bg-stone-200 dark:bg-stone-800" />
            <div className="h-20 bg-stone-200 dark:bg-stone-800" />
            <div className="h-44 bg-stone-200 dark:bg-stone-800" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </main>
    );
  }

  const featuredList = articles.filter((a) => a.is_featured === 1);
  const leadStory = featuredList[0] || articles[0];
  const secondaryStories = (featuredList.slice(1).length >= 2 ? featuredList.slice(1) : articles.slice(1)).slice(0, 4);
  const latestStories = articles.slice(0, 8);
  const editorsChoice = articles.filter((a) => a.is_editors_choice === 1).slice(0, 4);

  const fulbariaMymensingh = articles.filter(
    (a) => a.category_slug === 'fulbaria' || a.category_slug === 'mymensingh'
  );
  const filteredLocal =
    localFilter === 'সবগুলো'
      ? fulbariaMymensingh
      : fulbariaMymensingh.filter(
          (a) =>
            (a.location_tag && a.location_tag.includes(localFilter)) ||
            (a.subcategory && a.subcategory.includes(localFilter)) ||
            a.headline.includes(localFilter)
        );

  const visibleSections = (sections.length > 0
    ? sections.filter((s) => s.is_visible === 1)
    : [
        { id: '1', section_key: 'hero', title_bn: 'প্রধান সংবাদ', section_type: 'hero', category_slug: null, sort_order: 1, is_visible: 1, item_limit: 5 },
        { id: '2', section_key: 'local', title_bn: 'ফুলবাড়ীয়া ও ময়মনসিংহ', section_type: 'local_hub', category_slug: 'fulbaria', sort_order: 2, is_visible: 1, item_limit: 6 },
        { id: '3', section_key: 'latest', title_bn: 'সর্বশেষ ও সর্বাধিক পঠিত', section_type: 'latest', category_slug: null, sort_order: 3, is_visible: 1, item_limit: 6 },
      ]
  ).sort((a, b) => a.sort_order - b.sort_order);

  const homeAd = ads.find((a) => a.placement === 'homepage') || ads[0];
  const sideAd = ads.find((a) => a.placement === 'sidebar') || ads[1];

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-10">
      {visibleSections.map((sec) => {
        if (sec.section_type === 'hero' && leadStory) {
          return (
            <section key={sec.id} aria-label={sec.title_bn}>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Left 8 cols: Lead + Secondary */}
                <div className="lg:col-span-8 space-y-6">
                  <FeaturedNewsCard article={leadStory} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {secondaryStories.slice(0, 2).map((item) => (
                      <LargeNewsCard key={item.id} article={item} />
                    ))}
                  </div>
                </div>

                {/* Right 4 cols: Latest / Most Read / Trending Tabbed Rail + Sidebar Ad */}
                <aside className="lg:col-span-4 space-y-6">
                  <div className="border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4">
                    <div className="flex border-b border-stone-200 dark:border-stone-800 mb-3 text-xs sm:text-sm font-semibold">
                      <button
                        type="button"
                        onClick={() => setSideTab('latest')}
                        className={`flex-1 py-2 border-b-2 transition-colors whitespace-nowrap ${
                          sideTab === 'latest'
                            ? 'border-red-700 text-red-700 dark:text-red-400'
                            : 'border-transparent text-stone-500 hover:text-stone-900 dark:hover:text-stone-200'
                        }`}
                      >
                        সর্বশেষ
                      </button>
                      <button
                        type="button"
                        onClick={() => setSideTab('most_read')}
                        className={`flex-1 py-2 border-b-2 transition-colors whitespace-nowrap ${
                          sideTab === 'most_read'
                            ? 'border-red-700 text-red-700 dark:text-red-400'
                            : 'border-transparent text-stone-500 hover:text-stone-900 dark:hover:text-stone-200'
                        }`}
                      >
                        সর্বাধিক পঠিত
                      </button>
                      <button
                        type="button"
                        onClick={() => setSideTab('trending')}
                        className={`flex-1 py-2 border-b-2 transition-colors whitespace-nowrap ${
                          sideTab === 'trending'
                            ? 'border-red-700 text-red-700 dark:text-red-400'
                            : 'border-transparent text-stone-500 hover:text-stone-900 dark:hover:text-stone-200'
                        }`}
                      >
                        আলোচিত
                      </button>
                    </div>

                    {sideTab === 'most_read' && (
                      <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-stone-900 mb-2 text-xs">
                        {(['today', 'week', 'month'] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setMostReadPeriod(p)}
                            className={`flex-1 py-1 transition-colors ${
                              mostReadPeriod === p
                                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 font-semibold shadow-xs'
                                : 'text-stone-500'
                            }`}
                          >
                            {p === 'today' ? 'আজ' : p === 'week' ? 'সপ্তাহ' : 'মাস'}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="divide-y divide-stone-200 dark:divide-stone-800">
                      {sideTab === 'latest' &&
                        latestStories.slice(0, 6).map((item) => <LatestNewsItem key={item.id} article={item} />)}
                      {sideTab === 'most_read' &&
                        mostRead.slice(0, 6).map((item, idx) => (
                          <MostReadCard key={item.id} article={item} rank={idx + 1} />
                        ))}
                      {sideTab === 'trending' &&
                        trending.slice(0, 6).map((item, idx) => (
                          <MostReadCard key={item.id} article={item} rank={idx + 1} />
                        ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate('/latest')}
                      className="mt-3 w-full py-2 text-xs font-semibold text-red-700 dark:text-red-400 border-t border-stone-200 dark:border-stone-800 hover:underline flex items-center justify-center gap-1"
                    >
                      সব সর্বশেষ সংবাদ দেখুন <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <AdSlot ad={sideAd} variant="sidebar" />
                </aside>
              </div>
            </section>
          );
        }

        if (sec.section_type === 'local_hub') {
          const items = (filteredLocal.length > 0 ? filteredLocal : fulbariaMymensingh).slice(0, sec.item_limit);
          return (
            <section
              key={sec.id}
              className="pt-8 border-t-2 border-stone-900 dark:border-stone-700"
              aria-label={sec.title_bn}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-red-700 dark:text-red-400 font-semibold mb-1">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>ময়মনসিংহ বিভাগ · ফুলবাড়ীয়া উপজেলা</span>
                  </div>
                  <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-50">
                    {sec.title_bn}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/fulbaria')}
                  className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  ফুলবাড়ীয়ার সব সংবাদ <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Interactive Union / Locality Segmented Control */}
              <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-5 border-b border-stone-200 dark:border-stone-800">
                {FULBARIA_UNIONS.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setLocalFilter(u)}
                    className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                      localFilter === u
                        ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900 dark:border-stone-100'
                        : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-800 hover:border-stone-400'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {items.map((a) => (
                  <MediumNewsCard key={a.id} article={a} />
                ))}
              </div>
            </section>
          );
        }

        if (sec.section_type === 'category_grid') {
          const catSlug = sec.category_slug || 'national';
          const catItems = articles
            .filter((a) =>
              catSlug === 'national'
                ? ['national', 'politics', 'economy', 'bangladesh', 'international'].includes(a.category_slug || '')
                : ['sports', 'entertainment', 'technology'].includes(a.category_slug || '')
            )
            .slice(0, sec.item_limit);
          if (catItems.length === 0) return null;

          return (
            <section
              key={sec.id}
              className="pt-8 border-t border-stone-200 dark:border-stone-800"
              aria-label={sec.title_bn}
            >
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-editorial text-2xl font-bold text-stone-900 dark:text-stone-50">
                  {sec.title_bn}
                </h2>
                <button
                  type="button"
                  onClick={() => navigate(`/${catSlug}`)}
                  className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline inline-flex items-center gap-1"
                >
                  আরও পড়ুন <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {catItems.map((a) => (
                  <MediumNewsCard key={a.id} article={a} />
                ))}
              </div>
            </section>
          );
        }

        if (sec.section_type === 'editors_choice') {
          const list = (editorsChoice.length > 0 ? editorsChoice : articles.slice(0, 4)).slice(0, sec.item_limit);
          return (
            <section
              key={sec.id}
              className="pt-8 border-t border-stone-200 dark:border-stone-800"
              aria-label={sec.title_bn}
            >
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-editorial text-2xl font-bold text-stone-900 dark:text-stone-50">
                  {sec.title_bn}
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/education')}
                  className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline inline-flex items-center gap-1"
                >
                  সব প্রতিবেদন <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {list.map((a) => (
                  <MediumNewsCard key={a.id} article={a} />
                ))}
              </div>
            </section>
          );
        }

        if (sec.section_type === 'opinion_features') {
          const opinionItems = articles
            .filter((a) => ['opinion', 'features', 'special-report', 'international'].includes(a.category_slug || ''))
            .slice(0, 4);
          return (
            <section
              key={sec.id}
              className="pt-8 border-t border-stone-200 dark:border-stone-800"
              aria-label={sec.title_bn}
            >
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-editorial text-2xl font-bold text-stone-900 dark:text-stone-50">
                  {sec.title_bn}
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/opinion')}
                  className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline inline-flex items-center gap-1"
                >
                  মতামত বিভাগ <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {opinionItems.map((a) => (
                  <SmallNewsCard key={a.id} article={a} />
                ))}
              </div>
            </section>
          );
        }

        if (sec.section_type === 'photo_gallery' && albums.length > 0) {
          return (
            <section
              key={sec.id}
              className="pt-8 border-t border-stone-200 dark:border-stone-800"
              aria-label={sec.title_bn}
            >
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-editorial text-2xl font-bold text-stone-900 dark:text-stone-50">
                  {sec.title_bn}
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/photos')}
                  className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline inline-flex items-center gap-1"
                >
                  সব অ্যালবাম <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {albums.slice(0, sec.item_limit).map((alb) => (
                  <PhotoCard key={alb.id} album={alb} onOpen={(a) => setActiveAlbum(a)} />
                ))}
              </div>
            </section>
          );
        }

        if (sec.section_type === 'poll_jobs_notice') {
          const activePoll = polls[0];
          return (
            <section
              key={sec.id}
              className="pt-8 border-t border-stone-200 dark:border-stone-800 grid grid-cols-1 lg:grid-cols-3 gap-6"
              aria-label={sec.title_bn}
            >
              {/* Live Poll */}
              <div className="border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-stone-100">
                    আজকের জনমত জরিপ
                  </h3>
                  <button
                    type="button"
                    onClick={() => navigate('/polls')}
                    className="text-xs text-red-700 dark:text-red-400 hover:underline"
                  >
                    সব জরিপ
                  </button>
                </div>
                {activePoll ? (
                  <div>
                    <p className="text-sm font-medium text-stone-800 dark:text-stone-200 mb-4 leading-relaxed">
                      {activePoll.question}
                    </p>
                    <div className="space-y-2.5">
                      {activePoll.options.map((opt) => {
                        const pct =
                          activePoll.total_votes > 0
                            ? Math.round((opt.votes_count / activePoll.total_votes) * 100)
                            : 0;
                        const voted = activePoll.user_voted_option_id === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void handleVote(activePoll.id, opt.id)}
                            className={`w-full text-left p-2.5 border text-xs transition-colors relative overflow-hidden ${
                              voted
                                ? 'border-red-700 bg-red-50/50 dark:bg-red-950/30'
                                : 'border-stone-200 dark:border-stone-800 hover:border-stone-400'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 relative z-10">
                              <span className="font-medium text-stone-800 dark:text-stone-200">{opt.label}</span>
                              <span className="font-num font-semibold text-stone-600 dark:text-stone-400">
                                {toBanglaDigits(pct, bn)}%
                              </span>
                            </div>
                            <div className="mt-1.5 h-1 bg-stone-100 dark:bg-stone-800">
                              <div className="h-full bg-red-700" style={{ width: `${pct}%` }} />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-3 text-xs text-stone-500 font-num">
                      মোট ভোট: {toBanglaDigits(activePoll.total_votes, bn)}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-stone-500">কোনো চলমান জরিপ নেই।</p>
                )}
              </div>

              {/* Jobs */}
              <div className="border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-red-700" />
                      চাকরি ও নিয়োগ
                    </h3>
                    <button
                      type="button"
                      onClick={() => navigate('/jobs')}
                      className="text-xs text-red-700 dark:text-red-400 hover:underline"
                    >
                      সবগুলো
                    </button>
                  </div>
                  <div className="divide-y divide-stone-200 dark:divide-stone-800">
                    {jobs.slice(0, 3).map((j) => (
                      <div key={j.id} className="py-3">
                        <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100">{j.position}</h4>
                        <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                          {j.company} · {j.location}
                        </p>
                        <p className="text-xs text-stone-500 mt-1 font-num">
                          শেষ তারিখ: {toBanglaDigits(j.deadline, bn)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/jobs')}
                  className="mt-3 w-full py-2 text-xs font-medium border border-stone-300 dark:border-stone-700 hover:border-red-700 text-stone-800 dark:text-stone-200"
                >
                  বিস্তারিত নিয়োগ বিজ্ঞপ্তি
                </button>
              </div>

              {/* Notices */}
              <div className="border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-red-700" />
                      জরুরি নোটিশ বোর্ড
                    </h3>
                    <button
                      type="button"
                      onClick={() => navigate('/notices')}
                      className="text-xs text-red-700 dark:text-red-400 hover:underline"
                    >
                      সব নোটিশ
                    </button>
                  </div>
                  <div className="divide-y divide-stone-200 dark:divide-stone-800">
                    {notices.slice(0, 3).map((n) => (
                      <div key={n.id} className="py-3">
                        <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100">{n.title}</h4>
                        <p className="text-xs text-stone-600 dark:text-stone-400 mt-1 line-clamp-2">{n.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/notices')}
                  className="mt-3 w-full py-2 text-xs font-medium border border-stone-300 dark:border-stone-700 hover:border-red-700 text-stone-800 dark:text-stone-200"
                >
                  সকল সরকারি ও শিক্ষামূলক নোটিশ
                </button>
              </div>
            </section>
          );
        }

        if (sec.section_type === 'ad_banner') {
          return <AdSlot key={sec.id} ad={homeAd} variant="banner" />;
        }

        if (sec.section_type === 'newsletter' && settings.enable_newsletter) {
          return (
            <section
              key={sec.id}
              className="border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-6 sm:p-8"
            >
              <div className="max-w-3xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h2 className="font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100">
                    প্রতিদিন সকালে ফুলবাড়ীয়া ও দেশের সেরা সংবাদ ইনবক্সে পান
                  </h2>
                  <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
                    দৈনিক, সাপ্তাহিক বা ব্রেকিং নিউজলেটার সাবস্ক্রাইব করুন বিনামূল্যে।
                  </p>
                </div>
                <form onSubmit={handleNewsletter} className="flex flex-col sm:flex-row gap-2 shrink-0">
                  <select
                    value={nlFreq}
                    onChange={(e) => setNlFreq(e.target.value as 'daily' | 'weekly' | 'breaking')}
                    className="px-3 py-2 text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200"
                    aria-label="নিউজলেটার ধরন"
                  >
                    <option value="daily">দৈনিক সংস্করণ</option>
                    <option value="weekly">সাপ্তাহিক</option>
                    <option value="breaking">ব্রেকিং অ্যালার্ট</option>
                  </select>
                  <input
                    type="email"
                    required
                    value={nlEmail}
                    onChange={(e) => setNlEmail(e.target.value)}
                    placeholder="আপনার ইমেইল"
                    className="px-3 py-2 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                  />
                  <button
                    type="submit"
                    disabled={nlSubmitting}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium bg-red-700 text-white hover:bg-red-800 whitespace-nowrap disabled:opacity-60"
                  >
                    {nlSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{nlSubmitting ? 'অপেক্ষা করুন...' : 'সাবস্ক্রাইব'}</span>
                  </button>
                </form>
              </div>
            </section>
          );
        }

        return null;
      })}

      <PhotoLightbox album={activeAlbum} onClose={() => setActiveAlbum(null)} />
    </main>
  );
};
