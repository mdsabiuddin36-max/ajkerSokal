import type { ArticleDetail, EditorBlock, PublisherInfo, SiteSettings } from '../types/news.ts';
import {
  calculateReadingTimeSec,
  formatDhakaDateTime,
  getReadingMinutes,
  parseServerDate,
  toBanglaDigits,
} from './bangla.ts';

export interface ArticleExportParams {
  article: ArticleDetail;
  settings: SiteSettings;
  publisher: PublisherInfo;
  bn: boolean;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toAbsoluteUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl) return '';
  try {
    return new URL(rawUrl, window.location.origin).href;
  } catch {
    return rawUrl;
  }
}

function renderBlockHtml(block: EditorBlock, article: ArticleDetail, isFirstPara: boolean): string {
  if (block.type === 'heading') {
    return `<h2 style="font-family:'Noto Serif Bengali',Georgia,serif;font-size:20px;font-weight:700;color:#0c0a09;margin:22px 0 9px;line-height:1.42;page-break-after:avoid;">${escapeHtml(block.content || '')}</h2>`;
  }
  if (block.type === 'quote') {
    return `<blockquote style="margin:18px 0;padding:12px 16px;border-top:1px solid #d6d3d1;border-bottom:1px solid #d6d3d1;border-left:3.5px solid #b91c1c;background:#faf9f6;font-family:'Noto Serif Bengali',Georgia,serif;font-size:16px;font-style:italic;color:#1c1917;line-height:1.78;page-break-inside:avoid;">${escapeHtml(block.content || '')}</blockquote>`;
  }
  if (block.type === 'list' && block.items) {
    const items = block.items
      .map((it) => `<li style="margin-bottom:7px;line-height:1.8;">${escapeHtml(it)}</li>`)
      .join('');
    return `<ul style="margin:12px 0 14px 22px;padding:0;list-style-type:disc;color:#1c1917;font-size:15.5px;">${items}</ul>`;
  }
  if (block.type === 'image' && block.url) {
    const absImg = toAbsoluteUrl(block.url);
    const cap = [block.caption, block.credit ? `ছবি: ${block.credit}` : ''].filter(Boolean).join(' — ');
    return `<figure style="margin:16px 0;page-break-inside:avoid;"><img src="${escapeHtml(absImg)}" crossorigin="anonymous" alt="${escapeHtml(block.alt || block.caption || article.headline)}" style="width:100%;max-height:300px;object-fit:cover;display:block;border:1px solid #e7e5e4;" />${cap ? `<figcaption style="margin-top:6px;font-size:12px;color:#57534e;font-style:italic;">${escapeHtml(cap)}</figcaption>` : ''}</figure>`;
  }
  if (block.type === 'divider') {
    return `<hr style="margin:18px 0;border:0;border-top:1px solid #d6d3d1;" />`;
  }
  if (block.type === 'table' && block.rows) {
    const rowsHtml = block.rows
      .map(
        (r, ri) =>
          `<tr>${r
            .map(
              (cell) =>
                `<td style="padding:7px 10px;border:1px solid #d6d3d1;font-size:13.5px;${ri === 0 ? 'font-weight:700;background:#f5f5f4;' : ''}">${escapeHtml(cell)}</td>`
            )
            .join('')}</tr>`
      )
      .join('');
    return `<table style="width:100%;border-collapse:collapse;margin:16px 0;page-break-inside:avoid;"><tbody>${rowsHtml}</tbody></table>`;
  }
  if (block.type === 'related' && block.relatedTitle) {
    return `<div style="margin:14px 0;padding:10px 14px;border:1px solid #d6d3d1;background:#faf9f6;font-size:14px;page-break-inside:avoid;"><span style="color:#b91c1c;font-weight:700;font-size:12px;display:block;margin-bottom:2px;">আরও পড়ুন</span><span style="font-family:'Noto Serif Bengali',Georgia,serif;font-weight:600;color:#1c1917;">${escapeHtml(block.relatedTitle)}</span></div>`;
  }

  return `<p style="margin:0 0 14px;font-size:15.5px;line-height:1.9;color:#111111;text-align:justify;${isFirstPara ? 'font-weight:500;' : ''}">${escapeHtml(block.content || '')}</p>`;
}

