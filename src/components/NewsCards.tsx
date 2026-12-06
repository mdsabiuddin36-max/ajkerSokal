import React from 'react';
import { Camera, ExternalLink } from 'lucide-react';
import type { Advertisement, ArticleSummary, Author, PhotoAlbum } from '../types/news.ts';
import { formatDhakaDateTime, formatRelativeBangla, getReadingMinutes, toBanglaDigits } from '../utils/bangla.ts';
import { useApp } from '../context/AppContext.tsx';
import { NewsImage } from './NewsImage.tsx';

function articleHref(a: ArticleSummary) {
  return `/${a.category_slug || 'national'}/${a.slug}`;
}

export const FeaturedNewsCard: React.FC<{ article: ArticleSummary }> = ({ article }) => {
  const { navigate, settings } = useApp();
  const bn = settings.use_bengali_numerals;
  const ts = article.published_at || article.created_at;

  return (
    <article
      onClick={() => navigate(articleHref(article))}
      className="group cursor-pointer grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-stretch pb-6 border-b border-stone-200 dark:border-stone-800"
    >
      <div className="lg:col-span-7 overflow-hidden">
        <NewsImage
          src={article.featured_image}
          alt={article.image_alt || article.headline}
          aspectClass="aspect-[16/9] lg:h-full"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          priority
        />
      </div>
      <div className="lg:col-span-5 flex flex-col justify-between py-1">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 mb-2.5">
            <span className="font-semibold text-red-700 dark:text-red-400">
              {article.category_name_bn}
            </span>
            {article.location_tag && (
              <>
                <span aria-hidden="true">·</span>
                <span>{article.location_tag}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span title={formatDhakaDateTime(ts, bn)}>{formatRelativeBangla(ts, bn)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-num">{toBanglaDigits(getReadingMinutes(article.reading_time_sec), bn)} মিনিট পাঠ</span>
          </div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold leading-snug text-stone-900 dark:text-stone-50 group-hover:text-red-700 dark:group-hover:text-red-400 transition-colors headline-balance">
            {article.headline}
          </h2>
          {article.subheadline && (
            <p className="mt-3 text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed line-clamp-3">
              {article.subheadline}
            </p>
          )}
        </div>
        <div className="mt-4 pt-3 border-t border-stone-200/80 dark:border-stone-800 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
          <span>{article.author_name}</span>
          <span className="font-num">{toBanglaDigits(article.views, bn)} পাঠক</span>
        </div>
      </div>
    </article>
  );
};

export const LargeNewsCard: React.FC<{ article: ArticleSummary }> = ({ article }) => {
  const { navigate, settings } = useApp();
  const bn = settings.use_bengali_numerals;

  return (
    <article
      onClick={() => navigate(articleHref(article))}
      className="group cursor-pointer flex flex-col border-b border-stone-200 dark:border-stone-800 pb-5"
    >
      <div className="mb-3 overflow-hidden">
        <NewsImage
          src={article.featured_image}
          alt={article.image_alt || article.headline}
          aspectClass="aspect-[4/3]"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
      <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 mb-1.5">
        <span className="font-semibold text-red-700 dark:text-red-400">{article.category_name_bn}</span>
        <span aria-hidden="true">·</span>
        <span title={formatDhakaDateTime(article.published_at || article.created_at, bn)}>
          {formatRelativeBangla(article.published_at || article.created_at, bn)}
        </span>
      </div>
      <h3 className="font-editorial text-lg sm:text-xl font-bold leading-snug text-stone-900 dark:text-stone-100 group-hover:text-red-700 dark:group-hover:text-red-400 transition-colors headline-balance">
        {article.headline}
      </h3>
      {article.summary && (
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">
          {article.summary}
        </p>
      )}
    </article>
  );
};

export const MediumNewsCard: React.FC<{ article: ArticleSummary }> = ({ article }) => {
  const { navigate, settings } = useApp();
  const bn = settings.use_bengali_numerals;

  return (
    <article
      onClick={() => navigate(articleHref(article))}
      className="group cursor-pointer flex flex-col"
    >
      <div className="mb-2.5 overflow-hidden">
        <NewsImage
          src={article.featured_image}
          alt={article.image_alt || article.headline}
          aspectClass="aspect-[4/3]"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
      <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400 mb-1">
        <span className="font-medium text-red-700 dark:text-red-400">{article.category_name_bn}</span>
        <span aria-hidden="true">·</span>
        <span title={formatDhakaDateTime(article.published_at || article.created_at, bn)}>
          {formatRelativeBangla(article.published_at || article.created_at, bn)}
        </span>
      </div>
      <h3 className="font-editorial text-base sm:text-lg font-semibold leading-snug text-stone-900 dark:text-stone-100 group-hover:text-red-700 dark:group-hover:text-red-400 transition-colors line-clamp-3">
        {article.headline}
      </h3>
    </article>
  );
};

export const SmallNewsCard: React.FC<{ article: ArticleSummary }> = ({ article }) => {
  const { navigate, settings } = useApp();
  const bn = settings.use_bengali_numerals;

  return (
    <article
      onClick={() => navigate(articleHref(article))}
      className="group cursor-pointer flex gap-3.5 py-3 border-b border-stone-200 dark:border-stone-800 last:border-b-0"
    >
      {article.featured_image && (
        <div className="w-24 sm:w-28 shrink-0 overflow-hidden">
          <NewsImage
            src={article.featured_image}
            alt={article.image_alt || article.headline}
            aspectClass="aspect-[4/3]"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400 mb-1">
          <span className="text-red-700 dark:text-red-400 font-medium">{article.category_name_bn}</span>
          <span aria-hidden="true">·</span>
          <span title={formatDhakaDateTime(article.published_at || article.created_at, bn)}>
            {formatRelativeBangla(article.published_at || article.created_at, bn)}
          </span>
        </div>
        <h4 className="font-editorial text-sm sm:text-base font-semibold leading-snug text-stone-900 dark:text-stone-100 group-hover:text-red-700 dark:group-hover:text-red-400 transition-colors line-clamp-2">
          {article.headline}
        </h4>
      </div>
    </article>
  );
};

export const LatestNewsItem: React.FC<{ article: ArticleSummary }> = ({ article }) => {
  const { navigate, settings } = useApp();
  const bn = settings.use_bengali_numerals;

  return (
    <article
      onClick={() => navigate(articleHref(article))}
      className="group cursor-pointer py-3 border-b border-stone-200 dark:border-stone-800 last:border-b-0"
    >
      <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 mb-1">
        <span className="font-medium text-red-700 dark:text-red-400">{article.category_name_bn}</span>
        <span aria-hidden="true">·</span>
        <span title={formatDhakaDateTime(article.published_at || article.created_at, bn)}>
          {formatRelativeBangla(article.published_at || article.created_at, bn)}
        </span>
      </div>
      <h4 className="font-editorial text-sm sm:text-base font-semibold leading-snug text-stone-900 dark:text-stone-100 group-hover:text-red-700 dark:group-hover:text-red-400 transition-colors">
        {article.headline}
      </h4>
    </article>
  );
};

export const MostReadCard: React.FC<{ article: ArticleSummary; rank: number }> = ({ article, rank }) => {
  const { navigate, settings } = useApp();
  const bn = settings.use_bengali_numerals;

  return (
    <article
      onClick={() => navigate(articleHref(article))}
      className="group cursor-pointer flex items-start gap-3 py-3 border-b border-stone-200 dark:border-stone-800 last:border-b-0"
    >
      <span className="font-editorial text-2xl font-bold text-stone-300 dark:text-stone-600 group-hover:text-red-700 dark:group-hover:text-red-400 w-7 shrink-0 tabular-nums leading-none pt-0.5">
        {toBanglaDigits(rank, bn)}
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="font-editorial text-sm sm:text-base font-semibold leading-snug text-stone-900 dark:text-stone-100 group-hover:text-red-700 dark:group-hover:text-red-400 transition-colors line-clamp-2">
          {article.headline}
        </h4>
        <div className="mt-1 flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
          <span>{article.category_name_bn}</span>
          <span aria-hidden="true">·</span>
          <span className="font-num">{toBanglaDigits(article.views, bn)} পাঠ</span>
        </div>
      </div>
    </article>
  );
};

export const TrendingCard = MostReadCard;

export const PhotoCard: React.FC<{ album: PhotoAlbum; onOpen: (album: PhotoAlbum) => void }> = ({
  album,
  onOpen,
}) => {
  const { settings } = useApp();
  const bn = settings.use_bengali_numerals;

  return (
    <button
      type="button"
      onClick={() => onOpen(album)}
      className="group text-left cursor-pointer flex flex-col w-full"
    >
      <div className="relative w-full overflow-hidden mb-2.5">
        <NewsImage
          src={album.cover_image || album.images[0]?.image_url}
          alt={album.title}
          aspectClass="aspect-[4/3]"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute bottom-2 right-2 bg-stone-950/80 text-white px-2 py-1 text-xs flex items-center gap-1">
          <Camera className="w-3.5 h-3.5" />
          <span className="font-num">{toBanglaDigits(album.images.length, bn)}</span>
        </div>
      </div>
      <h4 className="font-editorial text-base font-semibold text-stone-900 dark:text-stone-100 group-hover:text-red-700 dark:group-hover:text-red-400 transition-colors">
        {album.title}
      </h4>
      {album.photographer && (
        <span className="mt-1 text-xs text-stone-500 dark:text-stone-400">
          আলোকচিত্র: {album.photographer}
        </span>
      )}
    </button>
  );
};

export const AuthorCard: React.FC<{ author: Author; onFilter?: () => void }> = ({ author, onFilter }) => {
  return (
    <div
      onClick={onFilter}
      className={`p-4 border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/60 flex items-start gap-3 ${
        onFilter ? 'cursor-pointer hover:border-stone-400 dark:hover:border-stone-600 transition-colors' : ''
      }`}
    >
      <div className="w-11 h-11 rounded-full bg-stone-200 dark:bg-stone-800 text-stone-800 dark:text-stone-200 flex items-center justify-center font-editorial font-bold text-lg shrink-0 overflow-hidden">
        {author.avatar_url ? (
          <img src={author.avatar_url} alt={author.name} className="w-full h-full object-cover" />
        ) : (
          author.name.slice(0, 1)
        )}
      </div>
      <div className="min-w-0">
        <h4 className="font-editorial font-bold text-stone-900 dark:text-stone-100 text-base">
          {author.name}
        </h4>
        <p className="text-xs text-red-700 dark:text-red-400 font-medium">{author.designation}</p>
        {author.bio && (
          <p className="mt-1.5 text-xs text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">
            {author.bio}
          </p>
        )}
      </div>
    </div>
  );
};

export const AdSlot: React.FC<{ ad: Advertisement | undefined; variant?: 'banner' | 'sidebar' }> = ({
  ad,
  variant = 'banner',
}) => {
  const { navigate, settings } = useApp();
  if (!settings.enable_ads || !ad) return null;

  const handleClick = () => {
    void fetch(`/api/ads/${ad.id}/click`, { method: 'POST' });
    if (ad.target_url.startsWith('http')) {
      window.open(ad.target_url, '_blank', 'noopener,noreferrer');
    } else {
      navigate(ad.target_url);
    }
  };

  if (variant === 'sidebar') {
    return (
      <div className="border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 p-3">
        <div className="flex items-center justify-between text-[11px] text-stone-400 mb-2">
          <span>বিজ্ঞাপন</span>
          <span>{ad.advertiser}</span>
        </div>
        <button type="button" onClick={handleClick} className="w-full text-left group">
          <NewsImage
            src={ad.image_url}
            alt={ad.title}
            aspectClass="aspect-[4/3]"
            className="w-full h-full object-cover"
          />
          <p className="mt-2 text-sm font-medium text-stone-800 dark:text-stone-200 group-hover:text-red-700 dark:group-hover:text-red-400 flex items-start justify-between gap-2">
            <span>{ad.title}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 text-stone-400" />
          </p>
        </button>
      </div>
    );
  }

  return (
    <div className="border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/40 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
      <div className="flex items-center gap-4 min-w-0">
        <div className="w-24 shrink-0 hidden sm:block">
          <NewsImage src={ad.image_url} alt={ad.title} aspectClass="aspect-[4/3]" />
        </div>
        <div className="min-w-0">
          <span className="text-[11px] text-stone-400 block mb-0.5">স্পন্সরড · {ad.advertiser}</span>
          <p className="font-editorial text-base sm:text-lg font-semibold text-stone-900 dark:text-stone-100">
            {ad.title}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={handleClick}
        className="px-4 py-2 text-xs font-medium bg-stone-900 text-white hover:bg-red-700 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-red-600 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
      >
        বিস্তারিত দেখুন
      </button>
    </div>
  );
};

export const SkeletonCard: React.FC = () => (
  <div className="animate-pulse">
    <div className="aspect-[4/3] bg-stone-200 dark:bg-stone-800 mb-3" />
    <div className="h-3 bg-stone-200 dark:bg-stone-800 w-1/3 mb-2" />
    <div className="h-5 bg-stone-200 dark:bg-stone-800 w-full mb-1.5" />
    <div className="h-5 bg-stone-200 dark:bg-stone-800 w-4/5" />
  </div>
);
