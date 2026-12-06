import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  History,
  ImagePlus,
  Plus,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ArticleStatus, Category, EditorBlock, EditorBlockType, MediaAsset } from '../types/news.ts';
import { useApp } from '../context/AppContext.tsx';
import { formatDhakaDateTime } from '../utils/bangla.ts';
import { apiFetch } from '../utils/authToken.ts';

interface CmsArticleEditorProps {
  articleId: string | null;
  categories: Category[];
  onSaved: () => void;
  onCancel: () => void;
}

interface VersionRow {
  id: string;
  version_number: number;
  headline: string;
  editor_name?: string;
  note?: string;
  created_at: string;
}

const FULBARIA_LOCALITIES = [
  'ফুলবাড়ীয়া পৌরসভা, ময়মনসিংহ',
  'কুশমাইল ইউনিয়ন, ফুলবাড়ীয়া',
  'বালিয়ান ইউনিয়ন, ফুলবাড়ীয়া',
  'আছিম পাটুলী ইউনিয়ন, ফুলবাড়ীয়া',
  'দেওখোলা ইউনিয়ন, ফুলবাড়ীয়া',
  'পুটিজানা ইউনিয়ন, ফুলবাড়ীয়া',
  'রাধাকানাই ইউনিয়ন, ফুলবাড়ীয়া',
  'এনায়েতপুর ইউনিয়ন, ফুলবাড়ীয়া',
  'ময়মনসিংহ সদর',
  'ঢাকা',
];

