import { Router } from 'express';
import { db } from './db.ts';

export const seoRouter = Router();

function getBaseUrl(req: { protocol: string; get: (name: string) => string | undefined }) {
  return process.env.APP_URL || `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

seoRouter.get('/robots.txt', (req, res) => {
  const base = getBaseUrl(req);
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${base}/sitemap.xml\nSitemap: ${base}/news-sitemap.xml\n`
  );
});

seoRouter.get('/sitemap.xml', (req, res) => {
  const base = getBaseUrl(req);
  const categories = db.prepare('SELECT slug FROM categories WHERE is_active = 1').all() as { slug: string }[];
  const articles = db
    .prepare(
      `SELECT a.slug, a.updated_at, c.slug as cat_slug
       FROM articles a JOIN categories c ON c.id = a.category_id
       WHERE a.status = 'published' AND a.deleted_at IS NULL
       ORDER BY a.published_at DESC LIMIT 500`
    )
    .all() as { slug: string; updated_at: string; cat_slug: string }[];

  const staticRoutes = ['', '/latest', '/photos', '/archive', '/search', '/jobs', '/notices', '/about', '/contact', '/privacy-policy', '/terms', '/editorial-policy'];

  const urls = [
    ...staticRoutes.map((r) => `<url><loc>${escapeXml(`${base}${r}`)}</loc><changefreq>hourly</changefreq></url>`),
    ...categories.map((c) => `<url><loc>${escapeXml(`${base}/${c.slug}`)}</loc><changefreq>hourly</changefreq></url>`),
    ...articles.map(
      (a) =>
        `<url><loc>${escapeXml(`${base}/${a.cat_slug}/${a.slug}`)}</loc><lastmod>${new Date(a.updated_at).toISOString()}</lastmod><changefreq>daily</changefreq></url>`
    ),
  ];

  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`
  );
});

function getSiteMeta() {
  const rows = db
    .prepare("SELECT key, value FROM settings WHERE key IN ('site_title', 'site_description')")
    .all() as { key: string; value: string }[];
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  return {
    title: map.site_title || 'দৈনিক ফুলবাড়ীয়া সংবাদ',
    description: map.site_description || 'সর্বশেষ নির্ভরযোগ্য বাংলা সংবাদপত্র',
  };
}

seoRouter.get('/news-sitemap.xml', (req, res) => {
  const base = getBaseUrl(req);
  const site = getSiteMeta();
  const articles = db
    .prepare(
      `SELECT a.headline, a.slug, a.published_at, c.slug as cat_slug
       FROM articles a JOIN categories c ON c.id = a.category_id
       WHERE a.status = 'published' AND a.deleted_at IS NULL
       ORDER BY a.published_at DESC LIMIT 100`
    )
    .all() as { headline: string; slug: string; published_at: string; cat_slug: string }[];

  const items = articles.map(
    (a) => `<url>
  <loc>${escapeXml(`${base}/${a.cat_slug}/${a.slug}`)}</loc>
  <news:news>
    <news:publication>
      <news:name>${escapeXml(site.title)}</news:name>
      <news:language>bn</news:language>
    </news:publication>
    <news:publication_date>${new Date(a.published_at).toISOString()}</news:publication_date>
    <news:title>${escapeXml(a.headline)}</news:title>
  </news:news>
</url>`
  );

  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${items.join('\n')}\n</urlset>`
  );
});

seoRouter.get('/rss.xml', (req, res) => {
  const base = getBaseUrl(req);
  const site = getSiteMeta();
  const articles = db
    .prepare(
      `SELECT a.headline, a.summary, a.slug, a.published_at, c.slug as cat_slug, c.name_bn as cat_name
       FROM articles a JOIN categories c ON c.id = a.category_id
       WHERE a.status = 'published' AND a.deleted_at IS NULL
       ORDER BY a.published_at DESC LIMIT 50`
    )
    .all() as {
    headline: string;
    summary: string | null;
    slug: string;
    published_at: string;
    cat_slug: string;
    cat_name: string;
  }[];

  const items = articles
    .map(
      (a) => `<item>
  <title>${escapeXml(a.headline)}</title>
  <link>${escapeXml(`${base}/${a.cat_slug}/${a.slug}`)}</link>
  <guid>${escapeXml(`${base}/${a.cat_slug}/${a.slug}`)}</guid>
  <category>${escapeXml(a.cat_name)}</category>
  <pubDate>${new Date(a.published_at).toUTCString()}</pubDate>
  <description>${escapeXml(a.summary || a.headline)}</description>
</item>`
    )
    .join('\n');

  res.type('application/rss+xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n<channel>\n<title>${escapeXml(site.title)}</title>\n<link>${escapeXml(base)}</link>\n<description>${escapeXml(site.description)}</description>\n<language>bn</language>\n${items}\n</channel>\n</rss>`
  );
});