export function buildArticleA4Markup({ article, settings, publisher, bn }: ArticleExportParams): string {
  const readingMins = toBanglaDigits(
    getReadingMinutes(calculateReadingTimeSec(article) || article.reading_time_sec),
    bn
  );
  const publishedStr = formatDhakaDateTime(article.published_at || article.created_at, bn);
  const updatedMs = parseServerDate(article.updated_at).getTime();
  const publishedMs = parseServerDate(article.published_at || article.created_at).getTime();
  const showUpdated = updatedMs - publishedMs > 60_000;
  const updatedStr = showUpdated ? formatDhakaDateTime(article.updated_at, bn) : '';
  const printTimeStr = formatDhakaDateTime(new Date().toISOString(), bn);
  const absFeaturedImg = toAbsoluteUrl(article.featured_image);

  const bodyHtml =
    article.blocks.length > 0
      ? article.blocks.map((b, i) => renderBlockHtml(b, article, i === 0 && b.type === 'paragraph')).join('')
      : `<p style="margin:0 0 14px;font-size:15.5px;line-height:1.9;color:#111111;white-space:pre-line;">${escapeHtml(article.body_text || '')}</p>`;

  const tagsHtml =
    article.tags && article.tags.length > 0
      ? `<div style="margin-top:18px;padding-top:10px;border-top:1px solid #e7e5e4;font-size:12.5px;color:#44403c;"><strong style="color:#1c1917;">ট্যাগ:</strong> ${article.tags.map((t) => `#${escapeHtml(t.name)}`).join(' · ')}</div>`
      : '';

  const absLogoImg = settings.site_logo ? toAbsoluteUrl(settings.site_logo) : '';
  const mastheadLogoHtml = settings.show_header_logo
    ? absLogoImg
      ? `<img src="${escapeHtml(absLogoImg)}" crossorigin="anonymous" alt="${escapeHtml(settings.site_title || 'লোগো')}" style="height:40px;width:auto;max-width:170px;object-fit:contain;display:block;flex-shrink:0;" />`
      : `<div style="width:36px;height:36px;background:#b91c1c;color:#ffffff;font-family:'Noto Serif Bengali',Georgia,serif;font-weight:700;font-size:19px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${escapeHtml(settings.header_logo_text || 'ফু')}</div>`
    : '';
  const mastheadTitleHtml = settings.show_header_title
    ? `<div style="font-family:'Noto Serif Bengali',Georgia,serif;font-size:25px;font-weight:700;color:#0c0a09;line-height:1.2;">${escapeHtml(settings.site_title)}</div>`
    : '';
  const mastheadBrandRow =
    mastheadLogoHtml || mastheadTitleHtml
      ? `<div style="display:flex;align-items:center;gap:11px;">${mastheadLogoHtml}${mastheadTitleHtml}</div>`
      : '';
  const mastheadTaglineHtml =
    settings.show_header_tagline && settings.site_tagline
      ? `<div style="font-size:12px;color:#57534e;margin-top:4px;">${escapeHtml(settings.site_tagline)}</div>`
      : '';

  return `
    <div style="font-family:'Noto Sans Bengali',system-ui,-apple-system,sans-serif;color:#111111;background:#ffffff;box-sizing:border-box;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;">
      <!-- Newspaper A4 Masthead -->
      <div style="padding-bottom:12px;margin-bottom:16px;border-bottom:2.5px solid #1c1917;display:flex;justify-content:space-between;align-items:flex-end;gap:16px;">
        <div>
          ${mastheadBrandRow}
          ${mastheadTaglineHtml}
        </div>
        <div style="text-align:right;font-size:11.5px;color:#44403c;line-height:1.5;">
          <div style="color:#b91c1c;font-weight:700;">বিভাগ: ${escapeHtml(article.category_name_bn || 'সংবাদ')}</div>
          <div>মুদ্রণ: ${escapeHtml(printTimeStr)}</div>
        </div>
      </div>

      <!-- Category & Reading Time -->
      <div style="font-size:12.5px;color:#57534e;margin-bottom:8px;">
        <span style="color:#b91c1c;font-weight:700;">${escapeHtml(article.category_name_bn || '')}</span>
        ${article.location_tag ? ` <span>·</span> <span>${escapeHtml(article.location_tag)}</span>` : ''}
        <span>·</span>
        <span>পড়তে সময় প্রায় ${escapeHtml(readingMins)} মিনিট</span>
      </div>

      <!-- Headline & Subheadline -->
      <h1 style="font-family:'Noto Serif Bengali',Georgia,serif;font-size:28px;font-weight:700;color:#0c0a09;line-height:1.35;margin:0 0 10px;">
        ${escapeHtml(article.headline)}
      </h1>
      ${
        article.subheadline
          ? `<p style="font-size:16px;color:#3f3f46;line-height:1.65;margin:0 0 14px;">${escapeHtml(article.subheadline)}</p>`
          : ''
      }

      <!-- Byline Strip -->
      <div style="padding:10px 0;margin:12px 0 18px;border-top:1px solid #d6d3d1;border-bottom:1px solid #d6d3d1;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12.5px;color:#44403c;">
        <div>
          <strong style="color:#1c1917;font-size:13.5px;">${escapeHtml(article.author_name || settings.site_title)}</strong>
          ${article.author_designation ? ` <span>— ${escapeHtml(article.author_designation)}</span>` : ''}
        </div>
        <div>
          <span>প্রকাশ: ${escapeHtml(publishedStr)}</span>
          ${showUpdated ? ` <span>· হালনাগাদ: ${escapeHtml(updatedStr)}</span>` : ''}
        </div>
      </div>

      <!-- Featured Image -->
      ${
        absFeaturedImg
          ? `<figure style="margin:0 0 18px;page-break-inside:avoid;">
              <img src="${escapeHtml(absFeaturedImg)}" crossorigin="anonymous" alt="${escapeHtml(article.image_alt || article.headline)}" style="width:100%;max-height:330px;object-fit:cover;display:block;border:1px solid #e7e5e4;" />
              ${
                article.image_caption || article.image_credit
                  ? `<figcaption style="margin-top:6px;padding-bottom:6px;border-bottom:1px solid #e7e5e4;font-size:12px;color:#57534e;display:flex;justify-content:space-between;gap:12px;">
                      <span>${escapeHtml(article.image_caption || '')}</span>
                      ${article.image_credit ? `<span>ছবি: ${escapeHtml(article.image_credit)}</span>` : ''}
                    </figcaption>`
                  : ''
              }
            </figure>`
          : ''
      }

      <!-- Article Body -->
      <div>${bodyHtml}</div>

      ${tagsHtml}

      <!-- Editorial Footer -->
      <div style="margin-top:24px;padding-top:10px;border-top:1.5px solid #a8a29e;font-size:11.5px;color:#57534e;line-height:1.6;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <span>${escapeHtml(settings.footer_publisher_prefix || 'সম্পাদক ও প্রকাশক:')} <strong style="color:#1c1917;">${escapeHtml(settings.footer_publisher_name || publisher.name)}</strong> · ${escapeHtml(settings.footer_publisher_address || publisher.address)}</span>
          <span>${escapeHtml(settings.footer_copyright_text || `© ${toBanglaDigits(new Date().getFullYear(), bn)} ${settings.site_title}`)}</span>
        </div>
        <div style="margin-top:3px;word-break:break-all;color:#78716c;">সূত্র: ${escapeHtml(window.location.href)}</div>
      </div>
    </div>
  `;
}

