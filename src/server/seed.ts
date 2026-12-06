import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { db } from './db.ts';
import { calculateReadingTimeSec } from '../utils/bangla.ts';
import type { PermissionCode, RoleName } from '../types/news.ts';

const IMG = {
  bridge: '/src/assets/images/hero_fulbaria_bridge_1796314107173.jpg',
  agri: '/src/assets/images/news_mymensingh_agriculture_1796314107865.jpg',
  dhaka: '/src/assets/images/news_dhaka_metro_economy_1796314107877.jpg',
  edu: '/src/assets/images/news_education_campus_1796314108267.jpg',
  cricket: '/src/assets/images/news_sports_cricket_1796314109290.jpg',
  health: '/src/assets/images/news_health_clinic_1796314109669.jpg',
};

const ALL_PERMISSIONS: { code: PermissionCode; desc: string }[] = [
  { code: 'create_article', desc: 'নতুন সংবাদ তৈরি ও খসড়া সংরক্ষণ' },
  { code: 'edit_article', desc: 'সংবাদ সম্পাদনা ও সংশোধন' },
  { code: 'publish_article', desc: 'সংবাদ প্রকাশ ও সময়সূচি নির্ধারণ' },
  { code: 'delete_article', desc: 'সংবাদ ট্র্যাশ বা অপসারণ' },
  { code: 'manage_users', desc: 'ব্যবহারকারী ও ভূমিকা ব্যবস্থাপনা' },
  { code: 'manage_comments', desc: 'মন্তব্য অনুমোদন ও মডারেশন' },
  { code: 'manage_categories', desc: 'ক্যাটাগরি ও মেনু ব্যবস্থাপনা' },
  { code: 'manage_media', desc: 'মিডিয়া লাইব্রেরি ও ছবি নিয়ন্ত্রণ' },
  { code: 'manage_ads', desc: 'বিজ্ঞাপন ও ক্যাম্পেইন ব্যবস্থাপনা' },
  { code: 'manage_seo', desc: 'এসইও মেটা ও সাইটম্যাপ ব্যবস্থাপনা' },
  { code: 'view_analytics', desc: 'পাঠক বিশ্লেষণ ও প্রতিবেদন দেখা' },
  { code: 'manage_settings', desc: 'সাইট সেটিংস ও ফিচার ফ্ল্যাগ' },
];

const ROLE_MATRIX: Record<RoleName, PermissionCode[]> = {
  'Super Admin': ALL_PERMISSIONS.map((p) => p.code),
  Admin: [
    'create_article',
    'edit_article',
    'publish_article',
    'delete_article',
    'manage_users',
    'manage_comments',
    'manage_categories',
    'manage_media',
    'manage_ads',
    'manage_seo',
    'view_analytics',
    'manage_settings',
  ],
  Editor: [
    'create_article',
    'edit_article',
    'publish_article',
    'delete_article',
    'manage_comments',
    'manage_categories',
    'manage_media',
    'manage_seo',
    'view_analytics',
  ],
  Reporter: ['create_article', 'edit_article', 'manage_media'],
  Photojournalist: ['create_article', 'manage_media'],
  Moderator: ['manage_comments', 'view_analytics'],
  'SEO Manager': ['edit_article', 'manage_seo', 'view_analytics'],
  'Advertisement Manager': ['manage_ads', 'view_analytics'],
  User: [],
};

function syncAllArticleReadingTimes() {
  const rows = db
    .prepare('SELECT id, headline, subheadline, summary, blocks_json, body_text, reading_time_sec FROM articles')
    .all() as {
    id: string;
    headline: string;
    subheadline: string | null;
    summary: string | null;
    blocks_json: string;
    body_text: string;
    reading_time_sec: number;
  }[];
  const upd = db.prepare('UPDATE articles SET reading_time_sec = ? WHERE id = ?');
  for (const r of rows) {
    let blocks: Array<{ content?: string; items?: string[]; caption?: string; rows?: string[][]; relatedTitle?: string }> = [];
    try {
      blocks = JSON.parse(r.blocks_json || '[]');
    } catch {
      blocks = [];
    }
    const exactSec = calculateReadingTimeSec({
      headline: r.headline,
      subheadline: r.subheadline,
      summary: r.summary,
      body_text: r.body_text,
      blocks,
    });
    if (r.reading_time_sec !== exactSec) {
      upd.run(exactSec, r.id);
    }
  }
}

function ensureSeededUserRoles() {
  const defaultRoleMap: Record<string, RoleName> = {
    'user-superadmin': 'Super Admin',
    'user-editor': 'Editor',
    'user-reporter': 'Reporter',
    'user-reader': 'User',
  };
  const roleRowStmt = db.prepare('SELECT id FROM roles WHERE name = ?');
  const validRoleStmt = db.prepare(
    'SELECT COUNT(*) as c FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ?'
  );
  const delInvalidStmt = db.prepare(
    'DELETE FROM user_roles WHERE user_id = ? AND role_id NOT IN (SELECT id FROM roles)'
  );
  const insUserRoleStmt = db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)');

  for (const [userId, roleName] of Object.entries(defaultRoleMap)) {
    const userExists = db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId);
    if (!userExists) continue;
    delInvalidStmt.run(userId);
    const validCount = validRoleStmt.get(userId) as { c: number };
    if (validCount.c === 0) {
      const roleRow = roleRowStmt.get(roleName) as { id: string } | undefined;
      if (roleRow) {
        insUserRoleStmt.run(userId, roleRow.id);
      }
    }
  }
}

function ensureSeededSuperAdminAddress() {
  db.prepare(
    "UPDATE users SET address = ? WHERE id = 'user-superadmin' AND (address IS NULL OR TRIM(address) = '')"
  ).run('ফুলবাড়ীয়া, ময়মনসিংহ');
}

const DEFAULT_SETTINGS_MAP: Record<string, string> = {
  site_title: 'দৈনিক ফুলবাড়ীয়া সংবাদ',
  site_tagline: 'সত্যের সন্ধানে, ফুলবাড়ীয়া ও বাংলার কণ্ঠস্বর',
  site_description: 'ফুলবাড়ীয়া, ময়মনসিংহ ও বাংলাদেশের সর্বশেষ নির্ভরযোগ্য বাংলা ডিজিটাল সংবাদপত্র।',
  site_logo: '',
  header_logo_text: 'ফু',
  show_header_logo: 'true',
  show_header_title: 'true',
  show_header_tagline: 'true',
  header_location_text: 'ময়মনসিংহ · ফুলবাড়ীয়া',
  breaking_badge_text: 'ব্রেকিং',
  home_nav_label: 'প্রচ্ছদ',
  latest_nav_label: 'সর্বশেষ',
  show_footer_logo: 'true',
  show_footer_title: 'true',
  footer_categories_heading: 'সংবাদ বিভাগ',
  footer_links_heading: 'নীতিমালা ও সেবা',
  footer_copyright_text: '© ২০২৬ দৈনিক ফুলবাড়ীয়া সংবাদ। সর্বস্বত্ব সংরক্ষিত।',
  footer_publisher_prefix: 'সম্পাদক ও প্রকাশক:',
  footer_publisher_name: 'শুভ মাহমুদুল হাসান চৌধুরী',
  footer_publisher_address: 'ফুলবাড়ীয়া, ময়মনসিংহ',
  contact_email: 'newsroom@fulbariasangbad.com',
  contact_phone: '+৮৮০ ১৭১১-০০০১০১',
  office_address: 'কলেজ রোড, ফুলবাড়ীয়া, ময়মনসিংহ-২২১৬',
  use_bengali_numerals: 'true',
  maintenance_mode: 'false',
  default_dark_mode: 'false',
  enable_comments: 'true',
  enable_reactions: 'true',
  enable_newsletter: 'true',
  enable_push: 'true',
  enable_ads: 'true',
  enable_ai: 'true',
  enable_registration: 'true',
  facebook_url: 'https://facebook.com',
  youtube_url: 'https://youtube.com',
  x_url: 'https://x.com',
  staff_guideline_title: 'দৈনিক ফুলবাড়ীয়া সংবাদ — সংবাদকর্মী ও সম্পাদকীয় নির্দেশিকা',
  staff_guideline:
    '১. সত্যনিষ্ঠা ও তথ্য যাচাই: যেকোনো প্রতিবেদন তৈরি ও জমা দেওয়ার আগে অন্তত দুটি নির্ভরযোগ্য সূত্র থেকে তথ্য নিশ্চিত করুন। গুজব, যাচাইহীন সামাজিক যোগাযোগমাধ্যমের দাবি বা অসমর্থিত তথ্য সরাসরি প্রকাশ করা যাবে না।\n\n' +
    '২. প্রমিত বাংলা ও নির্ভুল শিরোনাম: শিরোনাম হবে স্পষ্ট, সংক্ষিপ্ত ও তথ্যনির্ভর (বিভ্রান্তিকর বা অতিরঞ্জিত শিরোনাম পরিহার করুন)। বানান, যতিচিহ্ন, ব্যক্তির পদবি ও স্থানের নাম নির্ভুলভাবে লিখুন।\n\n' +
    '৩. ছবি ও ক্রেডিট নীতিমালা: প্রতিটি ছবির সঙ্গে প্রাসঙ্গিক ক্যাপশন, Alt Text এবং সঠিক ফটো ক্রেডিট যুক্ত করুন। পুরোনো বা অপ্রাসঙ্গিক ছবি সাম্প্রতিক সংবাদের সাথে ব্যবহার করবেন না।\n\n' +
    '৪. প্রোফাইল ও যোগাযোগ স্বচ্ছতা: আপনার ড্যাশবোর্ড প্রোফাইলে প্রকৃত নাম, প্রোফাইল ছবি ও অনুমোদিত যোগাযোগ মাধ্যম (ফোন/হোয়াটসঅ্যাপ/ফেসবুক) হালনাগাদ রাখুন, যাতে পাঠক ও বার্তাকক্ষ সহজে যোগাযোগ করতে পারেন।\n\n' +
    '৫. সময়ানুবর্তিতা ও সংশোধনী: নির্ধারিত সময়ের মধ্যে প্রতিবেদন জমা দিন। প্রকাশিত সংবাদে কোনো অনিচ্ছাকৃত ভুল নজরে এলে তাৎক্ষণিকভাবে সম্পাদককে অবহিত করে স্বচ্ছ সংশোধনী নোট যুক্ত করুন এবং পাঠকের গোপনীয়তা ও শালীনতার প্রতি শ্রদ্ধাশীল থাকুন।',
};

