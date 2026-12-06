import React from 'react';
import { BookOpen, CheckCircle2, FileEdit, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

export const StaffGuidelineModal: React.FC = () => {
  const { guidelineModalOpen, setGuidelineModalOpen, user, settings, navigate } = useApp();

  const isStaff = Boolean(user && user.roles.some((r) => r !== 'User'));
  if (!guidelineModalOpen || !isStaff || !user) return null;

  const isSuperAdmin = user.roles.includes('Super Admin');
  const title =
    settings.staff_guideline_title?.trim() || 'নিউজরুম কর্মীদের জন্য বিশেষ নির্দেশিকা ও নীতিমালা';
  const body =
    settings.staff_guideline?.trim() ||
    'সংবাদের সত্যতা যাচাই, নিরপেক্ষ ভাষা ও সময়নিষ্ঠ প্রতিবেদন দাখিল নিশ্চিত করুন।';

  const lines = body
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="staff-guideline-heading"
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/60 p-4 no-print"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 shadow-2xl">
        {/* Top Masthead */}
        <div className="px-5 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/80 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-red-700 dark:text-red-400 font-semibold mb-1">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>নিউজরুম কর্মী নির্দেশিকা</span>
              <span className="text-stone-400">·</span>
              <span className="text-stone-600 dark:text-stone-300 font-normal">
                {user.name} ({user.roles.join(', ')})
              </span>
            </div>
            <h2
              id="staff-guideline-heading"
              className="font-editorial text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100 leading-snug"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setGuidelineModalOpen(false)}
            className="p-1.5 text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 shrink-0"
            aria-label="নির্দেশিকা বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-3 text-sm text-stone-800 dark:text-stone-200 leading-relaxed">
          <div className="p-3 bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <BookOpen className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
            <span>
              স্বাগতম <strong>{user.name}</strong>! প্রতিবেদন তৈরি, সম্পাদনা ও প্রকাশনার আগে সম্পাদকীয় মানদণ্ড বজায় রাখতে নিচের নির্দেশিকা অনুসরণ করুন।
            </span>
          </div>

          <div className="space-y-3 pt-1">
            {lines.map((line, index) => (
              <div
                key={index}
                className="p-3 border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-950/50 text-sm text-stone-800 dark:text-stone-200"
              >
                {line}
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/60 flex flex-wrap items-center justify-between gap-3">
          {isSuperAdmin ? (
            <button
              type="button"
              onClick={() => {
                setGuidelineModalOpen(false);
                navigate('/admin?tab=guideline');
              }}
              className="px-3.5 py-2 border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-red-700 inline-flex items-center gap-1.5"
            >
              <FileEdit className="w-3.5 h-3.5" />
              গাইডলাইন সম্পাদনা করুন
            </button>
          ) : (
            <span className="text-xs text-stone-500 dark:text-stone-400">
              নির্দেশনা মেনে দায়িত্বশীল সাংবাদিকতা করুন
            </span>
          )}

          <button
            type="button"
            onClick={() => setGuidelineModalOpen(false)}
            className="px-5 py-2 bg-red-700 text-white text-sm font-medium hover:bg-red-800 inline-flex items-center gap-2 ml-auto"
          >
            <CheckCircle2 className="w-4 h-4" />
            বুঝেছি ও এগিয়ে যান
          </button>
        </div>
      </div>
    </div>
  );
};