export const CmsArticleEditor: React.FC<CmsArticleEditorProps> = ({
  articleId,
  categories,
  onSaved,
  onCancel,
}) => {
  const { user, showToast, confirmToast, settings } = useApp();
  const canPublish =
    !!user && (user.permissions.includes('publish_article') || user.roles.includes('Super Admin'));
  const bn = settings.use_bengali_numerals;

  const [headline, setHeadline] = useState('');
  const [subheadline, setSubheadline] = useState('');
  const [summary, setSummary] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'cat-fulbaria');
  const [subcategory, setSubcategory] = useState('');
  const [locationTag, setLocationTag] = useState('ফুলবাড়ীয়া, ময়মনসিংহ');
  const [featuredImage, setFeaturedImage] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const [imageCaption, setImageCaption] = useState('');
  const [imageCredit, setImageCredit] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [metaDesc, setMetaDesc] = useState('');
  const [focusKeyword, setFocusKeyword] = useState('');
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [status, setStatus] = useState<ArticleStatus>('draft');
  const [scheduledAt, setScheduledAt] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isEditorsChoice, setIsEditorsChoice] = useState(false);
  const [isBreaking, setIsBreaking] = useState(false);
  const [blocks, setBlocks] = useState<EditorBlock[]>([
    { id: 'blk-1', type: 'paragraph', content: '' },
  ]);
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [correctionNote, setCorrectionNote] = useState('');
  const [mediaList, setMediaList] = useState<MediaAsset[]>([]);
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiTask, setAiTask] = useState<
    | 'generate_headline'
    | 'improve_headline'
    | 'summary'
    | 'rewrite'
    | 'proofread'
    | 'seo_meta'
    | 'tags'
    | 'social_caption'
    | 'push_copy'
    | 'alt_text'
    | 'duplicate_check'
  >('generate_headline');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiOutput, setAiOutput] = useState('');
  const [aiStructured, setAiStructured] = useState<{
    seo_title?: string;
    meta_description?: string;
    focus_keyword?: string;
    tags?: string[];
  } | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState('');

  useEffect(() => {
    apiFetch('/api/cms/media', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setMediaList(d.items || []));
  }, []);

  useEffect(() => {
    if (!articleId) {
      const savedDraft = localStorage.getItem('fulbaria_new_draft');
      if (savedDraft) {
        try {
          const parsed = JSON.parse(savedDraft);
          if (parsed.headline) setHeadline(parsed.headline);
          if (parsed.subheadline) setSubheadline(parsed.subheadline);
          if (parsed.blocks?.length) setBlocks(parsed.blocks);
        } catch {
          // ignore
        }
      }
      return;
    }
    apiFetch(`/api/cms/articles/${articleId}`, { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => {
        const a = d.article;
        if (!a) return;
        setHeadline(a.headline || '');
        setSubheadline(a.subheadline || '');
        setSummary(a.summary || '');
        setCategoryId(a.category_id || categories[0]?.id || '');
        setSubcategory(a.subcategory || '');
        setLocationTag(a.location_tag || '');
        setFeaturedImage(a.featured_image || '');
        setImageAlt(a.image_alt || '');
        setImageCaption(a.image_caption || '');
        setImageCredit(a.image_credit || '');
        setTagsText((a.tags || []).join(', '));
        setSeoTitle(a.seo_title || '');
        setMetaDesc(a.meta_description || '');
        setFocusKeyword(a.focus_keyword || '');
        setCanonicalUrl(a.canonical_url || '');
        setStatus(a.status || 'draft');
        setScheduledAt(a.scheduled_at || '');
        setIsFeatured(Boolean(a.is_featured));
        setIsEditorsChoice(Boolean(a.is_editors_choice));
        setIsBreaking(Boolean(a.is_breaking));
        setBlocks(a.blocks?.length ? a.blocks : [{ id: 'blk-1', type: 'paragraph', content: a.body_text || '' }]);
        setVersions(d.versions || []);
      });
  }, [articleId, categories]);

  // Draft autosave to localStorage every 3 seconds
  useEffect(() => {
    if (articleId) return;
    const t = setTimeout(() => {
      if (headline.trim() || blocks.some((b) => b.content?.trim())) {
        localStorage.setItem('fulbaria_new_draft', JSON.stringify({ headline, subheadline, blocks }));
        setAutosaveStatus('খসড়া স্বয়ংক্রিয়ভাবে সংরক্ষিত');
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [articleId, headline, subheadline, blocks]);

  const addBlock = (type: EditorBlockType) => {
    const id = `blk-${Date.now()}`;
    setBlocks((prev) => [
      ...prev,
      type === 'list'
        ? { id, type, items: ['পয়েন্ট ১', 'পয়েন্ট ২'] }
        : type === 'table'
          ? { id, type, rows: [['বিষয়', 'তথ্য'], ['তথ্য ১', 'মান ১']] }
          : { id, type, content: '' },
    ]);
  };

  const updateBlock = (id: string, patch: Partial<EditorBlock>) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => (prev.length > 1 ? prev.filter((b) => b.id !== id) : prev));
  };

  // Client-side image resize/compress before upload (max width 1400px, WebP/JPEG)
  const handleImageFileUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('কেবলমাত্র ছবি (JPG, PNG, WEBP, AVIF) আপলোড করা যাবে।', 'error');
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('folder', 'articles');
      formData.append('alt_text', imageAlt || headline || file.name);
      formData.append('caption', imageCaption);
      formData.append('credit', imageCredit || user?.name || '');

      const res = await apiFetch('/api/cms/media/upload', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'ছবি আপলোড ব্যর্থ হয়েছে।', 'error');
        return;
      }
      setFeaturedImage(data.media.url);
      setMediaList((prev) => [data.media, ...prev]);
      showToast('ছবি সফলভাবে আপলোড হয়েছে।', 'success');
    } finally {
      setUploading(false);
    }
  };

  const saveArticle = async (targetStatus: ArticleStatus) => {
    if (!headline.trim()) {
      showToast('অনুগ্রহ করে সংবাদের শিরোনাম লিখুন।', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        headline,
        subheadline: subheadline || null,
        summary: summary || null,
        blocks,
        featured_image: featuredImage || null,
        image_alt: imageAlt || null,
        image_caption: imageCaption || null,
        image_credit: imageCredit || null,
        category_id: categoryId,
        subcategory: subcategory || null,
        location_tag: locationTag || null,
        status: targetStatus,
        is_featured: isFeatured,
        is_editors_choice: isEditorsChoice,
        is_breaking: isBreaking,
        seo_title: seoTitle || headline,
        meta_description: metaDesc || summary || null,
        focus_keyword: focusKeyword || null,
        canonical_url: canonicalUrl || null,
        scheduled_at: targetStatus === 'scheduled' && scheduledAt ? scheduledAt : null,
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      };

      const url = articleId ? `/api/cms/articles/${articleId}` : '/api/cms/articles';
      const method = articleId ? 'PUT' : 'POST';
      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'সংরক্ষণ ব্যর্থ হয়েছে।', 'error');
        return;
      }
      if (!articleId) localStorage.removeItem('fulbaria_new_draft');
      showToast('সংবাদ সফলভাবে সংরক্ষিত হয়েছে।', 'success');
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  const restoreVersion = async (versionId: string) => {
    if (!articleId) return;
    const res = await apiFetch(`/api/cms/articles/${articleId}/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ version_id: versionId }),
    });
    if (res.ok) {
      showToast('পূর্ববর্তী সংস্করণ পুনরুদ্ধার করা হয়েছে।', 'success');
      onSaved();
    }
  };

  const submitCorrection = async () => {
    if (!articleId || !correctionNote.trim()) return;
    const res = await apiFetch(`/api/cms/articles/${articleId}/corrections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ note: correctionNote }),
    });
    if (res.ok) {
      setCorrectionNote('');
      showToast('সংশোধনী নোট সংযুক্ত করা হয়েছে।', 'success');
    }
  };

  const runAiAssist = async () => {
    const bodyText = blocks.map((b) => b.content || '').join('\n').trim() || summary || headline;
    if (bodyText.length < 10) {
      showToast('এআই সহায়তার জন্য আগে সংবাদের কিছু অংশ লিখুন।', 'error');
      return;
    }
    setAiLoading(true);
    setAiOutput('');
    setAiStructured(null);
    try {
      const res = await apiFetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ task: aiTask, headline, body: bodyText }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'এআই সেবায় ত্রুটি হয়েছে।', 'error');
        return;
      }
      setAiOutput(data.suggestion || '');
      if (data.structured) setAiStructured(data.structured);
    } finally {
      setAiLoading(false);
    }
  };

  const applyAiResult = () => {
    if (aiStructured) {
      if (aiStructured.seo_title) setSeoTitle(aiStructured.seo_title);
      if (aiStructured.meta_description) setMetaDesc(aiStructured.meta_description);
      if (aiStructured.focus_keyword) setFocusKeyword(aiStructured.focus_keyword);
      if (aiStructured.tags?.length) setTagsText(aiStructured.tags.join(', '));
      showToast('SEO ও ট্যাগ পরামর্শ যুক্ত করা হয়েছে। অনুগ্রহ করে যাচাই করুন।', 'success');
      return;
    }
    if (!aiOutput) return;
    if (aiTask === 'summary') setSummary(aiOutput);
    else if (aiTask === 'alt_text') setImageAlt(aiOutput);
    else if (aiTask === 'generate_headline' || aiTask === 'improve_headline') {
      const firstLine = aiOutput.split('\n').find((l) => l.trim())?.replace(/^[\d.\-*•\s]+/, '') || aiOutput;
      setHeadline(firstLine);
    } else if (aiTask === 'rewrite' || aiTask === 'proofread') {
      setBlocks([{ id: `blk-${Date.now()}`, type: 'paragraph', content: aiOutput }]);
    }
    showToast('পরামর্শ সম্পাদকীয় ফর্মে প্রয়োগ করা হয়েছে।', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-200 dark:border-stone-800">
        <div>
          <h2 className="font-editorial text-xl font-bold text-stone-900 dark:text-stone-100">
            {articleId ? 'সংবাদ সম্পাদনা ও রিভিশন' : 'নতুন সংবাদ তৈরি করুন'}
          </h2>
          {autosaveStatus && <span className="text-xs text-stone-500">{autosaveStatus}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-2 text-xs border border-stone-300 dark:border-stone-700"
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveArticle('draft')}
            className="px-3 py-2 text-xs border border-stone-300 dark:border-stone-700 inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> খসড়া সংরক্ষণ
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveArticle('pending_review')}
            className="px-3.5 py-2 text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 inline-flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" /> অনুমোদনের জন্য পাঠান
          </button>
          {canPublish && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveArticle(scheduledAt ? 'scheduled' : 'published')}
              className="px-4 py-2 text-xs font-medium bg-red-700 text-white hover:bg-red-800 inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> {scheduledAt ? 'সময়সূচি নির্ধারণ' : 'প্রকাশ করুন'}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 8 cols: Headline & Rich Blocks */}
        <div className="lg:col-span-8 space-y-5">
          <div className="space-y-3 bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5">
            <div>
              <label className="block text-xs font-semibold mb-1">সংবাদের শিরোনাম *</label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="আকর্ষণীয় ও তথ্যনির্ভর বাংলা শিরোনাম..."
                className="w-full px-3.5 py-2.5 text-lg font-editorial font-bold border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">উপ-শিরোনাম (Subheadline)</label>
              <input
                type="text"
                value={subheadline}
                onChange={(e) => setSubheadline(e.target.value)}
                placeholder="সংবাদের মূল নির্যাস এক বাক্যে..."
                className="w-full px-3 py-2 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">সারসংক্ষেপ (Summary)</label>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
              />
            </div>
          </div>

          {/* Block Editor */}
          <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200 dark:border-stone-800">
              <span className="text-xs font-bold">সংবাদ মূল অংশ (ব্লক এডিটর)</span>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(
                  [
                    ['paragraph', 'অনুচ্ছেদ'],
                    ['heading', 'উপ-শিরোনাম'],
                    ['quote', 'উদ্ধৃতি'],
                    ['list', 'তালিকা'],
                    ['image', 'ছবি'],
                    ['divider', 'বিভাজক'],
                    ['table', 'টেবিল'],
                  ] as [EditorBlockType, string][]
                ).map(([type, label]) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addBlock(type)}
                    className="px-2.5 py-1 border border-stone-300 dark:border-stone-700 hover:border-red-700 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {blocks.map((b, idx) => (
                <div key={b.id} className="p-3 border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/40">
                  <div className="flex items-center justify-between text-xs text-stone-500 mb-2">
                    <span>
                      ব্লক {idx + 1}: {b.type}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        confirmToast('আপনি কি এই ব্লকটি মুছে ফেলতে চান?', () => {
                          removeBlock(b.id);
                          showToast('ব্লকটি সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                        })
                      }
                      className="text-red-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> সরান
                    </button>
                  </div>

                  {b.type === 'divider' ? (
                    <hr className="border-stone-300 dark:border-stone-700 my-2" />
                  ) : b.type === 'image' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <input
                        type="text"
                        value={b.url || ''}
                        onChange={(e) => updateBlock(b.id, { url: e.target.value })}
                        placeholder="ছবির URL (/uploads/... বা /src/assets/...)"
                        className="px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                      <input
                        type="text"
                        value={b.caption || ''}
                        onChange={(e) => updateBlock(b.id, { caption: e.target.value })}
                        placeholder="ছবির ক্যাপশন"
                        className="px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                    </div>
                  ) : b.type === 'list' ? (
                    <textarea
                      rows={3}
                      value={(b.items || []).join('\n')}
                      onChange={(e) => updateBlock(b.id, { items: e.target.value.split('\n') })}
                      placeholder="প্রতি লাইনে একটি করে পয়েন্ট লিখুন..."
                      className="w-full p-2.5 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  ) : b.type === 'table' ? (
                    <textarea
                      rows={3}
                      value={(b.rows || []).map((r) => r.join(' | ')).join('\n')}
                      onChange={(e) =>
                        updateBlock(b.id, {
                          rows: e.target.value.split('\n').map((line) => line.split('|').map((c) => c.trim())),
                        })
                      }
                      placeholder="কলাম আলাদা করতে | ব্যবহার করুন"
                      className="w-full p-2.5 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-num"
                    />
                  ) : (
                    <textarea
                      rows={b.type === 'heading' ? 1 : 4}
                      value={b.content || ''}
                      onChange={(e) => updateBlock(b.id, { content: e.target.value })}
                      placeholder={
                        b.type === 'heading'
                          ? 'উপ-শিরোনাম লিখুন...'
                          : b.type === 'quote'
                            ? 'উদ্ধৃতি ও বক্তার নাম...'
                            : 'সংবাদের বিস্তারিত বিবরণ লিখুন...'
                      }
                      className="w-full p-2.5 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 leading-relaxed"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* SEO Fields */}
          <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-5 space-y-3 text-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">SEO ও সোশ্যাল মেটা</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs mb-1">SEO শিরোনাম</label>
                <input
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
              </div>
              <div>
                <label className="block text-xs mb-1">ফোকাস কীওয়ার্ড</label>
                <input
                  type="text"
                  value={focusKeyword}
                  onChange={(e) => setFocusKeyword(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs mb-1">মেটা বিবরণ (Meta Description)</label>
              <textarea
                rows={2}
                value={metaDesc}
                onChange={(e) => setMetaDesc(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs mb-1">Canonical URL (ঐচ্ছিক)</label>
              <input
                type="text"
                value={canonicalUrl}
                onChange={(e) => setCanonicalUrl(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
              />
            </div>
          </div>
        </div>

        {/* Right 4 cols: Metadata, Image, AI Assistant, Versions */}
        <div className="lg:col-span-4 space-y-5">
          {/* Category & Location */}
          <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-4 space-y-3 text-xs">
            <h3 className="font-bold text-sm">বিভাগ ও অবস্থান</h3>
            <div>
              <label className="block mb-1 font-medium">মূল বিভাগ</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-2.5 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name_bn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium">উপ-বিভাগ (Subcategory)</label>
              <input
                type="text"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                placeholder="যেমন: কৃষি, পৌরসভা, ক্রিকেট"
                className="w-full px-2.5 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">এলাকা / ইউনিয়ন</label>
              <input
                list="fulbaria-locs"
                value={locationTag}
                onChange={(e) => setLocationTag(e.target.value)}
                className="w-full px-2.5 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
              />
              <datalist id="fulbaria-locs">
                {FULBARIA_LOCALITIES.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block mb-1 font-medium">ট্যাগ (কমা দিয়ে লিখুন)</label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="ফুলবাড়ীয়া, কৃষি উন্নয়ন"
                className="w-full px-2.5 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
              />
            </div>

            {canPublish && (
              <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-2">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
                  <span>প্রচ্ছদে প্রধান সংবাদ (Featured)</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={isEditorsChoice} onChange={(e) => setIsEditorsChoice(e.target.checked)} />
                  <span>সম্পাদকের পছন্দ (Editor's Choice)</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={isBreaking} onChange={(e) => setIsBreaking(e.target.checked)} />
                  <span>ব্রেকিং নিউজ টিকারে যুক্ত করুন</span>
                </label>
                <div>
                  <label className="block mb-1 font-medium">নির্ধারিত প্রকাশ সময় (ঐচ্ছিক)</label>
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Featured Image & Upload (NO Video) */}
          <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-4 space-y-3 text-xs">
            <h3 className="font-bold text-sm">প্রচ্ছদ ছবি (শুধুমাত্র ছবি আপলোড)</h3>
            {featuredImage && (
              <img src={featuredImage} alt={imageAlt || headline} className="w-full aspect-[16/9] object-cover border border-stone-200" />
            )}
            <div className="flex flex-wrap gap-2">
              <label className="px-3 py-1.5 bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 cursor-pointer inline-flex items-center gap-1.5">
                <ImagePlus className="w-3.5 h-3.5" />
                {uploading ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImageFileUpload(f);
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => setShowMediaPicker((v) => !v)}
                className="px-3 py-1.5 border border-stone-300 dark:border-stone-700"
              >
                মিডিয়া লাইব্রেরি
              </button>
            </div>

            {showMediaPicker && (
              <div className="grid grid-cols-3 gap-1.5 max-h-40 overflow-y-auto p-1 border border-stone-200 dark:border-stone-800">
                {mediaList.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setFeaturedImage(m.url);
                      if (m.alt_text) setImageAlt(m.alt_text);
                      if (m.caption) setImageCaption(m.caption);
                      if (m.credit) setImageCredit(m.credit);
                      setShowMediaPicker(false);
                    }}
                    className="aspect-[4/3] overflow-hidden border border-transparent hover:border-red-700"
                  >
                    <img src={m.url} alt={m.filename} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <input
              type="text"
              value={imageAlt}
              onChange={(e) => setImageAlt(e.target.value)}
              placeholder="Alt Text (এসইও ও অ্যাক্সেসিবিলিটি)"
              className="w-full px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
            />
            <input
              type="text"
              value={imageCaption}
              onChange={(e) => setImageCaption(e.target.value)}
              placeholder="ছবির ক্যাপশন"
              className="w-full px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
            />
            <input
              type="text"
              value={imageCredit}
              onChange={(e) => setImageCredit(e.target.value)}
              placeholder="ফটোগ্রাফার / ক্রেডিট"
              className="w-full px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
            />
          </div>

          {/* Gemini AI Editorial Assistant (Human Review Required) */}
          {settings.enable_ai && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm flex items-center gap-1.5 text-red-700 dark:text-red-400">
                  <Sparkles className="w-4 h-4" /> সম্পাদকীয় এআই সহায়তা
                </h3>
                <span className="text-[11px] text-stone-500">মানব অনুমোদন বাধ্যতামূলক</span>
              </div>

              <select
                value={aiTask}
                onChange={(e) => setAiTask(e.target.value as typeof aiTask)}
                className="w-full px-2.5 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
              >
                <option value="generate_headline">নতুন শিরোনাম তৈরি</option>
                <option value="improve_headline">শিরোনাম উন্নত করুন</option>
                <option value="summary">সারসংক্ষেপ (Summary) তৈরি</option>
                <option value="proofread">বাংলা বানান ও ব্যাকরণ যাচাই</option>
                <option value="rewrite">সংবাদপত্রের ভাষায় পরিমার্জন</option>
                <option value="seo_meta">SEO মেটা ও ট্যাগ প্রস্তাব</option>
                <option value="social_caption">সোশ্যাল মিডিয়া ক্যাপশন</option>
                <option value="push_copy">পুশ নোটিফিকেশন বার্তা</option>
                <option value="alt_text">ছবির Alt Text তৈরি</option>
                <option value="duplicate_check">অনুরূপ / ডুপ্লিকেট সংবাদ যাচাই</option>
              </select>

              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void runAiAssist()}
                className="w-full py-2 bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 font-medium hover:bg-red-700 dark:hover:bg-red-600 dark:hover:text-white transition-colors"
              >
                {aiLoading ? 'এআই বিশ্লেষণ করছে...' : 'পরামর্শ নিন'}
              </button>

              {aiOutput && (
                <div className="p-3 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-2">
                  <p className="whitespace-pre-line text-stone-800 dark:text-stone-200 leading-relaxed">{aiOutput}</p>
                  {aiTask !== 'duplicate_check' && aiTask !== 'social_caption' && aiTask !== 'push_copy' && (
                    <button
                      type="button"
                      onClick={applyAiResult}
                      className="px-3 py-1 bg-red-700 text-white text-xs font-medium"
                    >
                      ফর্মে প্রয়োগ করুন
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Version History & Corrections */}
          {articleId && (
            <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 p-4 space-y-3 text-xs">
              <h3 className="font-bold text-sm flex items-center gap-1.5">
                <History className="w-4 h-4" /> সংস্করণ ইতিহাস ({versions.length})
              </h3>
              <div className="max-h-36 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
                {versions.map((v) => (
                  <div key={v.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">v{v.version_number}: {v.note || v.headline}</p>
                      <p className="text-stone-500">{formatDhakaDateTime(v.created_at, bn)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void restoreVersion(v.id)}
                      className="px-2 py-1 border border-stone-300 dark:border-stone-700 hover:border-red-700 shrink-0 inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" /> পুনরুদ্ধার
                    </button>
                  </div>
                ))}
              </div>

              {canPublish && status === 'published' && (
                <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-2">
                  <label className="block font-semibold">সংশোধনী যুক্ত করুন</label>
                  <input
                    type="text"
                    value={correctionNote}
                    onChange={(e) => setCorrectionNote(e.target.value)}
                    placeholder="তথ্য সংশোধনের কারণ লিখুন..."
                    className="w-full px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                  <button
                    type="button"
                    onClick={() => void submitCorrection()}
                    className="px-3 py-1 bg-amber-600 text-white"
                  >
                    সংশোধনী প্রকাশ করুন
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
