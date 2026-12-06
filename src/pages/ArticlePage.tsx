import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  Flag,
  Heart,
  Loader2,
  MessageSquare,
  Moon,
  Printer,
  Share2,
  Sun,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { ArticleDetail, ArticleSummary, CommentItem, EditorBlock } from '../types/news.ts';
import { useApp } from '../context/AppContext.tsx';
import {
  calculateReadingTimeSec,
  formatDhakaDateTime,
  getReadingMinutes,
  parseServerDate,
  toBanglaDigits,
} from '../utils/bangla.ts';
import { apiFetch } from '../utils/authToken.ts';
import { buildPrintableHtmlBlobUrl, downloadArticlePdf } from '../utils/articlePrintPdf.ts';
import { NewsImage } from '../components/NewsImage.tsx';
import { AdSlot, MediumNewsCard, MostReadCard } from '../components/NewsCards.tsx';

const REACTION_OPTIONS: { key: 'like' | 'love' | 'wow' | 'sad' | 'angry'; emoji: string; label: string }[] = [
  { key: 'like', emoji: '👍', label: 'ভালো' },
  { key: 'love', emoji: '❤️', label: 'ভালোবাসা' },
  { key: 'wow', emoji: '😮', label: 'বিস্ময়' },
  { key: 'sad', emoji: '😢', label: 'দুঃখ' },
  { key: 'angry', emoji: '😡', label: 'ক্ষোভ' },
];

