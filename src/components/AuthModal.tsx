import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiFetch, setAuthToken } from '../utils/authToken.ts';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    setAuthModalOpen,
    authModalMode,
    setAuthModalMode,
    setGuidelineModalOpen,
    refreshBootstrap,
    setUser,
    showToast,
    settings,
  } = useApp();
  const [mode, setMode] = useState<'login' | 'register' | 'apply'>(authModalMode || 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  // Account application (Bangladeshi NID) form state
  const [applyForm, setApplyForm] = useState({
    applicant_name: '',
    father_name: '',
    mother_name: '',
    date_of_birth: '',
    nid_number: '',
    permanent_address: '',
    present_address: '',
    requested_role: 'Reporter' as 'Reporter' | 'Editor',
    email: '',
    phone: '',
    reason: '',
  });
  const [applySuccessMsg, setApplySuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode || 'login');
      setError('');
      setApplySuccessMsg('');
    }
  }, [authModalOpen, authModalMode]);

  if (!authModalOpen) return null;

  const switchMode = (next: 'login' | 'register' | 'apply') => {
    setMode(next);
    setAuthModalMode(next);
    setError('');
    setApplySuccessMsg('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setApplySuccessMsg('');
    setSubmitting(true);
    try {
      if (mode === 'apply') {
        const res = await apiFetch('/api/account-requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(applyForm),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || 'আবেদন জমা দেওয়া যায়নি।');
          return;
        }
        const msg =
          data.message ||
          'আপনার আবেদন সুপার অ্যাডমিনের কাছে সফলভাবে পাঠানো হয়েছে। অনুমোদনের পর আপনার সাথে যোগাযোগ করা হবে।';
        setApplySuccessMsg(msg);
        setApplyForm({
          applicant_name: '',
          father_name: '',
          mother_name: '',
          date_of_birth: '',
          nid_number: '',
          permanent_address: '',
          present_address: '',
          requested_role: 'Reporter',
          email: '',
          phone: '',
          reason: '',
        });
        showToast('অ্যাকাউন্টের আবেদন সুপার অ্যাডমিনের কাছে পাঠানো হয়েছে।', 'success');
        return;
      }

      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload = mode === 'login' ? { email, password } : { name, email, phone, password };
      const res = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'অনুরোধ সম্পন্ন হয়নি।');
        return;
      }
      if (data.token) {
        setAuthToken(String(data.token));
      }
      if (data.user) {
        setUser(data.user);
      }
      await refreshBootstrap();
      setAuthModalOpen(false); setAuthModalMode('login');
      showToast(mode === 'login' ? 'স্বাগতম! লগইন সফল হয়েছে।' : 'নিবন্ধন ও লগইন সফল হয়েছে।', 'success');
      if (mode === 'login' && Array.isArray(data.user?.roles) && data.user.roles.some((r: string) => r !== 'User')) {
        setGuidelineModalOpen(true);
      }
    } catch {
      setError('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    switchMode('login');
    setEmail(demoEmail);
    setPassword('Fulbaria@2026');
    setError('');
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4">
      <div
        className={`w-full ${
          mode === 'apply' ? 'max-w-2xl' : 'max-w-md'
        } max-h-[92vh] overflow-y-auto bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-6`}
      >
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-stone-200 dark:border-stone-800">
          <h2 className="font-editorial text-xl font-bold text-stone-900 dark:text-stone-100">
            {mode === 'login'
              ? 'অ্যাকাউন্টে প্রবেশ করুন'
              : mode === 'register'
                ? 'নতুন পাঠক নিবন্ধন'
                : 'সুপার অ্যাডমিনের কাছে অ্যাকাউন্ট আবেদন'}
          </h2>
          <button
            type="button"
            onClick={() => {
              setAuthModalOpen(false);
              setAuthModalMode('login');
            }}
            className="p-1 text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
            aria-label="বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex border-b border-stone-200 dark:border-stone-800 mb-4 text-xs sm:text-sm">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`flex-1 py-2 font-medium border-b-2 whitespace-nowrap ${
              mode === 'login'
                ? 'border-red-700 text-red-700 dark:text-red-400'
                : 'border-transparent text-stone-500'
            }`}
          >
            লগইন
          </button>
          {settings.enable_registration && (
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`flex-1 py-2 font-medium border-b-2 whitespace-nowrap ${
                mode === 'register'
                  ? 'border-red-700 text-red-700 dark:text-red-400'
                  : 'border-transparent text-stone-500'
              }`}
            >
              পাঠক নিবন্ধন
            </button>
          )}
          <button
            type="button"
            onClick={() => switchMode('apply')}
            className={`flex-1 py-2 font-medium border-b-2 whitespace-nowrap ${
              mode === 'apply'
                ? 'border-red-700 text-red-700 dark:text-red-400'
                : 'border-transparent text-stone-500'
            }`}
          >
            অ্যাকাউন্ট আবেদন (NID)
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 text-xs bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/60 dark:text-red-200 dark:border-red-800">
            {error}
          </div>
        )}

        {applySuccessMsg && mode === 'apply' && (
          <div className="mb-4 p-3.5 text-xs bg-emerald-50 text-emerald-900 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{applySuccessMsg}</p>
              <p className="mt-1 text-emerald-800/80 dark:text-emerald-300/80">
                সুপার অ্যাডমিন আপনার এনআইডি ও যোগাযোগের তথ্য যাচাই করে ইমেইল ও পাসওয়ার্ডসহ অ্যাকাউন্ট তৈরি করবেন।
              </p>
            </div>
          </div>
        )}

        <form onSubmit={submit} className="space-y-3.5 text-sm">
          {mode === 'apply' ? (
            <div className="space-y-3">
              <div className="p-3 bg-stone-50 dark:bg-stone-950/70 border border-stone-200 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-300 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <span>
                  প্রতিবেদক (Reporter) বা সম্পাদক (Editor) অ্যাকাউন্টের জন্য আপনার বাংলাদেশী জাতীয় পরিচয়পত্র (NID)-এর সঠিক তথ্য, ইমেইল এবং ফোন নম্বর পূরণ করে আবেদন পাঠান।
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
                    পূর্ণ নাম (বাংলাদেশী এনআইডি অনুযায়ী) *
                  </label>
                  <input
                    type="text"
                    required
                    value={applyForm.applicant_name}
                    onChange={(e) => setApplyForm({ ...applyForm, applicant_name: e.target.value })}
                    placeholder="যেমন: মো. শফিকুল ইসলাম"
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
                    আবেদনকৃত পদ / ভূমিকা *
                  </label>
                  <select
                    value={applyForm.requested_role}
                    onChange={(e) =>
                      setApplyForm({ ...applyForm, requested_role: e.target.value as 'Reporter' | 'Editor' })
                    }
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  >
                    <option value="Reporter">Reporter (প্রতিবেদক)</option>
                    <option value="Editor">Editor (সম্পাদক)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
                    পিতার নাম (এনআইডি অনুযায়ী) *
                  </label>
                  <input
                    type="text"
                    required
                    value={applyForm.father_name}
                    onChange={(e) => setApplyForm({ ...applyForm, father_name: e.target.value })}
                    placeholder="পিতার নাম লিখুন"
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
                    মাতার নাম (এনআইডি অনুযায়ী) *
                  </label>
                  <input
                    type="text"
                    required
                    value={applyForm.mother_name}
                    onChange={(e) => setApplyForm({ ...applyForm, mother_name: e.target.value })}
                    placeholder="মাতার নাম লিখুন"
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
                    জন্ম তারিখ (এনআইডি অনুযায়ী) *
                  </label>
                  <input
                    type="date"
                    required
                    value={applyForm.date_of_birth}
                    onChange={(e) => setApplyForm({ ...applyForm, date_of_birth: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
                    জাতীয় পরিচয়পত্র (NID) নম্বর *
                  </label>
                  <input
                    type="text"
                    required
                    value={applyForm.nid_number}
                    onChange={(e) => setApplyForm({ ...applyForm, nid_number: e.target.value })}
                    placeholder="১০, ১৩ অথবা ১৭ সংখ্যার NID নম্বর"
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 font-num"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
                    ইমেইল ঠিকানা *
                  </label>
                  <input
                    type="email"
                    required
                    value={applyForm.email}
                    onChange={(e) => setApplyForm({ ...applyForm, email: e.target.value })}
                    placeholder="name@example.com"
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
                    ফোন নম্বর (বাংলাদেশী) *
                  </label>
                  <input
                    type="tel"
                    required
                    value={applyForm.phone}
                    onChange={(e) => setApplyForm({ ...applyForm, phone: e.target.value })}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 font-num"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
                    স্থায়ী ঠিকানা (এনআইডি অনুযায়ী) *
                  </label>
                  <input
                    type="text"
                    required
                    value={applyForm.permanent_address}
                    onChange={(e) => setApplyForm({ ...applyForm, permanent_address: e.target.value })}
                    placeholder="বাসা/গ্রাম, ডাকঘর, উপজেলা/থানা, জেলা"
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
                    বর্তমান ঠিকানা (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={applyForm.present_address}
                    onChange={(e) => setApplyForm({ ...applyForm, present_address: e.target.value })}
                    placeholder="বর্তমান বসবাসের ঠিকানা"
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
                    অভিজ্ঞতা বা আবেদনের কারণ (ঐচ্ছিক)
                  </label>
                  <textarea
                    rows={2}
                    value={applyForm.reason}
                    onChange={(e) => setApplyForm({ ...applyForm, reason: e.target.value })}
                    placeholder="সাংবাদিকতা অভিজ্ঞতা বা কাজের এলাকা সম্পর্কে সংক্ষেপে লিখুন"
                    className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>
            </div>
          ) : (
            <>
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                      পূর্ণ নাম
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                      placeholder="আপনার নাম লিখুন"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                      মোবাইল নম্বর (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                      placeholder="০১৭১১-xxxxxx"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                  ইমেইল ঠিকানা
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  placeholder="name@example.com"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                  পাসওয়ার্ড
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                  placeholder="••••••••"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 bg-red-700 text-white font-medium hover:bg-red-800 disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {submitting
                ? 'অপেক্ষা করুন...'
                : mode === 'login'
                  ? 'লগইন করুন'
                  : mode === 'register'
                    ? 'নিবন্ধন সম্পন্ন করুন'
                    : 'সুপার অ্যাডমিনের কাছে আবেদন জমা দিন'}
            </span>
          </button>
        </form>

        {mode !== 'apply' && (
          <div className="mt-5 pt-4 border-t border-stone-200 dark:border-stone-800">
            <p className="text-xs text-stone-500 dark:text-stone-400 mb-2">
              ডেমো ভূমিকা পরীক্ষা করতে দ্রুত তথ্য পূরণ করুন:
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => fillDemo('admin@fulbariasangbad.com')}
                className="px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 hover:border-red-700 text-stone-700 dark:text-stone-300 text-left"
              >
                সুপার অ্যাডমিন
              </button>
              <button
                type="button"
                onClick={() => fillDemo('editor@fulbariasangbad.com')}
                className="px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 hover:border-red-700 text-stone-700 dark:text-stone-300 text-left"
              >
                সম্পাদক (Editor)
              </button>
              <button
                type="button"
                onClick={() => fillDemo('reporter@fulbariasangbad.com')}
                className="px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 hover:border-red-700 text-stone-700 dark:text-stone-300 text-left"
              >
                প্রতিনিধি (Reporter)
              </button>
              <button
                type="button"
                onClick={() => fillDemo('reader@fulbariasangbad.com')}
                className="px-2.5 py-1.5 border border-stone-300 dark:border-stone-700 hover:border-red-700 text-stone-700 dark:text-stone-300 text-left"
              >
                সাধারণ পাঠক
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
