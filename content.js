/**
 * Content script — scans the page for all image sources.
 * Injected on demand by the popup via chrome.scripting.executeScript.
 */

(function () {
  if (globalThis.__IMAGE_SCRAPER_LOADED__) return;
  globalThis.__IMAGE_SCRAPER_LOADED__ = true;

  const LAZY_ATTRS = [
    'src', 'data-src', 'data-lazy-src', 'data-original', 'data-url',
    'data-lazy', 'data-image', 'data-img', 'data-bg', 'data-background',
    'data-lazyload', 'data-iesrc', 'data-echo', 'data-srcset'
  ];

  const SRCSET_ATTRS = ['srcset', 'data-srcset'];

  function resolveUrl(raw, base) {
    if (!raw || typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('javascript:')) return null;
    try {
      if (trimmed.startsWith('data:')) return trimmed;
      return new URL(trimmed, base).href;
    } catch {
      return null;
    }
  }

  function detectFormat(url) {
    if (!url) return 'unknown';
    if (url.startsWith('data:image/')) {
      const m = url.match(/^data:image\/([a-z0-9+.-]+)/i);
      if (m) {
        const fmt = m[1].toLowerCase();
        if (fmt === 'jpeg') return 'jpg';
        if (fmt === 'svg+xml') return 'svg';
        return fmt;
      }
    }
    const path = url.split('?')[0].split('#')[0].toLowerCase();
    const m = path.match(/\.(png|jpe?g|webp|gif|svg|avif|bmp|ico|tiff?)(?:$|[?#])/);
    if (m) return m[1].replace('jpeg', 'jpg');
    return 'unknown';
  }

  function parseSrcset(srcset, base) {
    if (!srcset) return null;
    const candidates = srcset.split(',').map((part) => {
      const bits = part.trim().split(/\s+/);
      const url = resolveUrl(bits[0], base);
      if (!url) return null;
      let score = 0;
      const desc = bits[1] || '';
      if (desc.endsWith('w')) score = parseInt(desc, 10) || 0;
      else if (desc.endsWith('x')) score = (parseFloat(desc) || 1) * 10000;
      else score = 1;
      return { url, score };
    }).filter(Boolean);
    if (!candidates.length) return null;
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0].url;
  }

  function isSameOrigin(url) {
    try {
      const u = new URL(url);
      if (u.protocol === 'data:') return true;
      return u.origin === location.origin;
    } catch {
      return false;
    }
  }

  function extractUrlsFromCssValue(value, base, out) {
    if (!value || value === 'none') return;
    const re = /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi;
    let match;
    while ((match = re.exec(value)) !== null) {
      const url = resolveUrl(match[1], base);
      if (url) out.add(url);
    }
  }

  function collectFromImg(img, pageUrl, map) {
    const base = img.baseURI || pageUrl;
    const urls = new Set();

    for (const attr of LAZY_ATTRS) {
      const val = img.getAttribute(attr);
      if (val) urls.add(resolveUrl(val, base));
    }
    for (const attr of SRCSET_ATTRS) {
      const best = parseSrcset(img.getAttribute(attr), base);
      if (best) urls.add(best);
    }

    const currentSrc = img.currentSrc || img.src;
    if (currentSrc) urls.add(resolveUrl(currentSrc, base));

    for (const url of urls) {
      if (!url) continue;
      addImage(map, {
        url,
        alt: img.alt || '',
        width: img.naturalWidth || parseInt(img.getAttribute('width'), 10) || 0,
        height: img.naturalHeight || parseInt(img.getAttribute('height'), 10) || 0,
        source: 'img',
        element: img
      });
    }
  }

  function collectFromPicture(picture, pageUrl, map) {
    const base = picture.baseURI || pageUrl;
    for (const source of picture.querySelectorAll('source')) {
      for (const attr of SRCSET_ATTRS) {
        const best = parseSrcset(source.getAttribute(attr), base);
        if (best) {
          addImage(map, {
            url: best,
            alt: picture.querySelector('img')?.alt || '',
            width: 0,
            height: 0,
            source: 'picture',
            element: picture
          });
        }
      }
      const src = source.getAttribute('src');
      if (src) {
        addImage(map, {
          url: resolveUrl(src, base),
          alt: picture.querySelector('img')?.alt || '',
          width: 0,
          height: 0,
          source: 'picture',
          element: picture
        });
      }
    }
    const img = picture.querySelector('img');
    if (img) collectFromImg(img, pageUrl, map);
  }

  function collectBackgroundImages(pageUrl, map) {
    const urlSet = new Set();
    const elements = document.querySelectorAll('*');

    for (let i = 0; i < elements.length; i += 1) {
      const el = elements[i];
      const style = getComputedStyle(el);
      extractUrlsFromCssValue(style.backgroundImage, pageUrl, urlSet);

      for (const attr of LAZY_ATTRS) {
        const val = el.getAttribute(attr);
        if (val && /\.(png|jpe?g|webp|gif|svg|avif|bmp)/i.test(val)) {
          const u = resolveUrl(val, pageUrl);
          if (u) urlSet.add(u);
        }
      }
    }

    for (const url of urlSet) {
      addImage(map, {
        url,
        alt: '',
        width: 0,
        height: 0,
        source: 'css-background',
        element: null
      });
    }
  }

  function collectFromVideoPoster(pageUrl, map) {
    for (const video of document.querySelectorAll('video[poster]')) {
      const url = resolveUrl(video.getAttribute('poster'), pageUrl);
      if (url) {
        addImage(map, {
          url,
          alt: video.getAttribute('aria-label') || '',
          width: video.videoWidth || 0,
          height: video.videoHeight || 0,
          source: 'video-poster',
          element: video
        });
      }
    }
  }

  function collectFromLinkIcons(pageUrl, map) {
    for (const link of document.querySelectorAll('link[rel*="icon"], link[rel="apple-touch-icon"]')) {
      const href = link.getAttribute('href');
      const url = resolveUrl(href, pageUrl);
      if (url) {
        addImage(map, {
          url,
          alt: link.getAttribute('rel') || 'icon',
          width: 0,
          height: 0,
          source: 'link-icon',
          element: link
        });
      }
    }
  }

  function addImage(map, entry) {
    if (!entry.url) return;
    const existing = map.get(entry.url);
    if (existing) {
      if (!existing.alt && entry.alt) existing.alt = entry.alt;
      if (!existing.width && entry.width) existing.width = entry.width;
      if (!existing.height && entry.height) existing.height = entry.height;
      if (!existing.sources.includes(entry.source)) existing.sources.push(entry.source);
      return;
    }
    map.set(entry.url, {
      url: entry.url,
      alt: entry.alt || '',
      width: entry.width || 0,
      height: entry.height || 0,
      sources: [entry.source],
      format: detectFormat(entry.url),
      sameOrigin: isSameOrigin(entry.url),
      corsAccessible: null,
      fileSize: null,
      thumbnail: null
    });
  }

  async function probeImageMeta(images) {
    const BATCH = 8;
    for (let i = 0; i < images.length; i += BATCH) {
      const batch = images.slice(i, i + BATCH);
      await Promise.all(batch.map(async (img) => {
        if (img.width && img.height && img.fileSize !== null) return;

        if (img.sameOrigin && !img.url.startsWith('data:')) {
          try {
            const head = await fetch(img.url, { method: 'HEAD', credentials: 'same-origin' });
            const len = head.headers.get('content-length');
            if (len) img.fileSize = parseInt(len, 10);
            const type = head.headers.get('content-type');
            if (type && img.format === 'unknown') {
              const fm = type.match(/image\/([a-z0-9+.-]+)/i);
              if (fm) img.format = fm[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg');
            }
          } catch {
            /* HEAD may fail */
          }
        }

        if (!img.width || !img.height) {
          await loadDimensions(img);
        }

        if (img.sameOrigin) {
          await tryCorsProbe(img);
        }
      }));
      await new Promise((r) => requestAnimationFrame(r));
    }
  }

  function loadDimensions(img) {
    return new Promise((resolve) => {
      const el = new Image();
      el.onload = () => {
        if (!img.width) img.width = el.naturalWidth;
        if (!img.height) img.height = el.naturalHeight;
        resolve();
      };
      el.onerror = () => resolve();
      el.src = img.url;
    });
  }

  async function tryCorsProbe(img) {
    if (img.url.startsWith('data:')) {
      img.corsAccessible = true;
      return;
    }
    try {
      const resp = await fetch(img.url, { credentials: 'same-origin' });
      if (resp.ok) {
        img.corsAccessible = true;
        if (!img.fileSize) {
          const len = resp.headers.get('content-length');
          if (len) img.fileSize = parseInt(len, 10);
        }
      } else {
        img.corsAccessible = false;
      }
    } catch {
      img.corsAccessible = false;
    }
  }

  async function scanPage() {
    const pageUrl = location.href;
    const map = new Map();

    for (const img of document.querySelectorAll('img')) {
      collectFromImg(img, pageUrl, map);
    }
    for (const picture of document.querySelectorAll('picture')) {
      collectFromPicture(picture, pageUrl, map);
    }
    collectBackgroundImages(pageUrl, map);
    collectFromVideoPoster(pageUrl, map);
    collectFromLinkIcons(pageUrl, map);

    const images = [...map.values()];
    await probeImageMeta(images);

    return {
      pageUrl,
      pageTitle: document.title,
      scannedAt: Date.now(),
      total: images.length,
      images: images.map((img) => ({
        url: img.url,
        alt: img.alt,
        width: img.width,
        height: img.height,
        format: img.format,
        sameOrigin: img.sameOrigin,
        corsAccessible: img.corsAccessible,
        fileSize: img.fileSize,
        sources: img.sources
      }))
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== 'SCAN_IMAGES') return;

    (async () => {
      try {
        const result = await scanPage();
        sendResponse({ ok: true, data: result });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || String(err) });
      }
    })();

    return true;
  });
})();