export const ArticlePage: React.FC<{ slug: string }> = ({ slug }) => {
  const { navigate, user, setAuthModalOpen, settings, publisher, ads, darkMode, toggleDarkMode, showToast, confirmToast } = useApp();
  const [article, setArticle] = useState<ArticleDetail | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [related, setRelated] = useState<ArticleSummary[]>([]);
  const [moreFromAuthor, setMoreFromAuthor] = useState<ArticleSummary[]>([]);
  const [mostRead, setMostRead] = useState<ArticleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fontScale, setFontScale] = useState(1);
  const [progress, setProgress] = useState(0);
  const [commentText, setCommentText] = useState('');
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [copied, setCopied] = useState(false);
  const [followingAuthor, setFollowingAuthor] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('ভুল বা বিভ্রান্তিকর তথ্য');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [articleReported, setArticleReported] = useState(false);
  const [commentReportId, setCommentReportId] = useState<string | null>(null);
  const [commentReportReason, setCommentReportReason] = useState('অশালীন বা কুরুচিপূর্ণ ভাষা');
  const [commentReportDetails, setCommentReportDetails] = useState('');
  const [commentReportSubmitting, setCommentReportSubmitting] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [printTabUrl, setPrintTabUrl] = useState<string | null>(null);

  const bn = settings.use_bengali_numerals;

  useEffect(() => {
    return () => {
      if (printTabUrl) URL.revokeObjectURL(printTabUrl);
    };
  }, [printTabUrl]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      apiFetch(`/api/articles/${encodeURIComponent(slug)}`, { credentials: 'include' }),
      apiFetch('/api/most-read?period=week'),
    ])
      .then(async ([aRes, mRes]) => {
        if (!active) return;
        const aData = await aRes.json().catch(() => ({}));
        const mData = await mRes.json().catch(() => ({}));
        if (!aRes.ok) {
          setError(aData.error || 'সংবাদটি পাওয়া যায়নি।');
          return;
        }
        setArticle(aData.article);
        setFollowingAuthor(Boolean(aData.article?.is_following_author));
        setComments(aData.comments || []);
        setRelated(aData.related || []);
        setMoreFromAuthor(aData.moreFromAuthor || []);
        setMostRead(mData.items || []);
        document.title = `${aData.article.seo_title || aData.article.headline} — ${settings.site_title}`;
      })
      .catch(() => setError('সংবাদ লোড করতে সমস্যা হয়েছে।'))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, settings.site_title, user?.id]);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - doc.clientHeight;
      if (total <= 0) return setProgress(0);
      setProgress(Math.min(100, Math.max(0, Math.round((window.scrollY / total) * 100))));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const commentTree = useMemo(() => {
    const roots = comments.filter((c) => !c.parent_id);
    const byParent = new Map<string, CommentItem[]>();
    for (const c of comments) {
      if (c.parent_id) {
        const list = byParent.get(c.parent_id) || [];
        list.push(c);
        byParent.set(c.parent_id, list);
      }
    }
    return roots.map((r) => ({ ...r, replies: byParent.get(r.id) || [] }));
  }, [comments]);

  const handleBookmark = async () => {
    if (!user) return setAuthModalOpen(true);
    if (!article) return;
    const res = await apiFetch('/api/bookmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ article_id: article.id }),
    });
    const data = await res.json();
    if (res.ok) {
      setArticle({ ...article, is_bookmarked: data.is_bookmarked });
      showToast(data.is_bookmarked ? 'সংবাদটি বুকমার্ক করা হয়েছে।' : 'বুকমার্ক সরানো হয়েছে।', 'success');
    }
  };

  const handleReact = async (reactionType: 'like' | 'love' | 'wow' | 'sad' | 'angry') => {
    if (!user) return setAuthModalOpen(true);
    if (!article) return;

    const prevArticle = article;
    const prevRx = article.user_reaction;
    const nextReactions = { ...article.reactions };
    if (prevRx) {
      nextReactions[prevRx] = Math.max(0, (nextReactions[prevRx] || 0) - 1);
    }
    const nextUserReaction = prevRx === reactionType ? null : reactionType;
    if (nextUserReaction) {
      nextReactions[nextUserReaction] = (nextReactions[nextUserReaction] || 0) + 1;
    }
    setArticle({ ...article, reactions: nextReactions, user_reaction: nextUserReaction });

    const res = await apiFetch('/api/reactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ article_id: article.id, reaction_type: reactionType }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setArticle((cur) =>
        cur
          ? {
              ...cur,
              reactions: data.reactions || cur.reactions,
              user_reaction: data.user_reaction ?? null,
            }
          : cur
      );
      if (data.action === 'removed') {
        showToast('সংবাদ থেকে আপনার প্রতিক্রিয়া সরানো হয়েছে।', 'info');
      } else if (data.action === 'changed') {
        showToast('সংবাদে আপনার প্রতিক্রিয়া পরিবর্তন করা হয়েছে।', 'success');
      } else {
        showToast('সংবাদে আপনার প্রতিক্রিয়া যুক্ত হয়েছে।', 'success');
      }
    } else {
      setArticle(prevArticle);
      showToast(data.error || 'প্রতিক্রিয়া সংরক্ষণ করা যায়নি।', 'error');
    }
  };

  const handleShare = async (platform: 'copy' | 'facebook' | 'x' | 'whatsapp') => {
    if (!article) return;
    const url = window.location.href;
    void apiFetch(`/api/articles/${article.id}/share`, { method: 'POST' });

    if (platform === 'copy') {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      showToast('সংবাদের লিংক কপি করা হয়েছে।', 'success');
      return;
    }
    const shareUrls: Record<string, string> = {
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
      x: `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(article.headline)}`,
      whatsapp: `https://api.whatsapp.com/send?text=${encodeURIComponent(`${article.headline} ${url}`)}`,
    };
    window.open(shareUrls[platform], '_blank', 'noopener,noreferrer');
  };

  const handleFollowAuthor = async () => {
    if (!user) return setAuthModalOpen(true);
    if (!article) return;
    const res = await apiFetch('/api/user/follow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ target_type: 'author', target_id: article.author_id }),
    });
    const data = await res.json();
    if (res.ok) {
      setFollowingAuthor(data.following);
      showToast(data.following ? `${article.author_name}-কে অনুসরণ করছেন।` : 'অনুসরণ বাতিল হয়েছে।', 'success');
    }
  };

  const submitComment = async (parentId: string | null, text: string) => {
    if (!user) return setAuthModalOpen(true);
    if (!article || !text.trim() || commentSubmitting) return;
    setCommentSubmitting(true);
    try {
      const res = await apiFetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ article_id: article.id, parent_id: parentId, content: text.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'মন্তব্য যোগ করা যায়নি।', 'error');
        return;
      }
      const created: CommentItem = {
        ...data.comment,
        likes_count: data.comment?.likes_count ?? 0,
        user_liked: false,
        user_reaction: null,
        reactions: data.comment?.reactions || { like: 0, love: 0, wow: 0, sad: 0, angry: 0 },
      };
      setComments((prev) => [...prev, created]);
      if (parentId) {
        setReplyToId(null);
        setReplyText('');
      } else {
        setCommentText('');
      }
      showToast('মন্তব্য প্রকাশিত হয়েছে।', 'success');
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleCommentReact = async (id: string, reactionType: 'like' | 'love' | 'wow' | 'sad' | 'angry' = 'like') => {
    if (!user) return setAuthModalOpen(true);
    const prevComments = comments;
    const target = comments.find((c) => c.id === id);
    if (target) {
      const prevRx = target.user_reaction || (target.user_liked ? 'like' : null);
      const nextRxMap = { ...(target.reactions || { like: target.likes_count || 0, love: 0, wow: 0, sad: 0, angry: 0 }) };
      if (prevRx) nextRxMap[prevRx] = Math.max(0, (nextRxMap[prevRx] || 0) - 1);
      const nextUserRx = prevRx === reactionType ? null : reactionType;
      if (nextUserRx) nextRxMap[nextUserRx] = (nextRxMap[nextUserRx] || 0) + 1;
      const nextTotal = Object.values(nextRxMap).reduce((sum, n) => sum + n, 0);
      setComments((prev) =>
        prev.map((c) =>
          c.id === id
            ? { ...c, likes_count: nextTotal, user_liked: Boolean(nextUserRx), user_reaction: nextUserRx, reactions: nextRxMap }
            : c
        )
      );
    }

    const res = await apiFetch(`/api/comments/${id}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ reaction_type: reactionType }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setComments((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...c,
                likes_count: typeof data.likes_count === 'number' ? data.likes_count : c.likes_count,
                user_liked: Boolean(data.user_liked),
                user_reaction: data.user_reaction ?? null,
                reactions: data.reactions || c.reactions,
              }
            : c
        )
      );
      if (data.action === 'removed') {
        showToast('মন্তব্য থেকে প্রতিক্রিয়া সরানো হয়েছে।', 'info');
      } else if (data.action === 'changed') {
        showToast('মন্তব্যের প্রতিক্রিয়া পরিবর্তন হয়েছে।', 'success');
      }
    } else {
      setComments(prevComments);
      showToast(data.error || 'প্রতিক্রিয়া দেওয়া যায়নি।', 'error');
    }
  };

  const handleCommentAction = async (id: string, action: 'like' | 'report' | 'delete') => {
    if (!user) return setAuthModalOpen(true);
    if (action === 'delete') {
      confirmToast('আপনি কি এই মন্তব্যটি স্থায়ীভাবে মুছে ফেলতে চান?', async () => {
        const res = await apiFetch(`/api/comments/${id}`, { method: 'DELETE', credentials: 'include' });
        if (res.ok) {
          setComments((prev) => prev.filter((c) => c.id !== id && c.parent_id !== id));
          showToast('মন্তব্য সফলভাবে মুছে ফেলা হয়েছে।', 'success');
        } else {
          showToast('মন্তব্য মুছে ফেলা যায়নি।', 'error');
        }
      });
      return;
    }
    if (action === 'like') {
      await handleCommentReact(id, 'like');
      return;
    }
    setCommentReportId((prev) => (prev === id ? null : id));
    setCommentReportReason('অশালীন বা কুরুচিপূর্ণ ভাষা');
    setCommentReportDetails('');
  };

  const handleSubmitCommentReport = async (e: React.FormEvent, commentId: string) => {
    e.preventDefault();
    if (!user) return setAuthModalOpen(true);
    if (commentReportSubmitting) return;
    setCommentReportSubmitting(true);
    try {
      const res = await apiFetch(`/api/comments/${commentId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          reason: commentReportReason,
          details: commentReportDetails.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'মন্তব্য রিপোর্ট পাঠানো যায়নি।', 'error');
        return;
      }
      setCommentReportId(null);
      setCommentReportDetails('');
      showToast('মন্তব্যটির রিপোর্ট সুপার অ্যাডমিনের কাছে পাঠানো হয়েছে।', 'success');
    } finally {
      setCommentReportSubmitting(false);
    }
  };

  const handleReportArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!article || reportSubmitting) return;
    setReportSubmitting(true);
    try {
      const res = await apiFetch(`/api/articles/${article.id}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          reason: reportReason,
          details: reportDetails.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'রিপোর্ট পাঠানো যায়নি।', 'error');
        return;
      }
      setArticleReported(true);
      setReportOpen(false);
      setReportDetails('');
      showToast('আপনার রিপোর্টটি সুপার অ্যাডমিনের কাছে পাঠানো হয়েছে।', 'success');
    } finally {
      setReportSubmitting(false);
    }
  };

  const handlePrintClick = () => {
    if (!article) return;
    const url = buildPrintableHtmlBlobUrl({ article, settings, publisher, bn });
    if (printTabUrl) URL.revokeObjectURL(printTabUrl);
    setPrintTabUrl(url);

    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });
    try {
      window.print();
    } catch {
      // Blocked in restricted iframe
    }
    setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      if (!beforePrintFired) {
        setPrintPreviewOpen(true);
      }
    }, 150);
  };

  const handleDownloadPdf = async () => {
    if (!article || pdfGenerating) return;
    setPdfGenerating(true);
    try {
      await downloadArticlePdf({ article, settings, publisher, bn });
      showToast('A4 সাইজের PDF সফলভাবে ডাউনলোড হয়েছে।', 'success');
    } catch {
      showToast('PDF তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে প্রিন্ট প্রিভিউ ব্যবহার করুন।', 'error');
    } finally {
      setPdfGenerating(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6" aria-busy="true">
        <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-red-700" />
          <span>সংবাদ বিস্তারিত লোড হচ্ছে...</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-pulse">
          <div className="lg:col-span-8 space-y-4">
            <div className="h-4 w-48 bg-stone-200 dark:bg-stone-800" />
            <div className="h-10 w-5/6 bg-stone-200 dark:bg-stone-800" />
            <div className="h-5 w-2/3 bg-stone-200 dark:bg-stone-800" />
            <div className="aspect-[16/9] bg-stone-200 dark:bg-stone-800" />
            <div className="h-4 bg-stone-200 dark:bg-stone-800 w-full" />
            <div className="h-4 bg-stone-200 dark:bg-stone-800 w-11/12" />
            <div className="h-4 bg-stone-200 dark:bg-stone-800 w-4/5" />
          </div>
          <div className="lg:col-span-4 space-y-4">
            <div className="h-52 bg-stone-200 dark:bg-stone-800" />
            <div className="h-64 bg-stone-200 dark:bg-stone-800" />
          </div>
        </div>
      </main>
    );
  }

  if (error || !article) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="font-editorial text-3xl font-bold text-stone-900 dark:text-stone-100 mb-3">
          {error || 'সংবাদটি পাওয়া যায়নি'}
        </h1>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 bg-red-700 text-white text-sm font-medium"
        >
          প্রচ্ছদে ফিরে যান
        </button>
      </main>
    );
  }

  const newsJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: article.headline,
    description: article.meta_description || article.summary || article.headline,
    image: article.featured_image ? [article.featured_image] : undefined,
    datePublished: article.published_at || article.created_at,
    dateModified: article.updated_at,
    author: { '@type': 'Person', name: article.author_name },
    publisher: { '@type': 'Organization', name: settings.site_title },
    inLanguage: 'bn-BD',
  };

  const renderBlock = (block: EditorBlock, idx: number) => {
    const isFirstPara = idx === 0 && block.type === 'paragraph';
    if (block.type === 'heading') {
      return (
        <h2
          key={block.id}
          className="font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100 mt-7 mb-3"
        >
          {block.content}
        </h2>
      );
    }
    if (block.type === 'quote') {
      return (
        <blockquote
          key={block.id}
          className="my-7 py-4 border-y border-stone-300 dark:border-stone-700 font-editorial text-lg sm:text-xl italic text-stone-800 dark:text-stone-200 leading-relaxed"
        >
          {block.content}
        </blockquote>
      );
    }
    if (block.type === 'list' && block.items) {
      return (
        <ul key={block.id} className="my-4 pl-5 list-disc space-y-2 text-stone-800 dark:text-stone-200">
          {block.items.map((it, i) => (
            <li key={i}>{it}</li>
          ))}
        </ul>
      );
    }
    if (block.type === 'image' && block.url) {
      return (
        <figure key={block.id} className="my-6">
          <NewsImage src={block.url} alt={block.alt || block.caption || article.headline} aspectClass="aspect-[16/9]" />
          {(block.caption || block.credit) && (
            <figcaption className="mt-2 text-xs text-stone-500 dark:text-stone-400 italic">
              {block.caption} {block.credit ? `— ${block.credit}` : ''}
            </figcaption>
          )}
        </figure>
      );
    }
    if (block.type === 'divider') {
      return <hr key={block.id} className="my-6 border-stone-200 dark:border-stone-800" />;
    }
    if (block.type === 'table' && block.rows) {
      return (
        <div key={block.id} className="my-6 overflow-x-auto border border-stone-200 dark:border-stone-800">
          <table className="w-full text-sm text-left">
            <tbody>
              {block.rows.map((r, ri) => (
                <tr key={ri} className="border-b border-stone-200 dark:border-stone-800 last:border-b-0">
                  {r.map((cell, ci) => (
                    <td key={ci} className={`px-3 py-2 ${ri === 0 ? 'font-semibold bg-stone-50 dark:bg-stone-900' : ''}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    if (block.type === 'related' && block.relatedSlug) {
      return (
        <div
          key={block.id}
          onClick={() =>
            navigate(
              block.relatedSlug!.includes('/')
                ? `/${block.relatedSlug!.replace(/^\/+/, '')}`
                : `/${article.category_slug}/${block.relatedSlug}`
            )
          }
          className="my-5 p-4 border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 cursor-pointer hover:border-red-700"
        >
          <span className="text-xs text-red-700 dark:text-red-400 font-semibold block mb-1">আরও পড়ুন</span>
          <p className="font-editorial font-semibold text-stone-900 dark:text-stone-100">{block.relatedTitle}</p>
        </div>
      );
    }

    return (
      <p
        key={block.id}
        className={`mb-5 leading-[1.85] text-stone-800 dark:text-stone-200 ${
          isFirstPara
            ? 'first-letter:text-5xl first-letter:font-editorial first-letter:font-bold first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:text-red-700 dark:first-letter:text-red-400'
            : ''
        }`}
      >
        {block.content}
      </p>
    );
  };

  const sidebarAd = ads.find((a) => a.placement === 'sidebar') || ads[0];
  const articleAd = ads.find((a) => a.placement === 'article' || a.placement === 'homepage') || ads[1];

  return (
    <>
      {/* Reading Progress Bar */}
      <div className="fixed top-0 left-0 right-0 h-1 bg-transparent z-50 no-print">
        <div className="h-full bg-red-700 transition-all duration-100" style={{ width: `${progress}%` }} />
      </div>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(newsJsonLd) }} />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 mb-5 no-print">
          <button type="button" onClick={() => navigate('/')} className="hover:text-red-700">
            প্রচ্ছদ
          </button>
          <span aria-hidden="true">/</span>
          <button
            type="button"
            onClick={() => navigate(`/${article.category_slug}`)}
            className="hover:text-red-700 font-medium text-red-700 dark:text-red-400"
          >
            {article.category_name_bn}
          </button>
          {article.subcategory && (
            <>
              <span aria-hidden="true">/</span>
              <span>{article.subcategory}</span>
            </>
          )}
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 print-article-grid">
          {/* Article Main Column */}
          <article className="lg:col-span-8">
            {/* A4 Print Masthead (Only shown on Print / Save PDF) */}
            <div className="print-only mb-5 pb-3 border-b-2 border-stone-900">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    {settings.show_header_logo &&
                      (settings.site_logo ? (
                        <img
                          src={settings.site_logo}
                          alt={settings.site_title || 'লোগো'}
                          className="h-9 w-auto max-w-[150px] object-contain"
                        />
                      ) : (
                        <span className="w-8 h-8 bg-red-700 text-white font-editorial font-bold text-lg flex items-center justify-center">
                          {settings.header_logo_text || 'ফু'}
                        </span>
                      ))}
                    {settings.show_header_title && (
                      <p className="font-editorial text-2xl font-bold tracking-tight text-stone-950">
                        {settings.site_title}
                      </p>
                    )}
                  </div>
                  {settings.show_header_tagline && settings.site_tagline && (
                    <p className="text-[10pt] text-stone-700 mt-0.5">{settings.site_tagline}</p>
                  )}
                </div>
                <div className="text-right text-[9.5pt] text-stone-700 font-num">
                  <p>বিভাগ: {article.category_name_bn}</p>
                  <p>প্রিন্ট: {formatDhakaDateTime(new Date().toISOString(), bn)}</p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 mb-3">
              <span className="font-semibold text-red-700 dark:text-red-400">{article.category_name_bn}</span>
              {article.location_tag && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{article.location_tag}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-num">
                পড়তে সময় লাগবে প্রায় {toBanglaDigits(getReadingMinutes(calculateReadingTimeSec(article) || article.reading_time_sec), bn)} মিনিট
              </span>
            </div>

            <h1 className="font-editorial text-2xl sm:text-4xl font-bold leading-snug text-stone-900 dark:text-stone-50 headline-balance">
              {article.headline}
            </h1>

            {article.subheadline && (
              <p className="mt-3 text-base sm:text-lg text-stone-600 dark:text-stone-300 leading-relaxed">
                {article.subheadline}
              </p>
            )}

            {/* Meta & Controls Strip */}
            <div className="mt-5 py-3.5 border-y border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(`/author/${encodeURIComponent(article.author_id)}`)}
                  title={`${article.author_name}-এর প্রোফাইল দেখুন`}
                  className="w-10 h-10 rounded-full bg-stone-200 dark:bg-stone-800 flex items-center justify-center font-editorial font-bold text-stone-800 dark:text-stone-100 overflow-hidden shrink-0 hover:ring-2 hover:ring-red-700 transition-all"
                >
                  {article.author_avatar ? (
                    <img
                      src={article.author_avatar}
                      alt={article.author_name || 'লেখক'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (article.author_name || 'স').slice(0, 1)
                  )}
                </button>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/author/${encodeURIComponent(article.author_id)}`)}
                      className="text-sm font-semibold text-stone-900 dark:text-stone-100 hover:text-red-700 dark:hover:text-red-400 hover:underline underline-offset-2 text-left"
                    >
                      {article.author_name}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/author/${encodeURIComponent(article.author_id)}`)}
                      className="text-[11px] px-1.5 py-0.5 border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-red-700 hover:text-red-700 no-print"
                    >
                      প্রোফাইল
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleFollowAuthor()}
                      className="text-xs text-red-700 dark:text-red-400 hover:underline inline-flex items-center gap-1 no-print"
                    >
                      <UserPlus className="w-3 h-3" />
                      {followingAuthor ? 'অনুসরণকৃত' : 'অনুসরণ'}
                    </button>
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400 flex flex-wrap items-center gap-x-2">
                    <span>প্রকাশ: {formatDhakaDateTime(article.published_at || article.created_at, bn)}</span>
                    {parseServerDate(article.updated_at).getTime() -
                      parseServerDate(article.published_at || article.created_at).getTime() >
                      60_000 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>হালনাগাদ: {formatDhakaDateTime(article.updated_at, bn)}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Reader Controls */}
              <div className="flex items-center gap-1.5 no-print">
                <button
                  type="button"
                  onClick={() => setFontScale((s) => Math.max(0.85, Number((s - 0.1).toFixed(2))))}
                  className="px-2 py-1 text-xs border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800"
                  title="অক্ষর ছোট করুন"
                >
                  অ-
                </button>
                <button
                  type="button"
                  onClick={() => setFontScale((s) => Math.min(1.35, Number((s + 0.1).toFixed(2))))}
                  className="px-2 py-1 text-xs border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800"
                  title="অক্ষর বড় করুন"
                >
                  অ+
                </button>
                <button
                  type="button"
                  onClick={toggleDarkMode}
                  className="p-1.5 border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800"
                  aria-label="থিম পরিবর্তন"
                >
                  {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleBookmark()}
                  className={`p-1.5 border transition-colors ${
                    article.is_bookmarked
                      ? 'border-red-700 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400'
                      : 'border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                  title="সংরক্ষণ করুন"
                  aria-label="সংরক্ষণ করুন"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handlePrintClick}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800"
                  title="A4 পেজে প্রিন্ট করুন"
                  aria-label="A4 পেজে প্রিন্ট"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>প্রিন্ট</span>
                </button>
                <button
                  type="button"
                  disabled={pdfGenerating}
                  onClick={() => void handleDownloadPdf()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-red-700 text-red-700 dark:text-red-400 hover:bg-red-700 hover:text-white dark:hover:text-white transition-colors disabled:opacity-60"
                  title="A4 PDF ডাউনলোড করুন"
                  aria-label="A4 PDF ডাউনলোড"
                >
                  {pdfGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span>{pdfGenerating ? 'তৈরি হচ্ছে...' : 'PDF'}</span>
                </button>
              </div>
            </div>

            {/* Featured Image */}
            {article.featured_image && (
              <figure className="my-6 print-hero-figure">
                <NewsImage
                  src={article.featured_image}
                  alt={article.image_alt || article.headline}
                  aspectClass="aspect-[16/9]"
                  priority
                />
                {(article.image_caption || article.image_credit) && (
                  <figcaption className="mt-2 pb-2 border-b border-stone-200 dark:border-stone-800 text-xs text-stone-500 dark:text-stone-400 flex flex-wrap justify-between gap-2">
                    <span>{article.image_caption}</span>
                    {article.image_credit && <span>ছবি: {article.image_credit}</span>}
                  </figcaption>
                )}
              </figure>
            )}

            {/* Article Body */}
            <div
              className="max-w-prose mx-auto mt-6 text-stone-800 dark:text-stone-200 print-article-body"
              style={{ fontSize: `${Math.round(17 * fontScale)}px` }}
            >
              {article.blocks.length > 0 ? (
                article.blocks.map((block, idx) => renderBlock(block, idx))
              ) : (
                <p className="leading-relaxed whitespace-pre-line">{article.body_text}</p>
              )}
            </div>

            {/* Corrections Notice */}
            {article.corrections.length > 0 && (
              <div className="my-6 p-4 border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-sm">
                <h4 className="font-semibold text-amber-900 dark:text-amber-200 mb-1">সংশোধনী নোট</h4>
                {article.corrections.map((c) => (
                  <p key={c.id} className="text-xs text-amber-800 dark:text-amber-300 mt-1">
                    {c.note} ({formatDhakaDateTime(c.created_at, bn)})
                  </p>
                ))}
              </div>
            )}

            {/* In-Content Ad */}
            <div className="my-7 no-print">
              <AdSlot ad={articleAd} variant="banner" />
            </div>

            {/* Tags & Social Share */}
            <div className="pt-5 border-t border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600 dark:text-stone-400">
                <span className="font-semibold text-stone-900 dark:text-stone-200">ট্যাগ:</span>
                {article.tags?.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => navigate(`/search?q=${encodeURIComponent(t.name)}`)}
                    className="hover:text-red-700 dark:hover:text-red-400 underline underline-offset-2"
                  >
                    #{t.name}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs no-print">
                <span className="text-stone-500 flex items-center gap-1">
                  <Share2 className="w-3.5 h-3.5" /> শেয়ার:
                </span>
                <button
                  type="button"
                  onClick={() => void handleShare('facebook')}
                  className="px-2.5 py-1 border border-stone-300 dark:border-stone-700 hover:border-red-700"
                >
                  ফেসবুক
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare('whatsapp')}
                  className="px-2.5 py-1 border border-stone-300 dark:border-stone-700 hover:border-red-700"
                >
                  হোয়াটসঅ্যাপ
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare('x')}
                  className="px-2.5 py-1 border border-stone-300 dark:border-stone-700 hover:border-red-700"
                >
                  এক্স
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare('copy')}
                  className="px-2.5 py-1 border border-stone-300 dark:border-stone-700 hover:border-red-700 inline-flex items-center gap-1"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  কপি
                </button>
                <button
                  type="button"
                  onClick={() => setReportOpen((o) => !o)}
                  className={`px-2.5 py-1 border inline-flex items-center gap-1 ${
                    articleReported
                      ? 'border-amber-600 text-amber-700 dark:text-amber-400'
                      : 'border-stone-300 dark:border-stone-700 hover:border-red-700 hover:text-red-700'
                  }`}
                >
                  <Flag className="w-3 h-3" />
                  {articleReported ? 'রিপোর্ট করা হয়েছে' : 'পোস্ট রিপোর্ট করুন'}
                </button>
              </div>
            </div>

            {reportOpen && (
              <form
                onSubmit={(e) => void handleReportArticle(e)}
                className="mt-4 p-4 border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 space-y-3 text-xs no-print"
              >
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-sm text-stone-900 dark:text-stone-100">
                    সংবাদ বা পোস্ট সংক্রান্ত রিপোর্ট
                  </p>
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="text-stone-500 hover:text-stone-900 dark:hover:text-stone-200"
                  >
                    বন্ধ করুন
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block mb-1 font-medium">রিপোর্টের কারণ</label>
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    >
                      <option value="ভুল বা বিভ্রান্তিকর তথ্য">ভুল বা বিভ্রান্তিকর তথ্য</option>
                      <option value="মানহানিকর বা আপত্তিকর বিষয়বস্তু">মানহানিকর বা আপত্তিকর বিষয়বস্তু</option>
                      <option value="বানান বা তথ্যগত ত্রুটি">বানান বা তথ্যগত ত্রুটি</option>
                      <option value="কপিরাইট লঙ্ঘন">কপিরাইট লঙ্ঘন</option>
                      <option value="স্প্যাম বা অপ্রাসঙ্গিক">স্প্যাম বা অপ্রাসঙ্গিক</option>
                      <option value="অন্যান্য">অন্যান্য</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block mb-1 font-medium">বিস্তারিত মন্তব্য (ঐচ্ছিক)</label>
                  <textarea
                    rows={2}
                    maxLength={800}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="আপনার অভিযোগ বা সংশোধনীর বিষয়ে সংক্ষেপে লিখুন..."
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={reportSubmitting}
                    className="px-4 py-2 bg-red-700 text-white font-medium hover:bg-red-800 disabled:opacity-60"
                  >
                    {reportSubmitting ? 'পাঠানো হচ্ছে...' : 'রিপোর্ট জমা দিন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="px-3 py-2 border border-stone-300 dark:border-stone-700"
                  >
                    বাতিল
                  </button>
                </div>
              </form>
            )}

            {/* A4 Print Footer */}
            <div className="print-only mt-8 pt-3 border-t border-stone-400 text-[9pt] text-stone-700 print-avoid-break">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {settings.footer_publisher_prefix || 'সম্পাদক ও প্রকাশক:'}{' '}
                  {settings.footer_publisher_name || publisher.name} ·{' '}
                  {settings.footer_publisher_address || publisher.address}
                </span>
                <span>সূত্র: {typeof window !== 'undefined' ? window.location.href : ''}</span>
              </div>
              <p className="mt-1 text-stone-500">
                {settings.footer_copyright_text ||
                  `© ${toBanglaDigits(new Date().getFullYear(), bn)} ${settings.site_title} — সর্বস্বত্ব সংরক্ষিত।`}
              </p>
            </div>

            {/* Reactions Bar */}
            {settings.enable_reactions && (
              <div className="mt-6 p-4 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] no-print">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    এই সংবাদে আপনার প্রতিক্রিয়া জানান
                  </p>
                  {article.user_reaction && (
                    <button
                      type="button"
                      onClick={() => void handleReact(article.user_reaction as 'like' | 'love' | 'wow' | 'sad' | 'angry')}
                      className="text-[11px] text-red-700 dark:text-red-400 hover:underline"
                    >
                      প্রতিক্রিয়া তুলে নিন
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {REACTION_OPTIONS.map((rx) => {
                    const active = article.user_reaction === rx.key;
                    const count = article.reactions[rx.key] || 0;
                    return (
                      <button
                        key={rx.key}
                        type="button"
                        onClick={() => void handleReact(rx.key)}
                        className={`px-3 py-1.5 text-xs border flex items-center gap-1.5 transition-colors ${
                          active
                            ? 'border-red-700 bg-red-50 text-red-900 font-semibold dark:bg-red-950/40 dark:text-red-200'
                            : 'border-stone-200 dark:border-stone-800 hover:border-stone-400'
                        }`}
                      >
                        <span>{rx.emoji}</span>
                        <span>{rx.label}</span>
                        <span className="font-num text-stone-500 dark:text-stone-400">
                          {toBanglaDigits(count, bn)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-2">
                  পরিবর্তন করতে অন্য প্রতিক্রিয়ায় ক্লিক করুন অথবা সক্রিয় প্রতিক্রিয়ায় পুনরায় ক্লিক করে তুলে নিন।
                </p>
              </div>
            )}

            {/* Comments Section */}
            {settings.enable_comments && (
              <section className="mt-8 pt-6 border-t border-stone-200 dark:border-stone-800 no-print">
                <h3 className="font-editorial text-xl font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2 mb-4">
                  <MessageSquare className="w-5 h-5 text-red-700" />
                  পাঠকের মন্তব্য ({toBanglaDigits(comments.length, bn)})
                </h3>

                {user ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submitComment(null, commentText);
                    }}
                    className="mb-6"
                  >
                    <textarea
                      rows={3}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="আপনার গঠনমূলক মতামত লিখুন..."
                      className="w-full p-3 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                    />
                    <div className="mt-2 flex justify-end">
                      <button
                        type="submit"
                        disabled={commentSubmitting}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-red-700 text-white hover:bg-red-800 disabled:opacity-60"
                      >
                        {commentSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{commentSubmitting ? 'প্রকাশ হচ্ছে...' : 'মন্তব্য প্রকাশ করুন'}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="mb-6 p-4 border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 flex items-center justify-between gap-4">
                    <p className="text-sm text-stone-600 dark:text-stone-300">
                      মন্তব্য করতে ও মতামত জানাতে অনুগ্রহ করে লগইন করুন।
                    </p>
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      className="px-4 py-2 text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 whitespace-nowrap"
                    >
                      লগইন করুন
                    </button>
                  </div>
                )}

                <div className="space-y-4">
                  {commentTree.map((c) => (
                    <div key={c.id} className="p-4 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22]">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          {c.user_avatar && (
                            <img
                              src={c.user_avatar}
                              alt={c.user_name}
                              className="w-5 h-5 rounded-full object-cover"
                            />
                          )}
                          <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                            {c.user_name}
                          </span>
                        </div>
                        <span className="text-xs text-stone-500">
                          {formatDhakaDateTime(c.created_at, bn)}
                        </span>
                      </div>
                      <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed">{c.content}</p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-stone-500">
                        <div className="flex flex-wrap items-center gap-1">
                          {REACTION_OPTIONS.map((rx) => {
                            const activeRx = c.user_reaction === rx.key || (!c.user_reaction && rx.key === 'like' && Boolean(c.user_liked));
                            const rxCount = c.reactions?.[rx.key] ?? (rx.key === 'like' && !c.reactions ? c.likes_count : 0);
                            return (
                              <button
                                key={rx.key}
                                type="button"
                                onClick={() => void handleCommentReact(c.id, rx.key)}
                                title={activeRx ? `${rx.label} তুলে নিতে আবার ক্লিক করুন` : rx.label}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 border transition-colors ${
                                  activeRx
                                    ? 'border-red-700 bg-red-50 text-red-800 font-semibold dark:bg-red-950/40 dark:text-red-300'
                                    : 'border-stone-200 dark:border-stone-800 hover:border-stone-400'
                                }`}
                              >
                                <span>{rx.emoji}</span>
                                {rxCount > 0 && <span className="font-num">{toBanglaDigits(rxCount, bn)}</span>}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => (user ? setReplyToId(replyToId === c.id ? null : c.id) : setAuthModalOpen(true))}
                          className="ml-1 hover:text-red-700"
                        >
                          উত্তর দিন
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCommentAction(c.id, 'report')}
                          className="inline-flex items-center gap-1 hover:text-amber-700"
                        >
                          <Flag className="w-3 h-3" /> রিপোর্ট
                        </button>
                        {user && (user.id === c.user_id || user.permissions.includes('manage_comments')) && (
                          <button
                            type="button"
                            onClick={() => void handleCommentAction(c.id, 'delete')}
                            className="inline-flex items-center gap-1 hover:text-red-700"
                          >
                            <Trash2 className="w-3 h-3" /> মুছুন
                          </button>
                        )}
                      </div>

                      {commentReportId === c.id && (
                        <form
                          onSubmit={(e) => void handleSubmitCommentReport(e, c.id)}
                          className="mt-3 p-3 border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-stone-900 dark:text-stone-100">
                              মন্তব্য রিপোর্ট (সুপার অ্যাডমিনের কাছে যাবে)
                            </span>
                            <button
                              type="button"
                              onClick={() => setCommentReportId(null)}
                              className="text-stone-500 hover:text-stone-900 dark:hover:text-stone-200"
                            >
                              বাতিল
                            </button>
                          </div>
                          <select
                            value={commentReportReason}
                            onChange={(e) => setCommentReportReason(e.target.value)}
                            className="w-full px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                          >
                            <option value="অশালীন বা কুরুচিপূর্ণ ভাষা">অশালীন বা কুরুচিপূর্ণ ভাষা</option>
                            <option value="ভুয়া তথ্য বা গুজব">ভুয়া তথ্য বা গুজব</option>
                            <option value="হয়রানি বা ব্যক্তিগত আক্রমণ">হয়রানি বা ব্যক্তিগত আক্রমণ</option>
                            <option value="স্প্যাম বা বিজ্ঞাপন">স্প্যাম বা বিজ্ঞাপন</option>
                            <option value="অন্যান্য">অন্যান্য</option>
                          </select>
                          <textarea
                            rows={2}
                            maxLength={500}
                            value={commentReportDetails}
                            onChange={(e) => setCommentReportDetails(e.target.value)}
                            placeholder="অতিরিক্ত তথ্য (ঐচ্ছিক)..."
                            className="w-full px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                          />
                          <button
                            type="submit"
                            disabled={commentReportSubmitting}
                            className="px-3 py-1.5 bg-red-700 text-white font-medium hover:bg-red-800 disabled:opacity-60"
                          >
                            {commentReportSubmitting ? 'পাঠানো হচ্ছে...' : 'রিপোর্ট পাঠান'}
                          </button>
                        </form>
                      )}

                      {replyToId === c.id && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void submitComment(c.id, replyText);
                          }}
                          className="mt-3 pl-4 border-l border-stone-300 dark:border-stone-700 space-y-2"
                        >
                          <textarea
                            rows={2}
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder="উত্তর লিখুন..."
                            className="w-full p-2 text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                          />
                          <button type="submit" className="px-3 py-1.5 text-xs bg-red-700 text-white">
                            উত্তর পাঠান
                          </button>
                        </form>
                      )}

                      {c.replies && c.replies.length > 0 && (
                        <div className="mt-3 pl-4 space-y-2 border-t border-stone-100 dark:border-stone-800 pt-3">
                          {c.replies.map((r) => (
                            <div key={r.id} className="bg-stone-50 dark:bg-stone-900/60 p-3 text-xs space-y-2">
                              <div className="flex justify-between">
                                <span className="font-semibold text-stone-900 dark:text-stone-100">{r.user_name}</span>
                                <span className="text-stone-500">{formatDhakaDateTime(r.created_at, bn)}</span>
                              </div>
                              <p className="text-stone-700 dark:text-stone-300">{r.content}</p>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                                {REACTION_OPTIONS.map((rx) => {
                                  const activeRx = r.user_reaction === rx.key || (!r.user_reaction && rx.key === 'like' && Boolean(r.user_liked));
                                  const rxCount = r.reactions?.[rx.key] ?? (rx.key === 'like' && !r.reactions ? r.likes_count : 0);
                                  return (
                                    <button
                                      key={rx.key}
                                      type="button"
                                      onClick={() => void handleCommentReact(r.id, rx.key)}
                                      title={activeRx ? `${rx.label} তুলে নিতে আবার ক্লিক করুন` : rx.label}
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 border transition-colors ${
                                        activeRx
                                          ? 'border-red-700 bg-red-50 text-red-800 font-semibold dark:bg-red-950/40 dark:text-red-300'
                                          : 'border-stone-200 dark:border-stone-800 hover:border-stone-400'
                                      }`}
                                    >
                                      <span>{rx.emoji}</span>
                                      {rxCount > 0 && <span className="font-num">{toBanglaDigits(rxCount, bn)}</span>}
                                    </button>
                                  );
                                })}
                                <button
                                  type="button"
                                  onClick={() => void handleCommentAction(r.id, 'report')}
                                  className="ml-1 inline-flex items-center gap-1 hover:text-amber-700"
                                >
                                  <Flag className="w-3 h-3" /> রিপোর্ট
                                </button>
                                {user && (user.id === r.user_id || user.permissions.includes('manage_comments')) && (
                                  <button
                                    type="button"
                                    onClick={() => void handleCommentAction(r.id, 'delete')}
                                    className="inline-flex items-center gap-1 hover:text-red-700"
                                  >
                                    <Trash2 className="w-3 h-3" /> মুছুন
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Related News */}
            {related.length > 0 && (
              <section className="mt-10 pt-6 border-t-2 border-stone-900 dark:border-stone-700 no-print">
                <h3 className="font-editorial text-xl font-bold text-stone-900 dark:text-stone-100 mb-4">
                  এ সম্পর্কিত আরও সংবাদ
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {related.map((a) => (
                    <MediumNewsCard key={a.id} article={a} />
                  ))}
                </div>
              </section>
            )}
          </article>

          {/* Right Sidebar */}
          <aside className="lg:col-span-4 space-y-6 no-print">
            <AdSlot ad={sidebarAd} variant="sidebar" />

            {moreFromAuthor.length > 0 && (
              <div className="border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4">
                <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-stone-100 pb-2 mb-2 border-b border-stone-200 dark:border-stone-800">
                  <button
                    type="button"
                    onClick={() => navigate(`/author/${encodeURIComponent(article.author_id)}`)}
                    className="hover:text-red-700 dark:hover:text-red-400 text-left"
                  >
                    {article.author_name}-এর আরও লেখা
                  </button>
                </h3>
                <div className="divide-y divide-stone-200 dark:divide-stone-800">
                  {moreFromAuthor.map((m, idx) => (
                    <MostReadCard key={m.id} article={m} rank={idx + 1} />
                  ))}
                </div>
              </div>
            )}

            <div className="border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4">
              <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-stone-100 pb-2 mb-2 border-b border-stone-200 dark:border-stone-800 flex items-center gap-2">
                <Heart className="w-4 h-4 text-red-700" />
                সর্বাধিক পঠিত
              </h3>
              <div className="divide-y divide-stone-200 dark:divide-stone-800">
                {mostRead.slice(0, 6).map((m, idx) => (
                  <MostReadCard key={m.id} article={m} rank={idx + 1} />
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* A4 Print & PDF Preview Modal (shown when preview iframe blocks native window.print) */}
      {printPreviewOpen && article && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[105] bg-stone-950/70 backdrop-blur-[1px] flex flex-col no-print"
        >
          <div className="bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-editorial text-base font-bold text-stone-900 dark:text-stone-100">
                A4 প্রিন্ট ও PDF প্রিভিউ — {settings.site_title}
              </p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                সুন্দর A4 লেআউটে সরাসরি PDF ডাউনলোড করুন অথবা নতুন ট্যাবে খুলে প্রিন্ট করুন।
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {printTabUrl && (
                <a
                  href={printTabUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 font-medium hover:bg-red-700 dark:hover:bg-red-700 dark:hover:text-white transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>নতুন ট্যাবে প্রিন্ট</span>
                  <ExternalLink className="w-3 h-3 opacity-80" />
                </a>
              )}
              <button
                type="button"
                disabled={pdfGenerating}
                onClick={() => void handleDownloadPdf()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-red-700 text-white font-medium hover:bg-red-800 disabled:opacity-60"
              >
                {pdfGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>{pdfGenerating ? 'PDF তৈরি হচ্ছে...' : 'A4 PDF ডাউনলোড'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintPreviewOpen(false)}
                className="p-2 border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:text-red-700"
                aria-label="বন্ধ করুন"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-stone-200 dark:bg-stone-950">
            <div className="max-w-[210mm] mx-auto bg-white text-stone-900 shadow-lg border border-stone-300 p-8 sm:p-12">
              <div className="pb-3 mb-4 border-b-2 border-stone-900 flex items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    {settings.show_header_logo &&
                      (settings.site_logo ? (
                        <img
                          src={settings.site_logo}
                          alt={settings.site_title || 'লোগো'}
                          className="h-9 w-auto max-w-[150px] object-contain"
                        />
                      ) : (
                        <span className="w-8 h-8 bg-red-700 text-white font-editorial font-bold text-lg flex items-center justify-center">
                          {settings.header_logo_text || 'ফু'}
                        </span>
                      ))}
                    {settings.show_header_title && (
                      <p className="font-editorial text-2xl font-bold text-stone-950">{settings.site_title}</p>
                    )}
                  </div>
                  {settings.show_header_tagline && settings.site_tagline && (
                    <p className="text-xs text-stone-600 mt-0.5">{settings.site_tagline}</p>
                  )}
                </div>
                <div className="text-right text-[11px] text-stone-600 font-num">
                  <p className="font-semibold text-red-700">বিভাগ: {article.category_name_bn}</p>
                  <p>মুদ্রণ: {formatDhakaDateTime(new Date().toISOString(), bn)}</p>
                </div>
              </div>

              <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-950 leading-snug">
                {article.headline}
              </h1>
              {article.subheadline && (
                <p className="mt-2 text-sm sm:text-base text-stone-700 leading-relaxed">{article.subheadline}</p>
              )}

              <div className="my-4 py-2.5 border-y border-stone-300 flex flex-wrap justify-between gap-2 text-xs text-stone-700">
                <span>
                  <strong className="text-stone-950">{article.author_name}</strong>
                  {article.author_designation ? ` — ${article.author_designation}` : ''}
                </span>
                <span className="font-num">
                  প্রকাশ: {formatDhakaDateTime(article.published_at || article.created_at, bn)}
                </span>
              </div>

              {article.featured_image && (
                <figure className="mb-5">
                  <img
                    src={article.featured_image}
                    alt={article.image_alt || article.headline}
                    className="w-full max-h-72 object-cover border border-stone-200"
                  />
                  {(article.image_caption || article.image_credit) && (
                    <figcaption className="mt-1.5 text-[11px] text-stone-600 flex justify-between gap-2">
                      <span>{article.image_caption}</span>
                      {article.image_credit && <span>ছবি: {article.image_credit}</span>}
                    </figcaption>
                  )}
                </figure>
              )}

              <div className="space-y-3 text-sm leading-[1.85] text-stone-900">
                {article.blocks.length > 0 ? (
                  article.blocks.map((block, idx) => renderBlock(block, idx))
                ) : (
                  <p className="whitespace-pre-line">{article.body_text}</p>
                )}
              </div>

              <div className="mt-8 pt-3 border-t border-stone-400 text-[11px] text-stone-600 flex flex-wrap justify-between gap-2">
                <span>
                  {settings.footer_publisher_prefix || 'সম্পাদক ও প্রকাশক:'}{' '}
                  <strong className="text-stone-900">{settings.footer_publisher_name || publisher.name}</strong> ·{' '}
                  {settings.footer_publisher_address || publisher.address}
                </span>
                <span>
                  {settings.footer_copyright_text ||
                    `© ${toBanglaDigits(new Date().getFullYear(), bn)} ${settings.site_title}`}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
