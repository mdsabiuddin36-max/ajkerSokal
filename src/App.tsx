import React from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Header } from './components/Header.tsx';
import { Footer } from './components/Footer.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { StaffGuidelineModal } from './components/StaffGuidelineModal.tsx';
import { OfflineIndicator } from './components/PWAInstallButton.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ArticlePage } from './pages/ArticlePage.tsx';
import {
  ArchivePage,
  CategoryPage,
  CivicPage,
  ErrorStateView,
  PhotosPage,
  SearchPage,
  StaticPageView,
} from './pages/CategoryArchiveSearchPages.tsx';
import { UserDashboardPage } from './pages/UserDashboardPage.tsx';
import { CmsWorkspacePage } from './pages/CmsWorkspacePage.tsx';
import { AuthorProfilePage } from './pages/AuthorProfilePage.tsx';

function RouterOutlet() {
  const { path, categories, settings, user, loading } = useApp();
  const pathname = (path.split('?')[0] || '/').replace(/\/+$/, '') || '/';
  const segments = pathname.split('/').filter(Boolean);

  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8" aria-busy="true" aria-label="লোড হচ্ছে">
        <div className="flex items-center justify-center gap-2 text-xs text-stone-500 dark:text-stone-400">
          <span className="inline-block w-3.5 h-3.5 border-2 border-red-700 border-t-transparent rounded-full animate-spin" />
          <span>সংবাদ ও তথ্য লোড হচ্ছে...</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-pulse">
          <div className="lg:col-span-8 space-y-5">
            <div className="aspect-[16/9] bg-stone-200 dark:bg-stone-800" />
            <div className="h-7 bg-stone-200 dark:bg-stone-800 w-3/4" />
            <div className="h-4 bg-stone-200 dark:bg-stone-800 w-1/2" />
          </div>
          <div className="lg:col-span-4 space-y-4">
            <div className="h-10 bg-stone-200 dark:bg-stone-800" />
            <div className="h-20 bg-stone-200 dark:bg-stone-800" />
            <div className="h-20 bg-stone-200 dark:bg-stone-800" />
            <div className="h-20 bg-stone-200 dark:bg-stone-800" />
          </div>
        </div>
      </main>
    );
  }

  if (settings.maintenance_mode && (!user || !user.roles.some((r) => r === 'Super Admin' || r === 'Admin'))) {
    if (pathname !== '/admin') return <ErrorStateView code="maintenance" />;
  }

  if (pathname === '/') return <HomePage />;
  if (pathname === '/latest') return <CategoryPage slug="latest" />;
  if (pathname === '/search') return <SearchPage />;
  if (pathname === '/archive') return <ArchivePage />;
  if (pathname === '/photos') return <PhotosPage />;
  if (pathname === '/jobs') return <CivicPage kind="jobs" />;
  if (pathname === '/notices') return <CivicPage kind="notices" />;
  if (pathname === '/polls') return <CivicPage kind="polls" />;
  if (pathname === '/dashboard') return <UserDashboardPage />;
  if (pathname === '/admin' || pathname === '/editor' || pathname === '/reporter') {
    return <CmsWorkspacePage />;
  }

  if (
    pathname === '/about' ||
    pathname === '/contact' ||
    pathname === '/privacy-policy' ||
    pathname === '/terms' ||
    pathname === '/editorial-policy'
  ) {
    return <StaticPageView slug={pathname.slice(1)} />;
  }

  // Category page: /:categorySlug
  if (segments.length === 1) {
    const slug = segments[0];
    const knownCat = categories.some((c) => c.slug === slug);
    if (knownCat || slug === 'fulbaria' || slug === 'mymensingh' || slug === 'national') {
      return <CategoryPage slug={slug} />;
    }
    return <ErrorStateView code={404} />;
  }

  // Public Author Profile: /author/:authorId
  if (segments.length === 2 && segments[0] === 'author') {
    return <AuthorProfilePage authorId={decodeURIComponent(segments[1])} />;
  }

  // Article detail: /:categorySlug/:articleSlug
  if (segments.length === 2) {
    return <ArticlePage slug={segments[1]} />;
  }

  return <ErrorStateView code={404} />;
}

export default function App() {
  return (
    <AppProvider>
      <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-stone-900 dark:bg-[#0D1117] dark:text-stone-100">
        <Header />
        <div className="flex-1">
          <RouterOutlet />
        </div>
        <Footer />
        <AuthModal />
        <StaffGuidelineModal />
        <OfflineIndicator />
      </div>
    </AppProvider>
  );
}
