import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { PhotoAlbum } from '../types/news.ts';
import { toBanglaDigits } from '../utils/bangla.ts';
import { useApp } from '../context/AppContext.tsx';

interface PhotoLightboxProps {
  album: PhotoAlbum | null;
  initialIndex?: number;
  onClose: () => void;
}

export const PhotoLightbox: React.FC<PhotoLightboxProps> = ({ album, initialIndex = 0, onClose }) => {
  const { settings } = useApp();
  const [index, setIndex] = useState(initialIndex);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  useEffect(() => {
    setIndex(initialIndex);
  }, [album, initialIndex]);

  useEffect(() => {
    if (!album) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIndex((i) => (i + 1) % album.images.length);
      if (e.key === 'ArrowLeft') setIndex((i) => (i - 1 + album.images.length) % album.images.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [album, onClose]);

  if (!album || album.images.length === 0) return null;
  const current = album.images[index] || album.images[0];
  const bn = settings.use_bengali_numerals;

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/90 text-white flex flex-col justify-between p-4 sm:p-6"
      onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        if (touchStartX === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
        if (dx < -45) setIndex((i) => (i + 1) % album.images.length);
        if (dx > 45) setIndex((i) => (i - 1 + album.images.length) % album.images.length);
        setTouchStartX(null);
      }}
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="font-editorial text-lg font-bold">{album.title}</h3>
          <p className="text-xs text-stone-400 font-num">
            {toBanglaDigits(index + 1, bn)} / {toBanglaDigits(album.images.length, bn)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 bg-stone-800 hover:bg-stone-700 text-white"
          aria-label="বন্ধ করুন"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="relative flex-1 flex items-center justify-center my-4 min-h-0">
        <button
          type="button"
          onClick={() => setIndex((i) => (i - 1 + album.images.length) % album.images.length)}
          className="absolute left-2 sm:left-4 p-2.5 bg-black/60 hover:bg-black text-white z-10"
          aria-label="পূর্ববর্তী ছবি"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <img
          src={current.image_url}
          alt={current.caption || album.title}
          referrerPolicy="no-referrer"
          className="max-h-[70vh] max-w-full object-contain"
        />

        <button
          type="button"
          onClick={() => setIndex((i) => (i + 1) % album.images.length)}
          className="absolute right-2 sm:right-4 p-2.5 bg-black/60 hover:bg-black text-white z-10"
          aria-label="পরবর্তী ছবি"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>

      <div className="max-w-3xl mx-auto text-center">
        {current.caption && <p className="text-sm sm:text-base text-stone-100">{current.caption}</p>}
        {current.credit && <p className="text-xs text-stone-400 mt-1">ছবি: {current.credit}</p>}
      </div>
    </div>
  );
};
