const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(input: string | number, enabled = true): string {
  const str = String(input);
  if (!enabled) return str;
  return str.replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function toEnglishDigits(input: string | number): string {
  return String(input).replace(/[০-৯]/g, (ch) => {
    const idx = BN_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

const BN_DAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

const EN_MONTHS_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const BN_MONTHS = [
  { name: 'বৈশাখ', days: 31, startM: 4, startD: 14 },
  { name: 'জ্যৈষ্ঠ', days: 31, startM: 5, startD: 15 },
  { name: 'আষাঢ়', days: 31, startM: 6, startD: 15 },
  { name: 'শ্রাবণ', days: 31, startM: 7, startD: 16 },
  { name: 'ভাদ্র', days: 31, startM: 8, startD: 16 },
  { name: 'আশ্বিন', days: 30, startM: 9, startD: 16 },
  { name: 'কার্তিক', days: 30, startM: 10, startD: 16 },
  { name: 'অগ্রহায়ণ', days: 30, startM: 11, startD: 16 },
  { name: 'পৌষ', days: 30, startM: 12, startD: 16 },
  { name: 'মাঘ', days: 30, startM: 1, startD: 15 },
  { name: 'ফাল্গুন', days: 30, startM: 2, startD: 14 },
  { name: 'চৈত্র', days: 30, startM: 3, startD: 15 },
];

export function parseServerDate(dateInput: Date | string): Date {
  if (dateInput instanceof Date) return dateInput;
  const raw = String(dateInput).trim();
  if (!raw) return new Date(NaN);
  // SQLite datetime('now') produces 'YYYY-MM-DD HH:MM:SS' in UTC without 'Z'
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)) {
    return new Date(`${raw.replace(' ', 'T')}Z`);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(raw)) {
    return new Date(`${raw}Z`);
  }
  return new Date(raw);
}

function getDhakaParts(date: Date) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute);
  const weekdayDate = new Date(Date.UTC(year, month - 1, day));
  const dayOfWeek = weekdayDate.getUTCDay();
  return { year, month, day, hour, minute, dayOfWeek };
}

export function getBanglaCalendarDate(dateInput: Date | string = new Date(), useBnDigits = true): string {
  const date = parseServerDate(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  const { year, month, day, dayOfWeek } = getDhakaParts(date);
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

  // Revised Bangla Academy calendar anchored to April 14 (1 Boishakh)
  let bnYear = year - 593;
  const boishakhStart = Date.UTC(year, 3, 14);
  const currentUtc = Date.UTC(year, month - 1, day);
  let diffDays = Math.floor((currentUtc - boishakhStart) / 86400000);
  if (diffDays < 0) {
    bnYear -= 1;
    const prevBoishakh = Date.UTC(year - 1, 3, 14);
    diffDays = Math.floor((currentUtc - prevBoishakh) / 86400000);
  }

  // Month lengths in revised Bangladeshi calendar:
  const monthLengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, isLeap ? 30 : 29, 30];
  let mIdx = 0;
  let rem = diffDays;
  while (mIdx < 11 && rem >= monthLengths[mIdx]) {
    rem -= monthLengths[mIdx];
    mIdx++;
  }
  const bnDay = rem + 1;
  const bnMonthName = BN_MONTHS[mIdx]?.name ?? 'অগ্রহায়ণ';
  const dayName = BN_DAYS[dayOfWeek] ?? '';

  return `${dayName}, ${toBanglaDigits(bnDay, useBnDigits)} ${bnMonthName} ${toBanglaDigits(bnYear, useBnDigits)}`;
}

export function getEnglishDateInBangla(dateInput: Date | string = new Date(), useBnDigits = true): string {
  const date = parseServerDate(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  const { year, month, day } = getDhakaParts(date);
  const monthName = EN_MONTHS_BN[month - 1] ?? '';
  return `${toBanglaDigits(day, useBnDigits)} ${monthName} ${toBanglaDigits(year, useBnDigits)}`;
}

export function formatDhakaDateTime(iso: string | null | undefined, useBnDigits = true): string {
  if (!iso) return '';
  const date = parseServerDate(iso);
  if (Number.isNaN(date.getTime())) return '';
  const { year, month, day, hour, minute } = getDhakaParts(date);
  const period = hour < 5 ? 'রাত' : hour < 12 ? 'সকাল' : hour < 15 ? 'দুপুর' : hour < 18 ? 'বিকেল' : hour < 20 ? 'সন্ধ্যা' : 'রাত';
  const h12 = hour % 12 || 12;
  const mm = String(minute).padStart(2, '0');
  const monthName = EN_MONTHS_BN[month - 1] ?? '';
  return `${toBanglaDigits(day, useBnDigits)} ${monthName} ${toBanglaDigits(year, useBnDigits)}, ${period} ${toBanglaDigits(h12, useBnDigits)}:${toBanglaDigits(mm, useBnDigits)}`;
}

export function formatRelativeBangla(iso: string | null | undefined, useBnDigits = true): string {
  if (!iso) return '';
  const ts = parseServerDate(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'এইমাত্র';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${toBanglaDigits(diffMin, useBnDigits)} মিনিট আগে`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${toBanglaDigits(diffHr, useBnDigits)} ঘণ্টা আগে`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${toBanglaDigits(diffDays, useBnDigits)} দিন আগে`;
  return getEnglishDateInBangla(iso, useBnDigits);
}

export function extractArticleReadableText(input: {
  headline?: string | null;
  subheadline?: string | null;
  summary?: string | null;
  body_text?: string | null;
  blocks?: Array<{
    content?: string;
    items?: string[];
    caption?: string;
    rows?: string[][];
    relatedTitle?: string;
  }>;
}): string {
  const parts: string[] = [];
  if (input.headline) parts.push(input.headline);
  if (input.subheadline) parts.push(input.subheadline);
  if (input.summary) parts.push(input.summary);
  if (input.blocks && input.blocks.length > 0) {
    for (const b of input.blocks) {
      if (b.content) parts.push(b.content);
      if (b.items?.length) parts.push(b.items.join(' '));
      if (b.caption) parts.push(b.caption);
      if (b.relatedTitle) parts.push(b.relatedTitle);
      if (b.rows?.length) {
        parts.push(b.rows.map((r) => r.join(' ')).join(' '));
      }
    }
  } else if (input.body_text) {
    parts.push(input.body_text);
  }
  return parts.join(' ').trim();
}

export function calculateReadingTimeSec(input: Parameters<typeof extractArticleReadableText>[0]): number {
  const text = extractArticleReadableText(input);
  const words = text.split(/\s+/).filter(Boolean).length;
  // Standard Bengali editorial reading speed ~160 words per minute
  return Math.max(30, Math.round((words / 160) * 60));
}

export function getReadingMinutes(sec: number | null | undefined): number {
  const safeSec = Math.max(30, Number(sec || 60));
  return Math.max(1, Math.round(safeSec / 60));
}

export function slugifyText(text: string): string {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[^\u0980-\u09FFa-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || `news-${Date.now()}`;
}