export function buildPrintableHtmlBlobUrl(params: ArticleExportParams): string {
  const markup = buildArticleA4Markup(params);
  const fullHtml = `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.article.headline)} — ${escapeHtml(params.settings.site_title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 portrait; margin: 14mm 16mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px; background: #f5f5f4; font-family: 'Noto Sans Bengali', sans-serif; color: #111111; }
    .a4-sheet { max-width: 210mm; margin: 0 auto; background: #ffffff; padding: 14mm 16mm; box-shadow: 0 4px 24px rgba(0,0,0,0.08); }
    .print-toolbar { max-width: 210mm; margin: 0 auto 14px; display: flex; justify-content: flex-end; gap: 8px; }
    .btn { padding: 8px 16px; border: 1px solid #1c1917; background: #b91c1c; color: #ffffff; font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
    .btn-outline { background: #ffffff; color: #1c1917; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .print-toolbar { display: none !important; }
      .a4-sheet { max-width: 100%; padding: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="print-toolbar">
    <button class="btn" onclick="window.print()">এখনই প্রিন্ট / Vector PDF সেভ করুন</button>
    <button class="btn btn-outline" onclick="window.close()">বন্ধ করুন</button>
  </div>
  <div class="a4-sheet">${markup}</div>
  <script>
    window.addEventListener('load', function() {
      var done = function() { setTimeout(function() { try { window.print(); } catch (e) {} }, 350); };
      if (document.fonts && document.fonts.ready) { document.fonts.ready.then(done); } else { done(); }
    });
  </script>
</body>
</html>`;
  const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
  return URL.createObjectURL(blob);
}

function findCleanPageBreakY(canvas: HTMLCanvasElement, targetY: number, searchRadius = 80): number {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return targetY;
  const startY = Math.max(24, targetY - searchRadius);
  const endY = Math.min(canvas.height - 1, targetY + 18);
  let bestY = targetY;
  let bestWhiteRatio = -1;

  const width = canvas.width;
  const imgData = ctx.getImageData(0, startY, width, endY - startY + 1).data;
  for (let row = 0; row <= endY - startY; row++) {
    let whiteCount = 0;
    const rowOffset = row * width * 4;
    for (let x = 0; x < width; x += 4) {
      const idx = rowOffset + x * 4;
      if (imgData[idx] > 246 && imgData[idx + 1] > 246 && imgData[idx + 2] > 246) {
        whiteCount++;
      }
    }
    const ratio = whiteCount / (width / 4);
    if (ratio > bestWhiteRatio) {
      bestWhiteRatio = ratio;
      bestY = startY + row;
      if (ratio >= 0.995) {
        return bestY;
      }
    }
  }
  return bestY;
}

