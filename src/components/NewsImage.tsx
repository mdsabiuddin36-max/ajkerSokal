import React, { useState } from 'react';
import { Newspaper } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

interface NewsImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  aspectClass?: string;
  priority?: boolean;
}

export const NewsImage: React.FC<NewsImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  aspectClass = 'aspect-[4/3]',
  priority = false,
}) => {
  const [failed, setFailed] = useState(false);
  const { settings } = useApp();

  if (!src || failed) {
    return (
      <div
        className={`${aspectClass} w-full bg-stone-100 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-800 flex flex-col items-center justify-center p-4 text-center`}
      >
        <Newspaper className="w-7 h-7 text-stone-400 dark:text-stone-500 mb-2" />
        <span className="text-xs text-stone-500 dark:text-stone-400 line-clamp-2 font-editorial">
          {alt || settings.site_title}
        </span>
      </div>
    );
  }

  return (
    <div className={`${aspectClass} w-full overflow-hidden bg-stone-100 dark:bg-stone-900`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={priority ? 'eager' : 'lazy'}
        onError={() => setFailed(true)}
        className={className}
      />
    </div>
  );
};