function ensureDefaultSettings() {
  const ins = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS_MAP)) {
    ins.run(k, v);
  }
}

export function seedDatabaseIfEmpty() {
  const existing = db.prepare('SELECT COUNT(*) as c FROM roles').get() as { c: number };
  if (existing.c > 0) {
    ensureSeededUserRoles();
    ensureSeededSuperAdminAddress();
    ensureDefaultSettings();
    syncAllArticleReadingTimes();
    return;
  }

  // 1. Seed Permissions & Roles
  const insPerm = db.prepare('INSERT INTO permissions (id, code, description) VALUES (?, ?, ?)');
  const permIdMap = new Map<PermissionCode, string>();
  for (const p of ALL_PERMISSIONS) {
    const id = crypto.randomUUID();
    permIdMap.set(p.code, id);
    insPerm.run(id, p.code, p.desc);
  }

  const insRole = db.prepare('INSERT INTO roles (id, name, description) VALUES (?, ?, ?)');
  const insRolePerm = db.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
  const roleIdMap = new Map<RoleName, string>();
  for (const [roleName, perms] of Object.entries(ROLE_MATRIX) as [RoleName, PermissionCode[]][]) {
    const rid = crypto.randomUUID();
    roleIdMap.set(roleName, rid);
    insRole.run(rid, roleName, `${roleName} ভূমিকা`);
    for (const code of perms) {
      const pid = permIdMap.get(code);
      if (pid) insRolePerm.run(rid, pid);
    }
  }

  // 2. Seed Fictional Staff & Reader Users
  const demoPasswordHash = bcrypt.hashSync('Fulbaria@2026', 10);
  const usersData = [
    {
      id: 'user-superadmin',
      name: 'মাহমুদুল হাসান চৌধুরী',
      email: 'admin@fulbariasangbad.com',
      phone: '01711-000101',
      address: 'ফুলবাড়ীয়া, ময়মনসিংহ',
      bio: 'প্রধান সম্পাদক ও প্রকাশক, দৈনিক ফুলবাড়ীয়া সংবাদ।',
      role: 'Super Admin' as RoleName,
    },
    {
      id: 'user-editor',
      name: 'ফারহানা ইয়াসমিন',
      email: 'editor@fulbariasangbad.com',
      phone: '01711-000102',
      address: 'ময়মনসিংহ সদর',
      bio: 'বার্তা সম্পাদক, ময়মনসিংহ বিভাগীয় ডেস্ক।',
      role: 'Editor' as RoleName,
    },
    {
      id: 'user-reporter',
      name: 'রাশেদুল ইসলাম',
      email: 'reporter@fulbariasangbad.com',
      phone: '01711-000103',
      address: 'ফুলবাড়ীয়া, ময়মনসিংহ',
      bio: 'ফুলবাড়ীয়া উপজেলা প্রতিনিধি, দৈনিক ফুলবাড়ীয়া সংবাদ।',
      role: 'Reporter' as RoleName,
    },
    {
      id: 'user-reader',
      name: 'তানভীর আহমেদ',
      email: 'reader@fulbariasangbad.com',
      phone: '01811-000104',
      address: 'ফুলবাড়ীয়া, ময়মনসিংহ',
      bio: 'নিয়মিত পাঠক ও নাগরিক লেখক, ফুলবাড়ীয়া।',
      role: 'User' as RoleName,
    },
  ];

  const insUser = db.prepare(
    'INSERT INTO users (id, name, email, phone, address, password_hash, bio, email_verified) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
  );
  const insUserRole = db.prepare('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)');
  for (const u of usersData) {
    insUser.run(u.id, u.name, u.email, u.phone, u.address, demoPasswordHash, u.bio);
    const rid = roleIdMap.get(u.role);
    if (rid) insUserRole.run(u.id, rid);
  }

  // 3. Seed Authors
  const authorsData = [
    {
      id: 'author-mahmudul',
      user_id: 'user-superadmin',
      name: 'মাহমুদুল হাসান চৌধুরী',
      designation: 'প্রধান সম্পাদক',
      bio: 'দুই দশক ধরে ময়মনসিংহ অঞ্চলের গ্রামীণ উন্নয়ন, শিক্ষা ও নাগরিক সাংবাদিকতায় যুক্ত।',
      location: 'ফুলবাড়ীয়া, ময়মনসিংহ',
      email: 'admin@fulbariasangbad.com',
    },
    {
      id: 'author-farhana',
      user_id: 'user-editor',
      name: 'ফারহানা ইয়াসমিন',
      designation: 'জ্যেষ্ঠ বার্তা সম্পাদক',
      bio: 'জাতীয় রাজনীতি, অর্থনীতি ও জননীতি বিষয়ে বিশ্লেষণধর্মী প্রতিবেদন লেখেন।',
      location: 'ময়মনসিংহ সদর',
      email: 'editor@fulbariasangbad.com',
    },
    {
      id: 'author-rashedul',
      user_id: 'user-reporter',
      name: 'রাশেদুল ইসলাম',
      designation: 'ফুলবাড়ীয়া প্রতিনিধি',
      bio: 'ফুলবাড়ীয়ার ১৩টি ইউনিয়ন ও পৌরসভার স্থানীয় সংবাদ ও কৃষি অর্থনীতি কভার করেন।',
      location: 'ফুলবাড়ীয়া, ময়মনসিংহ',
      email: 'reporter@fulbariasangbad.com',
    },
    {
      id: 'author-sadia',
      user_id: null,
      name: 'সাদিয়া আফরিন',
      designation: 'স্বাস্থ্য ও শিক্ষা প্রতিবেদক',
      bio: 'গ্রামীণ স্বাস্থ্যসেবা, বিদ্যালয় অবকাঠামো ও উচ্চশিক্ষা নিয়ে নিয়মিত প্রতিবেদন করেন।',
      location: 'ঢাকা',
      email: 'sadia@fulbariasangbad.com',
    },
    {
      id: 'author-kamrul',
      user_id: null,
      name: 'কামরুল হুদা',
      designation: 'ক্রীড়া ও প্রযুক্তি ডেস্ক',
      bio: 'দেশীয় ক্রিকেট, জেলা ক্রীড়া ও ডিজিটাল উদ্ভাবন নিয়ে লেখেন।',
      location: 'ঢাকা',
      email: 'kamrul@fulbariasangbad.com',
    },
  ];
  const insAuthor = db.prepare(
    'INSERT INTO authors (id, user_id, name, designation, bio, location, email) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const a of authorsData) {
    insAuthor.run(a.id, a.user_id, a.name, a.designation, a.bio, a.location, a.email);
  }

  // 4. Seed Categories (matching prompt routes)
  const categoriesData = [
    { id: 'cat-national', bn: 'জাতীয়', en: 'National', slug: 'national', order: 1, nav: 1 },
    { id: 'cat-politics', bn: 'রাজনীতি', en: 'Politics', slug: 'politics', order: 2, nav: 1 },
    { id: 'cat-bangladesh', bn: 'বাংলাদেশ', en: 'Bangladesh', slug: 'bangladesh', order: 3, nav: 1 },
    { id: 'cat-fulbaria', bn: 'ফুলবাড়ীয়া', en: 'Fulbaria', slug: 'fulbaria', order: 4, nav: 1 },
    { id: 'cat-mymensingh', bn: 'ময়মনসিংহ', en: 'Mymensingh', slug: 'mymensingh', order: 5, nav: 1 },
    { id: 'cat-dhaka', bn: 'ঢাকা', en: 'Dhaka', slug: 'dhaka', order: 6, nav: 0 },
    { id: 'cat-country', bn: 'সারাদেশ', en: 'Country', slug: 'country', order: 7, nav: 0 },
    { id: 'cat-international', bn: 'আন্তর্জাতিক', en: 'International', slug: 'international', order: 8, nav: 1 },
    { id: 'cat-business', bn: 'বাণিজ্য', en: 'Business', slug: 'business', order: 9, nav: 0 },
    { id: 'cat-economy', bn: 'অর্থনীতি', en: 'Economy', slug: 'economy', order: 10, nav: 1 },
    { id: 'cat-education', bn: 'শিক্ষা', en: 'Education', slug: 'education', order: 11, nav: 1 },
    { id: 'cat-health', bn: 'স্বাস্থ্য', en: 'Health', slug: 'health', order: 12, nav: 1 },
    { id: 'cat-technology', bn: 'প্রযুক্তি', en: 'Technology', slug: 'technology', order: 13, nav: 1 },
    { id: 'cat-science', bn: 'বিজ্ঞান', en: 'Science', slug: 'science', order: 14, nav: 0 },
    { id: 'cat-sports', bn: 'খেলা', en: 'Sports', slug: 'sports', order: 15, nav: 1 },
    { id: 'cat-entertainment', bn: 'বিনোদন', en: 'Entertainment', slug: 'entertainment', order: 16, nav: 1 },
    { id: 'cat-lifestyle', bn: 'জীবনযাপন', en: 'Lifestyle', slug: 'lifestyle', order: 17, nav: 0 },
    { id: 'cat-religion', bn: 'ধর্ম', en: 'Religion', slug: 'religion', order: 18, nav: 0 },
    { id: 'cat-opinion', bn: 'মতামত', en: 'Opinion', slug: 'opinion', order: 19, nav: 1 },
    { id: 'cat-features', bn: 'ফিচার', en: 'Features', slug: 'features', order: 20, nav: 0 },
    { id: 'cat-special', bn: 'বিশেষ প্রতিবেদন', en: 'Special Report', slug: 'special-report', order: 21, nav: 0 },
  ];
  const insCat = db.prepare(
    'INSERT INTO categories (id, name_bn, name_en, slug, sort_order, is_in_nav, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)'
  );
  for (const c of categoriesData) {
    insCat.run(c.id, c.bn, c.en, c.slug, c.order, c.nav);
  }

  // 5. Seed Tags
  const tagsData = [
    { id: 'tag-fulbaria', name: 'ফুলবাড়ীয়া', slug: 'fulbaria' },
    { id: 'tag-mymensingh', name: 'ময়মনসিংহ', slug: 'mymensingh' },
    { id: 'tag-agriculture', name: 'কৃষি উন্নয়ন', slug: 'agriculture' },
    { id: 'tag-education', name: 'শিক্ষা ব্যবস্থা', slug: 'education' },
    { id: 'tag-bridge', name: 'যোগাযোগ অবকাঠামো', slug: 'infrastructure' },
    { id: 'tag-cricket', name: 'বাংলাদেশ ক্রিকেট', slug: 'cricket' },
    { id: 'tag-digital', name: 'স্মার্ট সেবা', slug: 'digital-service' },
    { id: 'tag-health', name: 'কমিউনিটি স্বাস্থ্য', slug: 'community-health' },
  ];
  const insTag = db.prepare('INSERT INTO tags (id, name, slug) VALUES (?, ?, ?)');
  for (const t of tagsData) insTag.run(t.id, t.name, t.slug);

  // 6. Seed Media Library for the 6 editorial photographs
  const mediaSeed = [
    {
      id: 'media-1',
      filename: 'fulbaria-kharija-bridge.jpg',
      url: IMG.bridge,
      folder: 'fulbaria',
      mime: 'image/jpeg',
      size: 248000,
      alt: 'ফুলবাড়ীয়ার খিরু নদীর ওপর নবনির্মিত কংক্রিট সেতু ও সকালের যাতায়াত',
      caption: 'খিরু নদীর ওপর নির্মিত সেতু দিয়ে সকালে যাতায়াত করছেন ফুলবাড়ীয়ার স্থানীয় বাসিন্দারা।',
      credit: 'রাশেদুল ইসলাম / দৈনিক ফুলবাড়ীয়া সংবাদ',
    },
    {
      id: 'media-2',
      filename: 'mymensingh-golden-paddy.jpg',
      url: IMG.agri,
      folder: 'agriculture',
      mime: 'image/jpeg',
      size: 262000,
      alt: 'ময়মনসিংহ ও ফুলবাড়ীয়ার ফসলের মাঠে সোনালি আমন ধান কাটার দৃশ্য',
      caption: 'আছিম পাটুলী ও বালিয়ান ইউনিয়নের মাঠে চলছে সোনালি ধান কাটার উৎসব।',
      credit: 'ফাইল ছবি / দৈনিক ফুলবাড়ীয়া সংবাদ',
    },
    {
      id: 'media-3',
      filename: 'dhaka-metro-business.jpg',
      url: IMG.dhaka,
      folder: 'economy',
      mime: 'image/jpeg',
      size: 285000,
      alt: 'সন্ধ্যায় ঢাকার আধুনিক মেট্রোরেল ও বাণিজ্যিক এলাকার আলোকিত দৃশ্য',
      caption: 'নগর গণপরিবহন ও বাণিজ্যিক করিডোর ঘিরে বাড়ছে নতুন বিনিয়োগ ও কর্মসংস্থান।',
      credit: 'স্টাফ ফটোসাংবাদিক / দৈনিক ফুলবাড়ীয়া সংবাদ',
    },
    {
      id: 'media-4',
      filename: 'campus-students-morning.jpg',
      url: IMG.edu,
      folder: 'education',
      mime: 'image/jpeg',
      size: 240000,
      alt: 'কলেজ প্রাঙ্গণে সকালের রোদে শিক্ষার্থীদের পদচারণা',
      caption: 'নতুন শিক্ষাবর্ষে বিজ্ঞান ও কারিগরি শিক্ষায় শিক্ষার্থীদের আগ্রহ উল্লেখযোগ্য হারে বেড়েছে।',
      credit: 'সাদিয়া আফরিন / দৈনিক ফুলবাড়ীয়া সংবাদ',
    },
    {
      id: 'media-5',
      filename: 'bangladesh-cricket-match.jpg',
      url: IMG.cricket,
      folder: 'sports',
      mime: 'image/jpeg',
      size: 294000,
      alt: 'আন্তর্জাতিক ক্রিকেট ম্যাচে ব্যাটারের শট ও গ্যালারিতে দর্শকদের উল্লাস',
      caption: 'হোম সিরিজে দুর্দান্ত ব্যাটিং প্রদর্শনে দলকে শক্ত অবস্থানে নিয়ে যাচ্ছেন টাইগার ব্যাটার।',
      credit: 'ক্রীড়া ডেস্ক / দৈনিক ফুলবাড়ীয়া সংবাদ',
    },
    {
      id: 'media-6',
      filename: 'rural-community-clinic.jpg',
      url: IMG.health,
      folder: 'health',
      mime: 'image/jpeg',
      size: 230000,
      alt: 'উপজেলা স্বাস্থ্য কমপ্লেক্সে রোগীর সাথে চিকিৎসকের আন্তরিক পরামর্শ',
      caption: 'ফুলবাড়ীয়া উপজেলা ও ইউনিয়ন পর্যায়ের স্বাস্থ্যকেন্দ্রে বাড়ানো হয়েছে মাতৃ ও শিশুসেবা।',
      credit: 'রাশেদুল ইসলাম / দৈনিক ফুলবাড়ীয়া সংবাদ',
    },
  ];
  const insMedia = db.prepare(
    'INSERT INTO media (id, filename, url, folder, mime_type, size_bytes, alt_text, caption, credit, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const m of mediaSeed) {
    insMedia.run(m.id, m.filename, m.url, m.folder, m.mime, m.size, m.alt, m.caption, m.credit, 'user-superadmin');
  }

  // 7. Seed Rich Articles
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

  const articlesSeed = [
    {
      id: 'art-1',
      headline: 'খিরু নদীর ওপর নতুন সেতু চালু: ফুলবাড়ীয়ার ছয় ইউনিয়নের যাতায়াতে যুগান্তকারী পরিবর্তন',
      subheadline: 'কৃষিপণ্য পরিবহন ও শিক্ষার্থীদের যাতায়াতে সময় কমেছে প্রায় চল্লিশ মিনিট; স্থানীয় অর্থনীতিতে নতুন গতির প্রত্যাশা',
      slug: 'khiru-river-new-bridge-transforms-fulbaria-commute',
      summary: 'ময়মনসিংহের ফুলবাড়ীয়া উপজেলায় খিরু নদীর ওপর নবনির্মিত পাকা সেতুটি আনুষ্ঠানিকভাবে যান চলাচলের জন্য খুলে দেওয়া হয়েছে। এর ফলে দেওখোলা, কুশমাইল ও পুটিজানাসহ ছয়টি ইউনিয়নের মানুষের দীর্ঘদিনের দুর্ভোগ লাঘব হলো।',
      featured_image: IMG.bridge,
      image_alt: 'ফুলবাড়ীয়ার খিরু নদীর ওপর নবনির্মিত কংক্রিট সেতুতে রিকশা ও পথচারীদের যাতায়াত',
      image_caption: 'খিরু নদীর ওপর নবনির্মিত সেতু দিয়ে সকাল থেকেই স্বাচ্ছন্দ্যে চলাচল করছেন ফুলবাড়ীয়ার বাসিন্দারা।',
      image_credit: 'রাশেদুল ইসলাম / দৈনিক ফুলবাড়ীয়া সংবাদ',
      category_id: 'cat-fulbaria',
      subcategory: 'পৌরসভা ও ইউনিয়ন',
      location_tag: 'ফুলবাড়ীয়া উপজেলা, ময়মনসিংহ',
      author_id: 'author-rashedul',
      status: 'published',
      is_featured: 1,
      is_editors_choice: 1,
      is_breaking: 1,
      views: 14820,
      unique_views: 11240,
      shares: 412,
      published_at: hoursAgo(1.5),
      tags: ['tag-fulbaria', 'tag-mymensingh', 'tag-bridge'],
      blocks: [
        { id: 'b1', type: 'paragraph', content: 'ময়মনসিংহের ফুলবাড়ীয়া উপজেলার দীর্ঘ প্রতীক্ষিত খিরু নদীর সেতুটি আজ সকাল থেকে সর্বসাধারণের চলাচলের জন্য পুরোপুরি খুলে দেওয়া হয়েছে। প্রায় ১৮০ মিটার দীর্ঘ এই কংক্রিট সেতুটি নির্মিত হওয়ায় উপজেলার পূর্ব ও পশ্চিম প্রান্তের ছয়টি ইউনিয়নের সঙ্গে পৌর সদরের সরাসরি সড়ক যোগাযোগ স্থাপিত হলো।' },
        { id: 'b2', type: 'heading', level: 2, content: 'কৃষি ও শিক্ষায় সরাসরি সুফল' },
        { id: 'b3', type: 'paragraph', content: 'এতদিন বর্ষা মৌসুমে খেয়া নৌকা ও বাঁশের সাঁকোর ওপর নির্ভর করতে হতো কুশমাইল, বালিয়ান ও দেওখোলা ইউনিয়নের হাজারো মানুষকে। এতে স্থানীয় সবজি, আনারস ও ধান বাজারে নিতে বাড়তি ভাড়া ও সময় লাগত। নতুন সেতু চালু হওয়ায় ভোরের মধ্যেই উৎপাদিত ফসল ফুলবাড়ীয়া ও ময়মনসিংহ সদর বাজারে পৌঁছে দিতে পারছেন কৃষকেরা।' },
        { id: 'b4', type: 'quote', content: 'আগে রোগী নিয়ে উপজেলা স্বাস্থ্য কমপ্লেক্সে যেতে এক ঘণ্টার বেশি সময় লাগত। এখন মাত্র পনেরো মিনিটেই আমরা পৌর শহরে পৌঁছাতে পারছি। — আজিজুল হক, কুশমাইল ইউনিয়ন।' },
        { id: 'b5', type: 'paragraph', content: 'উপজেলা প্রকৌশল কার্যালয় জানিয়েছে, সেতুর দুই প্রান্তের সংযোগ সড়কে সৌর সড়কবাতি এবং বর্ষায় নদীভাঙন রোধে ব্লক স্থাপনের কাজও শেষ হয়েছে। এতে রাতের বেলাতেও নিরাপদ যাতায়াত নিশ্চিত হবে।' },
      ],
    },
    {
      id: 'art-2',
      headline: 'ময়মনসিংহ অঞ্চলে আমনের বাম্পার ফলন, ন্যায্য দাম পেয়ে খুশি ফুলবাড়ীয়ার কৃষকেরা',
      subheadline: 'আবহাওয়া অনুকূলে থাকায় হেক্টরপ্রতি উৎপাদন বেড়েছে ১২ শতাংশ; সরকারি ক্রয়কেন্দ্রে সরাসরি ধান দিচ্ছেন চাষিরা',
      slug: 'mymensingh-bumper-aman-harvest-fulbaria-farmers-happy',
      summary: 'ময়মনসিংহ জেলার ফুলবাড়ীয়া, ত্রিশাল ও মুক্তাগাছায় এবার রোপা আমনের বাম্পার ফলন হয়েছে। আধুনিক জাতের বীজ ও সুষম সার ব্যবস্থাপনায় ফলন বাড়ায় গ্রামীণ অর্থনীতিতে চাঙা ভাব ফিরেছে।',
      featured_image: IMG.agri,
      image_alt: 'ময়মনসিংহের ফসলের মাঠে কৃষকেরা সোনালি ধান কাটছেন',
      image_caption: 'ফুলবাড়ীয়ার আছিম পাটুলী ইউনিয়নে পাকা আমন ধান কাটায় ব্যস্ত কৃষকেরা।',
      image_credit: 'ফাইল ছবি / দৈনিক ফুলবাড়ীয়া সংবাদ',
      category_id: 'cat-mymensingh',
      subcategory: 'কৃষি',
      location_tag: 'আছিম পাটুলী, ফুলবাড়ীয়া',
      author_id: 'author-rashedul',
      status: 'published',
      is_featured: 1,
      is_editors_choice: 0,
      is_breaking: 0,
      views: 9640,
      unique_views: 7810,
      shares: 238,
      published_at: hoursAgo(3),
      tags: ['tag-fulbaria', 'tag-mymensingh', 'tag-agriculture'],
      blocks: [
        { id: 'b1', type: 'paragraph', content: 'ময়মনসিংহ অঞ্চলের বিস্তীর্ণ ফসলের মাঠে এখন পাকা আমন ধানের সোনালি হাসি। ভোর থেকেই কাস্তে আর ঝুড়ি নিয়ে মাঠে নামছেন ফুলবাড়ীয়া উপজেলার তেরোটি ইউনিয়নের কৃষকেরা। কৃষি সম্প্রসারণ অধিদপ্তরের তথ্যমতে, এ বছর লক্ষ্যমাত্রার চেয়েও বেশি জমিতে উচ্চফলনশীল ধানের আবাদ হয়েছে।' },
        { id: 'b2', type: 'heading', level: 2, content: 'যান্ত্রিকীকরণে কমেছে শ্রমিক সংকট' },
        { id: 'b3', type: 'paragraph', content: 'উপজেলায় ভর্তুকি মূল্যে কম্বাইন হারভেস্টার সরবরাহ করায় ধান কাটা ও মাড়াইয়ের খরচ আগের তুলনায় প্রায় ত্রিশ শতাংশ কমেছে। ফলে কম সময়ে নিরাপদে ঘরে ফসল তুলতে পারছেন প্রান্তিক চাষিরা।' },
      ],
    },
    {
      id: 'art-3',
      headline: 'নগর গণপরিবহন ও ডিজিটাল বাণিজ্যে নতুন গতি: প্রবৃদ্ধির ধারায় দেশের সেবা খাত',
      subheadline: 'রাজধানী ঢাকা থেকে আঞ্চলিক শহরগুলোতে দ্রুত যোগাযোগ ব্যবস্থা সরবরাহ চেইনের ব্যয় কমাতে সহায়তা করছে',
      slug: 'urban-transit-digital-commerce-boosts-bangladesh-economy',
      summary: 'ঢাকার মেট্রোরেল ও উন্নত মহাসড়ক নেটওয়ার্কের প্রভাবে ব্যবসা-বাণিজ্য ও ক্ষুদ্র উদ্যোক্তাদের পণ্য পরিবহন সময় কমেছে। অর্থনীতিবিদেরা বলছেন, আঞ্চলিক পর্যায়ে লজিস্টিকস হাব গড়ে তুললে রপ্তানি ও অভ্যন্তরীণ বাণিজ্য আরও শক্তিশালী হবে।',
      featured_image: IMG.dhaka,
      image_alt: 'ঢাকার আধুনিক মেট্রোরেল ও বাণিজ্যিক সড়কের সন্ধ্যাকালীন দৃশ্য',
      image_caption: 'রাজধানীর মতিঝিল-ফার্মগেট করিডোরে গণপরিবহন ও বাণিজ্যিক কর্মচঞ্চলতা।',
      image_credit: 'স্টাফ ফটোসাংবাদিক',
      category_id: 'cat-economy',
      subcategory: 'বাণিজ্য ও বিনিয়োগ',
      location_tag: 'ঢাকা',
      author_id: 'author-farhana',
      status: 'published',
      is_featured: 1,
      is_editors_choice: 1,
      is_breaking: 0,
      views: 11250,
      unique_views: 8920,
      shares: 194,
      published_at: hoursAgo(4.5),
      tags: ['tag-digital', 'tag-bridge'],
      blocks: [
        { id: 'b1', type: 'paragraph', content: 'দেশের অভ্যন্তরীণ অর্থনীতিতে সাম্প্রতিক মাসগুলোতে সেবা ও লজিস্টিকস খাতে স্থিতিশীল প্রবৃদ্ধির ইঙ্গিত পাওয়া যাচ্ছে। রাজধানী ঢাকার গণপরিবহন ব্যবস্থার আধুনিকায়ন কর্মজীবী মানুষের দৈনিক কর্মঘণ্টা সাশ্রয়ে বড় ভূমিকা রাখছে।' },
        { id: 'b2', type: 'paragraph', content: 'বাংলাদেশ ব্যাংক ও বাণিজ্য মন্ত্রণালয়ের সাম্প্রতিক পরিসংখ্যান বলছে, জেলা পর্যায়ের ক্ষুদ্র ও মাঝারি উদ্যোক্তারা অনলাইন পেমেন্ট এবং কুরিয়ার নেটওয়ার্ক ব্যবহার করে সরাসরি ঢাকার ক্রেতাদের কাছে পণ্য পৌঁছে দিচ্ছেন।' },
      ],
    },
    {
      id: 'art-4',
      headline: 'মাধ্যমিক ও উচ্চমাধ্যমিকে বিজ্ঞান ও কারিগরি শিক্ষায় শিক্ষার্থীদের আগ্রহ বাড়ছে',
      subheadline: 'নতুন ল্যাবরেটরি ও ডিজিটাল ক্লাসরুম স্থাপনের ফলে মফস্বল এলাকার কলেজগুলোতেও বেড়েছে বিজ্ঞান বিভাগের আসন চাহিদা',
      slug: 'science-technical-education-enrollment-rising-bangladesh',
      summary: 'সারা দেশের পাশাপাশি ফুলবাড়ীয়া ও ময়মনসিংহ জেলার কলেজগুলোতে বিজ্ঞান, তথ্যপ্রযুক্তি ও কারিগরি শাখায় ভর্তিচ্ছু শিক্ষার্থীর সংখ্যা উল্লেখযোগ্যভাবে বেড়েছে।',
      featured_image: IMG.edu,
      image_alt: 'কলেজ ক্যাম্পাসে বই হাতে শিক্ষার্থীদের হাস্যোজ্জ্বল পদচারণা',
      image_caption: 'সকালের ক্লাস শুরুর আগে ক্যাম্পাসে শিক্ষার্থীরা।',
      image_credit: 'সাদিয়া আফরিন / দৈনিক ফুলবাড়ীয়া সংবাদ',
      category_id: 'cat-education',
      subcategory: 'উচ্চশিক্ষা',
      location_tag: 'ঢাকা ও ময়মনসিংহ',
      author_id: 'author-sadia',
      status: 'published',
      is_featured: 0,
      is_editors_choice: 1,
      is_breaking: 0,
      views: 8420,
      unique_views: 6810,
      shares: 165,
      published_at: hoursAgo(6),
      tags: ['tag-education', 'tag-digital'],
      blocks: [
        { id: 'b1', type: 'paragraph', content: 'গত তিন শিক্ষাবর্ষের তুলনায় চলতি বছরে উচ্চমাধ্যমিক ও ডিপ্লোমা পর্যায়ে বিজ্ঞান এবং তথ্যপ্রযুক্তি বিষয়ে শিক্ষার্থীদের ভর্তি প্রবণতা প্রায় ১৮ শতাংশ বৃদ্ধি পেয়েছে। বিশেষ করে মফস্বল ও উপজেলা সদরের কলেজগুলোতে ছাত্রীদের অংশগ্রহণ চোখে পড়ার মতো।' },
        { id: 'b2', type: 'paragraph', content: 'শিক্ষাবিদেরা মনে করছেন, কর্মমুখী দক্ষতা অর্জন এবং ফ্রিল্যান্সিং ও প্রকৌশল খাতে ক্যারিয়ার গড়ার সুযোগ বাড়ায় অভিভাবকেরাও এখন কারিগরি ও বিজ্ঞান শিক্ষাকে গুরুত্ব দিচ্ছেন।' },
      ],
    },
    {
      id: 'art-5',
      headline: 'হোম সিরিজে দাপুটে ব্যাটিংয়ে জয়ের সুবাস পাচ্ছে বাংলাদেশ, উজ্জ্বল তরুণ পেসাররাও',
      subheadline: 'মিরপুরের উইকেটে স্পিনের পাশাপাশি পেস আক্রমণেও ছিল ধার; দর্শকদের করতালিতে মুখরিত স্টেডিয়াম',
      slug: 'bangladesh-cricket-strong-batting-display-home-series',
      summary: 'হোম সিরিজের গুরুত্বপূর্ণ ম্যাচে বাংলাদেশের টপ ও মিডল অর্ডার ব্যাটারদের দায়িত্বশীল ইনিংসে বড় সংগ্রহ গড়েছে স্বাগতিকরা। গ্যালারিজুড়ে ছিল লাল-সবুজের উৎসবমুখর সমর্থন।',
      featured_image: IMG.cricket,
      image_alt: 'বাংলাদেশ ক্রিকেট দলের ব্যাটারের শক্তিশালী শট',
      image_caption: 'মিরপুর শের-ই-বাংলা স্টেডিয়ামে দুর্দান্ত শট খেলছেন বাংলাদেশের ব্যাটার।',
      image_credit: 'ক্রীড়া ডেস্ক',
      category_id: 'cat-sports',
      subcategory: 'ক্রিকেট',
      location_tag: 'মিরপুর, ঢাকা',
      author_id: 'author-kamrul',
      status: 'published',
      is_featured: 1,
      is_editors_choice: 0,
      is_breaking: 1,
      views: 16490,
      unique_views: 13200,
      shares: 520,
      published_at: hoursAgo(2),
      tags: ['tag-cricket'],
      blocks: [
        { id: 'b1', type: 'paragraph', content: 'মিরপুর শের-ই-বাংলা জাতীয় ক্রিকেট স্টেডিয়ামে সিরিজের দ্বিতীয় ম্যাচে দারুণ ছন্দে ছিলেন বাংলাদেশের ব্যাটাররা। পাওয়ার প্লেতে আক্রমণাত্মক সূচনার পর মাঝের ওভারগুলোতেও রানের চাকা সচল রাখেন মিডল অর্ডার ব্যাটাররা।' },
        { id: 'b2', type: 'paragraph', content: 'কোচিং স্টাফ জানিয়েছেন, ঘরোয়া লিগে নিয়মিত ভালো খেলা তরুণ ক্রিকেটারদের সুযোগ দেওয়ায় দলের গভীরতা বেড়েছে, যার প্রতিফলন দেখা যাচ্ছে আন্তর্জাতিক মঞ্চেও।' },
      ],
    },
    {
      id: 'art-6',
      headline: 'ফুলবাড়ীয়া উপজেলা ও ইউনিয়ন স্বাস্থ্যকেন্দ্রে বিনামূল্যে বিশেষজ্ঞ চিকিৎসা ক্যাম্প শুরু',
      subheadline: 'প্রতি সপ্তাহে দুই দিন প্রসূতি, শিশু ও বয়স্ক রোগীদের জন্য নিয়মিত পরীক্ষা-নিরীক্ষা ও ওষুধ সরবরাহের ব্যবস্থা',
      slug: 'fulbaria-health-centers-free-specialist-medical-camp',
      summary: 'উপজেলা স্বাস্থ্য কমপ্লেক্সের উদ্যোগে ফুলবাড়ীয়ার প্রত্যন্ত ইউনিয়নগুলোতে সপ্তাহব্যাপী ভ্রাম্যমাণ ও কমিউনিটি ক্লিনিকভিত্তিক বিশেষজ্ঞ চিকিৎসা সেবা চালু হয়েছে।',
      featured_image: IMG.health,
      image_alt: 'কমিউনিটি স্বাস্থ্যকেন্দ্রে রোগী দেখছেন চিকিৎসক',
      image_caption: 'ফুলবাড়ীয়া স্বাস্থ্যকেন্দ্রে রোগীদের পরামর্শ ও সেবা দিচ্ছেন চিকিৎসক।',
      image_credit: 'রাশেদুল ইসলাম / দৈনিক ফুলবাড়ীয়া সংবাদ',
      category_id: 'cat-health',
      subcategory: 'জনস্বাস্থ্য',
      location_tag: 'ফুলবাড়ীয়া, ময়মনসিংহ',
      author_id: 'author-sadia',
      status: 'published',
      is_featured: 0,
      is_editors_choice: 1,
      is_breaking: 0,
      views: 7310,
      unique_views: 5900,
      shares: 280,
      published_at: hoursAgo(7.5),
      tags: ['tag-fulbaria', 'tag-health'],
      blocks: [
        { id: 'b1', type: 'paragraph', content: 'গ্রামীণ জনগোষ্ঠীর দোরগোড়ায় মানসম্মত চিকিৎসা সেবা পৌঁছে দিতে ফুলবাড়ীয়া উপজেলা স্বাস্থ্য কমপ্লেক্স ও স্থানীয় কমিউনিটি ক্লিনিকগুলোর সমন্বয়ে নতুন স্বাস্থ্যসেবা কর্মসূচি শুরু হয়েছে। এর আওতায় ডায়াবেটিস, উচ্চ রক্তচাপ এবং মা ও শিশুস্বাস্থ্য পরীক্ষা সম্পূর্ণ বিনামূল্যে করা হচ্ছে।' },
        { id: 'b2', type: 'paragraph', content: 'উপজেলা স্বাস্থ্য ও পরিবার পরিকল্পনা কর্মকর্তা জানান, প্রান্তিক মানুষের জরুরি সেবা নিশ্চিত করতে টেলিমেডিসিন ডেস্কও সংযুক্ত করা হয়েছে।' },
      ],
    },
    {
      id: 'art-7',
      headline: 'সংসদীয় আসন ও স্থানীয় সরকার উন্নয়ন সমন্বয়ে নতুন নীতিমালার প্রস্তাব',
      subheadline: 'উপজেলা পরিষদ ও পৌরসভার প্রকল্প অনুমোদনে স্বচ্ছতা ও ডিজিটাল মনিটরিং বাধ্যতামূলক করার সুপারিশ',
      slug: 'local-government-development-transparency-policy-proposal',
      summary: 'স্থানীয় সরকার ব্যবস্থাকে আরও জবাবদিহিমূলক করতে সব উন্নয়ন প্রকল্পের দরপত্র ও অগ্রগতি জনসাধারণের জন্য অনলাইনে উন্মুক্ত রাখার প্রস্তাব করা হয়েছে।',
      featured_image: IMG.dhaka,
      image_alt: 'জাতীয় উন্নয়ন নীতি ও প্রশাসনিক কার্যক্রম',
      image_caption: 'জাতীয় ও স্থানীয় উন্নয়ন সমন্বয় বিষয়ে নীতিনির্ধারকদের বৈঠক।',
      image_credit: 'সংগ্রহ',
      category_id: 'cat-national',
      subcategory: 'প্রশাসন',
      location_tag: 'ঢাকা',
      author_id: 'author-farhana',
      status: 'published',
      is_featured: 0,
      is_editors_choice: 0,
      is_breaking: 0,
      views: 6150,
      unique_views: 4920,
      shares: 105,
      published_at: hoursAgo(9),
      tags: ['tag-digital'],
      blocks: [
        { id: 'b1', type: 'paragraph', content: 'উপজেলা ও পৌরসভা পর্যায়ের অবকাঠামো উন্নয়ন প্রকল্পগুলোর গুণগত মান নিশ্চিত করতে নতুন ডিজিটাল তদারকি কাঠামো প্রস্তাব করেছে স্থানীয় সরকার বিভাগ। এর ফলে নাগরিকেরাও কাজের অগ্রগতি দেখতে পারবেন।' },
      ],
    },
    {
      id: 'art-8',
      headline: 'বৈশ্বিক জলবায়ু তহবিল ও নবায়নযোগ্য জ্বালানিতে নতুন আন্তর্জাতিক সমঝোতা',
      subheadline: 'উন্নয়নশীল দেশগুলোর উপকূলীয় ও কৃষি সুরক্ষায় সহজ শর্তে সবুজ বিনিয়োগ বাড়ানোর অঙ্গীকার',
      slug: 'global-climate-fund-renewable-energy-agreement',
      summary: 'আন্তর্জাতিক জলবায়ু সম্মেলনে নবায়নযোগ্য সৌর ও বায়ু বিদ্যুৎ প্রকল্পে অর্থায়ন সহজ করার বিষয়ে ঐকমত্যে পৌঁছেছেন অংশগ্রহণকারী প্রতিনিধিরা।',
      featured_image: IMG.agri,
      image_alt: 'জলবায়ু সহনশীল কৃষি ও সবুজ প্রকৃতি',
      image_caption: 'জলবায়ু পরিবর্তনের ঝুঁকি মোকাবিলায় কৃষি ও জ্বালানি খাতে সবুজ বিনিয়োগ জরুরি।',
      image_credit: 'আন্তর্জাতিক ডেস্ক',
      category_id: 'cat-international',
      subcategory: 'পরিবেশ ও বিশ্ব',
      location_tag: 'আন্তর্জাতিক ডেস্ক',
      author_id: 'author-farhana',
      status: 'published',
      is_featured: 0,
      is_editors_choice: 0,
      is_breaking: 0,
      views: 4890,
      unique_views: 3910,
      shares: 84,
      published_at: hoursAgo(11),
      tags: ['tag-agriculture'],
      blocks: [
        { id: 'b1', type: 'paragraph', content: 'দক্ষিণ এশিয়াসহ জলবায়ু ঝুঁকিপূর্ণ দেশগুলোর কৃষি ও অবকাঠামো সুরক্ষায় নতুন আন্তর্জাতিক অর্থায়ন কাঠামোর ঘোষণা এসেছে। বিশেষজ্ঞরা একে টেকসই উন্নয়নের জন্য ইতিবাচক পদক্ষেপ হিসেবে দেখছেন।' },
      ],
    },
    {
      id: 'art-9',
      headline: 'নাগরিক সাংবাদিকতা ও স্থানীয় সংবাদপত্রের দায়বদ্ধতা: আমাদের অবস্থান',
      subheadline: 'গুজব নয়, তথ্য যাচাই ও মানবিক গল্পই একটি মফস্বল জনপদের প্রকৃত কণ্ঠস্বর হয়ে ওঠে',
      slug: 'editorial-civic-journalism-local-newspaper-responsibility',
      summary: 'ডিজিটাল যুগে দ্রুত খবর পৌঁছানোর পাশাপাশি তথ্যের সত্যতা যাচাই করা সবচেয়ে বড় চ্যালেঞ্জ। ফুলবাড়ীয়া তথা ময়মনসিংহ অঞ্চলের মানুষের আস্থা ধরে রাখাই আমাদের মূল অঙ্গীকার।',
      featured_image: null,
      image_alt: null,
      image_caption: null,
      image_credit: null,
      category_id: 'cat-opinion',
      subcategory: 'সম্পাদকীয়',
      location_tag: 'ফুলবাড়ীয়া',
      author_id: 'author-mahmudul',
      status: 'published',
      is_featured: 0,
      is_editors_choice: 1,
      is_breaking: 0,
      views: 5420,
      unique_views: 4300,
      shares: 176,
      published_at: hoursAgo(14),
      tags: ['tag-fulbaria'],
      blocks: [
        { id: 'b1', type: 'paragraph', content: 'একটি অঞ্চলের উন্নয়ন, সমস্যা ও সম্ভাবনার প্রকৃত চিত্র জাতীয় নীতিনির্ধারকদের সামনে তুলে ধরে স্থানীয় সংবাদমাধ্যম। সামাজিক যোগাযোগমাধ্যমের এই সময়ে তাৎক্ষণিক প্রতিক্রিয়ার চেয়ে যাচাইকৃত সত্য সংবাদ পরিবেশন করা অনেক বেশি জরুরি।' },
        { id: 'b2', type: 'quote', content: 'দৈনিক ফুলবাড়ীয়া সংবাদ প্রতিটি প্রতিবেদনে মাঠ পর্যায়ের সাক্ষ্য, দালিলিক প্রমাণ এবং উভয় পক্ষের বক্তব্য নিশ্চিত করতে প্রতিশ্রুতিবদ্ধ।' },
      ],
    },
    {
      id: 'art-10',
      headline: 'বাংলা ভাষায় কৃত্রিম বুদ্ধিমত্তা ও স্মার্ট কৃষি তথ্যসেবা: নতুন অ্যাপে উপকৃত হচ্ছেন চাষিরা',
      subheadline: 'ভয়েস কমান্ডের মাধ্যমে ফসলের রোগবালাই শনাক্ত ও আবহাওয়ার পূর্বাভাস পাওয়া যাচ্ছে নিজ জেলা থেকেই',
      slug: 'bangla-ai-smart-agriculture-service-farmers-benefit',
      summary: 'দেশীয় প্রযুক্তি উদ্ভাবকদের তৈরি বাংলা ভয়েস-ভিত্তিক কৃষি অ্যাপ ব্যবহার করে মাটির আর্দ্রতা, সার প্রয়োগ ও বাজারদর সম্পর্কে তাৎক্ষণিক তথ্য পাচ্ছেন তরুণ কৃষকেরা।',
      featured_image: IMG.edu,
      image_alt: 'প্রযুক্তি শিক্ষা ও তরুণ উদ্ভাবকদের কার্যক্রম',
      image_caption: 'তরুণ প্রকৌশলী ও শিক্ষার্থীদের উদ্যোগে গড়ে উঠছে বাংলাভিত্তিক ডিজিটাল সেবা।',
      image_credit: 'প্রযুক্তি ডেস্ক',
      category_id: 'cat-technology',
      subcategory: 'উদ্ভাবন',
      location_tag: 'ঢাকা',
      author_id: 'author-kamrul',
      status: 'published',
      is_featured: 0,
      is_editors_choice: 0,
      is_breaking: 0,
      views: 6810,
      unique_views: 5510,
      shares: 210,
      published_at: hoursAgo(16),
      tags: ['tag-digital', 'tag-agriculture'],
      blocks: [
        { id: 'b1', type: 'paragraph', content: 'উপজেলা পর্যায়ে স্মার্টফোন ব্যবহারের প্রসারের সঙ্গে সঙ্গে বাংলা ভাষায় তৈরি ডিজিটাল সেবাগুলো দ্রুত জনপ্রিয় হচ্ছে। বিশেষ করে কৃষি ও শিক্ষাবিষয়ক তথ্যভান্ডার গ্রামীণ তরুণদের কাছে নতুন দুয়ার খুলে দিয়েছে।' },
      ],
    },
    {
      id: 'art-11',
      headline: 'ফুলবাড়ীয়া পৌরসভায় বর্জ্য ব্যবস্থাপনা ও ড্রেনেজ সংস্কারে নতুন মাস্টারপ্ল্যান',
      subheadline: 'বাজার এলাকার জলাবদ্ধতা নিরসনে আগামী মাস থেকেই শুরু হবে পরিচ্ছন্নতা ও পুনঃখনন কাজ',
      slug: 'fulbaria-municipality-waste-drainage-masterplan',
      summary: 'ফুলবাড়ীয়া পৌরসভার প্রধান সড়ক ও বাজার এলাকার জলাবদ্ধতা দূর করতে সমন্বিত ড্রেনেজ সংস্কার প্রকল্প হাতে নেওয়া হয়েছে।',
      featured_image: IMG.bridge,
      image_alt: 'ফুলবাড়ীয়া পৌর ও উপজেলা অবকাঠামো উন্নয়ন',
      image_caption: 'ফুলবাড়ীয়া পৌর এলাকার অবকাঠামো উন্নয়নে চলছে ধারাবাহিক কাজ।',
      image_credit: 'রাশেদুল ইসলাম',
      category_id: 'cat-fulbaria',
      subcategory: 'পৌরসভা',
      location_tag: 'ফুলবাড়ীয়া পৌরসভা',
      author_id: 'author-rashedul',
      status: 'pending_review',
      is_featured: 0,
      is_editors_choice: 0,
      is_breaking: 0,
      views: 0,
      unique_views: 0,
      shares: 0,
      published_at: null,
      tags: ['tag-fulbaria'],
      blocks: [
        { id: 'b1', type: 'paragraph', content: 'ফুলবাড়ীয়া পৌর বাজারের প্রধান নালার সংস্কার ও আধুনিক বর্জ্য সংগ্রহ কেন্দ্র স্থাপনের লক্ষ্যে প্রকৌশল জরিপ সম্পন্ন হয়েছে। এটি সম্পাদকের অনুমোদনের অপেক্ষায় রয়েছে।' },
      ],
    },
    {
      id: 'art-12',
      headline: 'শীতকালীন সাংস্কৃতিক উৎসব ও বইমেলায় মুখর ময়মনসিংহ টাউন হল প্রাঙ্গণ',
      subheadline: 'স্থানীয় লেখক, প্রকাশক ও নাট্যকর্মীদের মিলনমেলায় তরুণ পাঠকদের ব্যাপক উপস্থিতি',
      slug: 'mymensingh-town-hall-winter-book-fair-cultural-festival',
      summary: 'ময়মনসিংহ টাউন হল চত্বরে সপ্তাহব্যাপী বইমেলা ও লোকজ সাংস্কৃতিক উৎসবের উদ্বোধন হয়েছে। প্রতিদিন বিকেলে থাকছে কবিতা পাঠ ও আলোচনা সভা।',
      featured_image: IMG.edu,
      image_alt: 'বইমেলা ও সাংস্কৃতিক উৎসব প্রাঙ্গণে পাঠক ও শিক্ষার্থীরা',
      image_caption: 'উৎসবমুখর পরিবেশে সাংস্কৃতিক ও বইয়ের স্টল ঘুরে দেখছেন তরুণ পাঠকেরা।',
      image_credit: 'ময়মনসিংহ ডেস্ক',
      category_id: 'cat-entertainment',
      subcategory: 'সংস্কৃতি',
      location_tag: 'ময়মনসিংহ',
      author_id: 'author-sadia',
      status: 'published',
      is_featured: 0,
      is_editors_choice: 0,
      is_breaking: 0,
      views: 4230,
      unique_views: 3500,
      shares: 92,
      published_at: hoursAgo(20),
      tags: ['tag-mymensingh', 'tag-education'],
      blocks: [
        { id: 'b1', type: 'paragraph', content: 'নতুন প্রজন্মকে বইমুখী করতে ময়মনসিংহের সাংস্কৃতিক সংগঠনগুলোর যৌথ আয়োজনে শুরু হয়েছে সাত দিনব্যাপী শীতকালীন বইমেলা। মেলায় ফুলবাড়ীয়া ও আশপাশের উপজেলার স্কুল-কলেজের শিক্ষার্থীরাও দল বেঁধে অংশ নিচ্ছেন।' },
      ],
    },
  ];

  const insArticle = db.prepare(`
    INSERT INTO articles (
      id, headline, subheadline, slug, summary, blocks_json, body_text,
      featured_image, image_alt, image_caption, image_credit,
      category_id, subcategory, location_tag, author_id,
      status, is_featured, is_editors_choice, is_breaking,
      seo_title, meta_description, focus_keyword,
      views, unique_views, shares, reading_time_sec, published_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insArticleTag = db.prepare('INSERT OR IGNORE INTO article_tags (article_id, tag_id) VALUES (?, ?)');
  const insVersion = db.prepare(
    'INSERT INTO article_versions (id, article_id, version_number, headline, subheadline, blocks_json, body_text, edited_by, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );

  for (const a of articlesSeed) {
    const bodyText = a.blocks.map((b) => b.content || '').join('\n\n');
    const readingSec = calculateReadingTimeSec({
      headline: a.headline,
      subheadline: a.subheadline,
      summary: a.summary,
      body_text: bodyText,
      blocks: a.blocks,
    });
    insArticle.run(
      a.id,
      a.headline,
      a.subheadline,
      a.slug,
      a.summary,
      JSON.stringify(a.blocks),
      bodyText,
      a.featured_image,
      a.image_alt,
      a.image_caption,
      a.image_credit,
      a.category_id,
      a.subcategory,
      a.location_tag,
      a.author_id,
      a.status,
      a.is_featured,
      a.is_editors_choice,
      a.is_breaking,
      a.headline,
      a.summary,
      a.tags[0] || 'fulbaria',
      a.views,
      a.unique_views,
      a.shares,
      readingSec,
      a.published_at
    );
    for (const tid of a.tags) {
      insArticleTag.run(a.id, tid);
    }
    insVersion.run(
      crypto.randomUUID(),
      a.id,
      1,
      a.headline,
      a.subheadline,
      JSON.stringify(a.blocks),
      bodyText,
      'user-superadmin',
      'প্রাথমিক সংস্করণ'
    );
  }

  // 8. Seed Breaking News Ticker
  const insBreaking = db.prepare(
    'INSERT INTO breaking_news (id, title, link_slug, priority, is_active) VALUES (?, ?, ?, ?, 1)'
  );
  insBreaking.run(
    'brk-1',
    'খিরু নদীর ওপর নতুন সেতু চালু: ফুলবাড়ীয়ার ছয় ইউনিয়নের যাতায়াতে যুগান্তকারী পরিবর্তন',
    'fulbaria/khiru-river-new-bridge-transforms-fulbaria-commute',
    1
  );
  insBreaking.run(
    'brk-2',
    'হোম সিরিজে দাপুটে ব্যাটিংয়ে জয়ের সুবাস পাচ্ছে বাংলাদেশ, গ্যালারিতে দর্শকদের উল্লাস',
    'sports/bangladesh-cricket-strong-batting-display-home-series',
    2
  );
  insBreaking.run(
    'brk-3',
    'ফুলবাড়ীয়ার ইউনিয়ন স্বাস্থ্যকেন্দ্রগুলোতে বিনামূল্যে বিশেষজ্ঞ চিকিৎসা ক্যাম্প শুরু',
    'health/fulbaria-health-centers-free-specialist-medical-camp',
    3
  );

  // 9. Seed Photo Albums
  const insAlbum = db.prepare(
    'INSERT INTO photo_albums (id, title, slug, description, cover_image, photographer) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const insAlbumImg = db.prepare(
    'INSERT INTO photo_album_images (id, album_id, image_url, caption, credit, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
  );

  insAlbum.run(
    'alb-1',
    'বদলে যাওয়া ফুলবাড়ীয়া: প্রকৃতি, কৃষি ও জনজীবন',
    'changing-fulbaria-nature-agriculture-life',
    'ময়মনসিংহের ফুলবাড়ীয়া উপজেলার সাম্প্রতিক উন্নয়ন, ফসলের মাঠ ও স্বাস্থ্যসেবার খণ্ডচিত্র।',
    IMG.bridge,
    'রাশেদুল ইসলাম'
  );
  insAlbumImg.run('ai-1', 'alb-1', IMG.bridge, 'খিরু নদীর সেতুতে সকালের কর্মব্যস্ত মানুষ', 'রাশেদুল ইসলাম', 1);
  insAlbumImg.run('ai-2', 'alb-1', IMG.agri, 'আছিম পাটুলীর সোনালি আমন ধান কাটার দৃশ্য', 'ফাইল ছবি', 2);
  insAlbumImg.run('ai-3', 'alb-1', IMG.health, 'কমিউনিটি ক্লিনিকে মা ও শিশু স্বাস্থ্যসেবা', 'রাশেদুল ইসলাম', 3);

  insAlbum.run(
    'alb-2',
    'ক্যাম্পাস, নগর জীবন ও ক্রীড়াঙ্গনের সেরা মুহূর্ত',
    'campus-city-life-and-sports-highlights',
    'শিক্ষা, নগর আধুনিকায়ন এবং মিরপুর স্টেডিয়ামের প্রাণবন্ত আলোকচিত্র।',
    IMG.cricket,
    'দৈনিক ফুলবাড়ীয়া সংবাদ ফটো ডেস্ক'
  );
  insAlbumImg.run('ai-4', 'alb-2', IMG.cricket, 'মিরপুর স্টেডিয়ামে বাংলাদেশের ব্যাটারের দুরন্ত শট', 'ক্রীড়া ডেস্ক', 1);
  insAlbumImg.run('ai-5', 'alb-2', IMG.edu, 'সকালের রোদে ক্যাম্পাস প্রাঙ্গণে শিক্ষার্থীরা', 'সাদিয়া আফরিন', 2);
  insAlbumImg.run('ai-6', 'alb-2', IMG.dhaka, 'সন্ধ্যার আলোয় ঢাকার মেট্রোরেল করিডোর', 'স্টাফ ফটোসাংবাদিক', 3);

  // 10. Seed Comments & Reactions
  const insComment = db.prepare(
    'INSERT INTO comments (id, article_id, user_id, parent_id, content, status, likes_count) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  insComment.run(
    'cmt-1',
    'art-1',
    'user-reader',
    null,
    'খিরু নদীর এই সেতুটি ফুলবাড়ীয়ার মানুষের দীর্ঘদিনের স্বপ্ন ছিল। এখন কৃষিপণ্য পরিবহন অনেক সহজ হবে।',
    'approved',
    14
  );
  insComment.run(
    'cmt-2',
    'art-1',
    'user-editor',
    'cmt-1',
    'ধন্যবাদ আপনার মতামতের জন্য। সেতুটির সংযোগ সড়ক ও সড়কবাতি নিয়েও আমরা ধারাবাহিক প্রতিবেদন করব।',
    'approved',
    6
  );

  const insReaction = db.prepare(
    'INSERT INTO reactions (id, article_id, user_id, reaction_type) VALUES (?, ?, ?, ?)'
  );
  insReaction.run('rx-1', 'art-1', 'user-reader', 'love');
  insReaction.run('rx-2', 'art-5', 'user-reader', 'like');

  // 11. Seed Polls
  const insPoll = db.prepare(
    'INSERT INTO polls (id, question, starts_at, ends_at, is_active) VALUES (?, ?, ?, ?, 1)'
  );
  const insPollOpt = db.prepare('INSERT INTO poll_options (id, poll_id, label, votes_count) VALUES (?, ?, ?, ?)');
  insPoll.run(
    'poll-1',
    'ফুলবাড়ীয়ার সামগ্রিক উন্নয়নে কোন খাতে সবচেয়ে বেশি অগ্রাধিকার দেওয়া উচিত বলে আপনি মনে করেন?',
    hoursAgo(48),
    new Date(now + 14 * 86400000).toISOString()
  );
  insPollOpt.run('po-1', 'poll-1', 'গ্রামীণ সড়ক ও সেতু অবকাঠামো', 184);
  insPollOpt.run('po-2', 'poll-1', 'কৃষি বিপণন ও হিমাগার স্থাপন', 142);
  insPollOpt.run('po-3', 'poll-1', 'উপজেলা স্বাস্থ্য ও শিক্ষা প্রতিষ্ঠানের মানোন্নয়ন', 165);
  insPollOpt.run('po-4', 'poll-1', 'তরুণদের কারিগরি ও আইটি প্রশিক্ষণ', 96);

  // 12. Seed Jobs & Notices
  const insJob = db.prepare(
    'INSERT INTO jobs (id, company, position, location, salary, deadline, requirements, application_url, description, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'
  );
  insJob.run(
    'job-1',
    'দৈনিক ফুলবাড়ীয়া সংবাদ',
    'উপজেলা ও ইউনিয়ন সংবাদদাতা (ময়মনসিংহ অঞ্চল)',
    'ফুলবাড়ীয়া, ত্রিশাল ও মুক্তাগাছা',
    'সম্মানী ও প্রতিবেদনভিত্তিক ভাতা (আলোচনা সাপেক্ষে)',
    '২০২৬-১২-৩১',
    'স্নাতক পাস, শুদ্ধ বাংলা লেখা ও মাঠ পর্যায়ে প্রতিবেদন তৈরিতে আগ্রহী।',
    '/contact',
    'ময়মনসিংহ জেলার ফুলবাড়ীয়া ও পার্শ্ববর্তী উপজেলাগুলোর স্থানীয় সংবাদ, কৃষি, শিক্ষা ও নাগরিক সমস্যা নিয়ে প্রতিবেদন করার জন্য উদ্যমী সংবাদদাতা নিয়োগ দেওয়া হবে।',
  );
  insJob.run(
    'job-2',
    'ফুলবাড়ীয়া ডিজিটাল লার্নিং সেন্টার',
    'কম্পিউটার ও গ্রাফিক্স প্রশিক্ষক',
    'ফুলবাড়ীয়া পৌর সদর, ময়মনসিংহ',
    '১৮,০০০ – ২৫,০০০ টাকা',
    '২০২৬-১২-২৫',
    'বিএসসি/ডিপ্লোমা ইন সিএসই এবং বাংলা টাইপিং ও অফিস অ্যাপ্লিকেশনে দক্ষতা।',
    '/contact',
    'উপজেলার তরুণ শিক্ষার্থীদের তথ্যপ্রযুক্তি ও ফ্রিল্যান্সিং বিষয়ে হাতে-কলমে প্রশিক্ষণ প্রদানের জন্য পূর্ণকালীন প্রশিক্ষক আবশ্যক।',
  );

  const insNotice = db.prepare(
    'INSERT INTO notices (id, title, notice_type, body, is_active) VALUES (?, ?, ?, ?, 1)'
  );
  insNotice.run(
    'not-1',
    'ফুলবাড়ীয়া উপজেলা কৃষি মেলা ২০২৬ আগামী ১০ ডিসেম্বর শুরু',
    'public',
    'ফুলবাড়ীয়া উপজেলা পরিষদ চত্বরে তিন দিনব্যাপী আধুনিক কৃষি প্রযুক্তি ও বীজ মেলা অনুষ্ঠিত হবে। সকল কৃষক ও দর্শনার্থীদের উপস্থিতি কামনা করা হচ্ছে।',
  );
  insNotice.run(
    'not-2',
    'এইচএসসি ও সমমান বৃত্তি পরীক্ষার ফরম পূরণের সময়সীমা প্রকাশ',
    'education',
    'ময়মনসিংহ শিক্ষা বোর্ডের অধীনস্থ সকল কলেজের অধ্যক্ষদের আগামী ২০ ডিসেম্বরের মধ্যে অনলাইন তালিকা হালনাগাদ করার অনুরোধ জানানো হয়েছে।',
  );
  insNotice.run(
    'not-3',
    'শীতকালীন জরুরি স্বাস্থ্য ও অগ্নিনিরাপত্তা সতর্কতা বিজ্ঞপ্তি',
    'emergency',
    'শীতের কুয়াশায় সড়কে সতর্কতার সাথে যানবাহন চালানো এবং বৈদ্যুতিক হিটার ব্যবহারে অগ্নিনিরাপত্তা মেনে চলার জন্য নাগরিকদের অনুরোধ করা হলো।',
  );

  // 13. Seed Advertisements
  const insAd = db.prepare(
    'INSERT INTO advertisements (id, advertiser, title, image_url, target_url, placement, priority, device, status, impressions, clicks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insAd.run(
    'ad-1',
    'ফুলবাড়ীয়া এগ্রো ফিড অ্যান্ড সিডস',
    'উন্নত মানের হাইব্রিড বীজ ও জৈব সার — ফুলবাড়ীয়া ও ময়মনসিংহে ডিলারশিপ চলছে',
    IMG.agri,
    '/fulbaria',
    'homepage',
    1,
    'all',
    'active',
    4250,
    182
  );
  insAd.run(
    'ad-2',
    'ময়মনসিংহ টেকনিক্যাল একাডেমি',
    'তথ্যপ্রযুক্তি ও ওয়েব ডেভেলপমেন্ট কোর্সে ৫০% শিক্ষাবৃত্তিতে ভর্তি চলছে',
    IMG.edu,
    '/education',
    'sidebar',
    1,
    'all',
    'active',
    3180,
    144
  );

  // 14. Seed Homepage Sections (ordered & database-driven)
  const sectionsSeed = [
    { id: 'sec-hero', key: 'hero', title: 'প্রধান সংবাদ', type: 'hero', cat: null, order: 1, limit: 5 },
    { id: 'sec-local', key: 'local_fulbaria', title: 'ফুলবাড়ীয়া ও ময়মনসিংহ', type: 'local_hub', cat: 'fulbaria', order: 2, limit: 6 },
    { id: 'sec-latest', key: 'latest_most_read', title: 'সর্বশেষ ও সর্বাধিক পঠিত', type: 'latest', cat: null, order: 3, limit: 6 },
    { id: 'sec-national', key: 'national_politics', title: 'জাতীয় ও অর্থনীতি', type: 'category_grid', cat: 'national', order: 4, limit: 4 },
    { id: 'sec-ad-1', key: 'ad_home', title: 'বিজ্ঞাপন', type: 'ad_banner', cat: null, order: 5, limit: 1 },
    { id: 'sec-edu-health', key: 'edu_health_tech', title: 'শিক্ষা, স্বাস্থ্য ও প্রযুক্তি', type: 'editors_choice', cat: null, order: 6, limit: 4 },
    { id: 'sec-sports', key: 'sports_section', title: 'খেলা ও বিনোদন', type: 'category_grid', cat: 'sports', order: 7, limit: 4 },
    { id: 'sec-opinion', key: 'opinion_features', title: 'মতামত ও বিশেষ প্রতিবেদন', type: 'opinion_features', cat: 'opinion', order: 8, limit: 3 },
    { id: 'sec-gallery', key: 'photo_gallery', title: 'ফটো গ্যালারি', type: 'photo_gallery', cat: null, order: 9, limit: 4 },
    { id: 'sec-civic', key: 'poll_jobs_notice', title: 'জনমত জরিপ, চাকরি ও নোটিশ', type: 'poll_jobs_notice', cat: null, order: 10, limit: 4 },
    { id: 'sec-newsletter', key: 'newsletter_box', title: 'নিউজলেটার সাবস্ক্রিপশন', type: 'newsletter', cat: null, order: 11, limit: 1 },
  ];
  const insSec = db.prepare(
    'INSERT INTO homepage_sections (id, section_key, title_bn, section_type, category_slug, sort_order, is_visible, item_limit) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
  );
  for (const s of sectionsSeed) {
    insSec.run(s.id, s.key, s.title, s.type, s.cat, s.order, s.limit);
  }

  // 15. Seed Static Pages
  const pagesSeed = [
    {
      id: 'pg-about',
      slug: 'about',
      title: 'আমাদের সম্পর্কে',
      content:
        'দৈনিক ফুলবাড়ীয়া সংবাদ হলো ময়মনসিংহ জেলার ফুলবাড়ীয়া উপজেলাসহ সমগ্র বাংলাদেশের সর্বশেষ নির্ভরযোগ্য সংবাদ, কৃষি, শিক্ষা, স্বাস্থ্য, অর্থনীতি ও নাগরিক সমস্যার প্রতিফলন ঘটানো একটি স্বাধীন বাংলা ডিজিটাল সংবাদপত্র। সত্যনিষ্ঠ, বস্তুনিষ্ঠ ও মানবিক সাংবাদিকতাই আমাদের মূল ভিত্তি।',
    },
    {
      id: 'pg-contact',
      slug: 'contact',
      title: 'যোগাযোগ',
      content:
        'সম্পাদকীয় কার্যালয়: কলেজ রোড, ফুলবাড়ীয়া পৌর সদর, ময়মনসিংহ-২২১৬।\nইমেইল: newsroom@fulbariasangbad.com\nবার্তা কক্ষ ফোন: +৮৮০ ১৭১১-০০০১০১\nসংবাদ, বিজ্ঞাপন ও মতামত পাঠাতে উপরের ইমেইলে যোগাযোগ করুন।',
    },
    {
      id: 'pg-privacy',
      slug: 'privacy-policy',
      title: 'গোপনীয়তা নীতি',
      content:
        'পাঠকদের ব্যক্তিগত তথ্যের নিরাপত্তা আমাদের কাছে সর্বোচ্চ অগ্রাধিকার পায়। নিবন্ধন বা নিউজলেটার সাবস্ক্রিপশনের সময় সংগৃহীত ইমেইল বা নাম কেবলমাত্র সংবাদ সেবা প্রদানের উদ্দেশ্যে ব্যবহৃত হয় এবং কোনো তৃতীয় পক্ষের কাছে বিক্রি বা হস্তান্তর করা হয় না।',
    },
    {
      id: 'pg-terms',
      slug: 'terms',
      title: 'ব্যবহারের শর্তাবলি',
      content:
        'দৈনিক ফুলবাড়ীয়া সংবাদ-এ প্রকাশিত সকল সংবাদ, আলোকচিত্র ও বিশ্লেষণমূলক লেখার স্বত্ব সংরক্ষিত। অনুমতি ব্যতীত বাণিজ্যিক পুনঃপ্রকাশ নিষিদ্ধ। মন্তব্য করার ক্ষেত্রে শালীনতা ও দেশের প্রচলিত আইন মেনে চলা বাধ্যতামূলক।',
    },
    {
      id: 'pg-editorial',
      slug: 'editorial-policy',
      title: 'সম্পাদকীয় নীতিমালা',
      content:
        'প্রতিটি সংবাদ প্রকাশের আগে একাধিক নির্ভরযোগ্য সূত্র থেকে তথ্য যাচাই করা হয়। কোনো অনিচ্ছাকৃত তথ্যগত ত্রুটি নজরে এলে আমরা স্বচ্ছ সংশোধনী নোটিশসহ তা হালনাগাদ করি। কৃত্রিম বুদ্ধিমত্তা কেবল সহায়ক টুল হিসেবে ব্যবহৃত হয়; মানব সম্পাদকের অনুমোদন ছাড়া কোনো প্রতিবেদন প্রকাশিত হয় না।',
    },
  ];
  const insPage = db.prepare('INSERT INTO pages (id, slug, title, content) VALUES (?, ?, ?, ?)');
  for (const p of pagesSeed) insPage.run(p.id, p.slug, p.title, p.content);

  // 16. Seed Settings
  ensureDefaultSettings();

  // 17. Seed Notifications
  const insNotif = db.prepare(
    'INSERT INTO notifications (id, user_id, title, message, link_url, notif_type) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insNotif.run(
    'notif-1',
    null,
    'ব্রেকিং: খিরু নদীর নতুন সেতু চালু',
    'ফুলবাড়ীয়ার ছয়টি ইউনিয়নের যাতায়াত এখন আরও সহজ ও দ্রুত।',
    '/fulbaria/khiru-river-new-bridge-transforms-fulbaria-commute',
    'breaking'
  );
  insNotif.run(
    'notif-2',
    null,
    'সম্পাদকের পছন্দ: ময়মনসিংহে আমনের বাম্পার ফলন',
    'ন্যায্য মূল্য ও যান্ত্রিকীকরণে খুশি প্রান্তিক কৃষকেরা।',
    '/mymensingh/mymensingh-bumper-aman-harvest-fulbaria-farmers-happy',
    'category'
  );

  // 18. Seed Initial Analytics Events for 7-day Charts
  const insEvent = db.prepare(
    'INSERT INTO analytics_events (id, event_type, article_id, category_slug, device_type, browser, referrer, session_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const devices = ['mobile', 'mobile', 'desktop', 'tablet'];
  const browsers = ['Chrome', 'Safari', 'Edge', 'Firefox'];
  const cats = ['fulbaria', 'mymensingh', 'national', 'sports', 'education', 'health', 'economy'];
  for (let day = 0; day < 7; day++) {
    const count = 8 + ((day * 5) % 9);
    for (let i = 0; i < count; i++) {
      const dt = new Date(now - day * 86400000 - i * 1800000).toISOString();
      insEvent.run(
        crypto.randomUUID(),
        'article_view',
        `art-${(i % 6) + 1}`,
        cats[(day + i) % cats.length],
        devices[(day + i) % devices.length],
        browsers[(day + i) % browsers.length],
        i % 3 === 0 ? 'google' : i % 3 === 1 ? 'facebook' : 'direct',
        `sess-${day}-${i}`,
        dt
      );
    }
  }
}