export async function generateArticlePdfBlob(
  params: ArticleExportParams
): Promise<{ blob: Blob; filename: string }> {
  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-14000px';
  wrapper.style.top = '0';
  wrapper.style.width = '680px';
  wrapper.style.padding = '4px 8px';
  wrapper.style.background = '#ffffff';
  wrapper.style.color = '#111111';
  wrapper.style.zIndex = '-1';
  wrapper.innerHTML = buildArticleA4Markup(params);
  document.body.appendChild(wrapper);

  try {
    if (document.fonts) {
      await Promise.race([
        Promise.allSettled([
          document.fonts.load('400 16px "Noto Sans Bengali"'),
          document.fonts.load('600 16px "Noto Sans Bengali"'),
          document.fonts.load('700 28px "Noto Serif Bengali"'),
          document.fonts.ready,
        ]),
        new Promise<void>((resolve) => setTimeout(resolve, 1200)),
      ]);
    }

    const imgs = Array.from(wrapper.querySelectorAll('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete && img.naturalWidth > 0) return resolve();
            const timer = setTimeout(() => {
              img.remove();
              resolve();
            }, 2500);
            img.addEventListener('load', () => {
              clearTimeout(timer);
              resolve();
            });
            img.addEventListener('error', () => {
              clearTimeout(timer);
              img.remove();
              resolve();
            });
          })
      )
    );

    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const [{ default: html2canvasPro }, { jsPDF }] = await Promise.all([
      import('html2canvas-pro'),
      import('jspdf'),
    ]);

    const canvas = await html2canvasPro(wrapper, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 680,
    });

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidthMm = 210;
    const pageHeightMm = 297;
    const marginX = 11;
    const marginTop = 11;
    const marginBottom = 13;
    const usableWidthMm = pageWidthMm - marginX * 2;
    const usableHeightMm = pageHeightMm - marginTop - marginBottom;

    const pxPerMm = canvas.width / usableWidthMm;
    const maxSliceHeightPx = Math.floor(usableHeightMm * pxPerMm);

    const slices: { sy: number; sh: number }[] = [];
    let currentY = 0;
    while (currentY < canvas.height) {
      if (currentY + maxSliceHeightPx >= canvas.height) {
        slices.push({ sy: currentY, sh: canvas.height - currentY });
        break;
      }
      const breakY = findCleanPageBreakY(canvas, currentY + maxSliceHeightPx);
      const sliceH = Math.max(Math.floor(maxSliceHeightPx * 0.5), breakY - currentY);
      slices.push({ sy: currentY, sh: sliceH });
      currentY += sliceH;
    }

    const pageCanvas = document.createElement('canvas');
    const pageCtx = pageCanvas.getContext('2d');
    if (!pageCtx) throw new Error('Canvas 2D context unavailable');

    slices.forEach((slice, idx) => {
      if (idx > 0) pdf.addPage();
      pageCanvas.width = canvas.width;
      pageCanvas.height = slice.sh;
      pageCtx.fillStyle = '#ffffff';
      pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      pageCtx.drawImage(canvas, 0, slice.sy, canvas.width, slice.sh, 0, 0, canvas.width, slice.sh);

      const imgData = pageCanvas.toDataURL('image/jpeg', 0.86);
      const renderedHeightMm = slice.sh / pxPerMm;
      pdf.addImage(imgData, 'JPEG', marginX, marginTop, usableWidthMm, renderedHeightMm, undefined, 'FAST');

      pdf.setFontSize(8.5);
      pdf.setTextColor(120, 113, 108);
      pdf.text(`Page ${idx + 1} / ${slices.length}`, pageWidthMm - marginX, pageHeightMm - 6, {
        align: 'right',
      });
    });

    const slugSafe = (params.article.slug || 'news')
      .replace(/[^\w\u0980-\u09FF-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    const filename = `${slugSafe || 'news-article'}.pdf`;
    const blob = pdf.output('blob');
    return { blob, filename };
  } finally {
    wrapper.remove();
  }
}

export async function downloadArticlePdf(params: ArticleExportParams): Promise<void> {
  const { blob, filename } = await generateArticlePdfBlob(params);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
