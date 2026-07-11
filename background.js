/**
 * Service worker — downloads, badge, preferences.
 */

const DEFAULT_PREFS = {
  minWidth: 0,
  minHeight: 0,
  formats: [],
  domainFilter: 'all',
  searchQuery: '',
  sortBy: 'size-desc'
};

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get('preferences');
  if (!stored.preferences) {
    await chrome.storage.local.set({ preferences: DEFAULT_PREFS });
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      switch (message?.type) {
        case 'UPDATE_BADGE': {
          const count = message.count ?? 0;
          const text = count > 0 ? (count > 999 ? '999+' : String(count)) : '';
          await chrome.action.setBadgeText({ text, tabId: message.tabId });
          await chrome.action.setBadgeBackgroundColor({ color: '#000000' });
          sendResponse({ ok: true });
          break;
        }
        case 'DOWNLOAD_IMAGES': {
          const results = await downloadImages(message.images || [], message.tabTitle || 'page');
          sendResponse({ ok: true, results });
          break;
        }
        case 'GET_PREFERENCES': {
          const { preferences = DEFAULT_PREFS } = await chrome.storage.local.get('preferences');
          sendResponse({ ok: true, preferences });
          break;
        }
        case 'SAVE_PREFERENCES': {
          await chrome.storage.local.set({ preferences: { ...DEFAULT_PREFS, ...message.preferences } });
          sendResponse({ ok: true });
          break;
        }
        default:
          sendResponse({ ok: false, error: 'Unknown message type' });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  })();
  return true;
});

async function downloadImages(images, tabTitle) {
  const safeName = sanitizeFilename(tabTitle);
  const results = [];

  for (let i = 0; i < images.length; i += 1) {
    const img = images[i];
    const ext = img.format && img.format !== 'unknown' ? img.format : guessExt(img.url);
    const filename = `${safeName}/image-${String(i + 1).padStart(3, '0')}.${ext}`;

    try {
      const downloadId = await chrome.downloads.download({
        url: img.url,
        filename,
        saveAs: false,
        conflictAction: 'uniquify'
      });
      results.push({ url: img.url, downloadId, success: true });
    } catch (err) {
      results.push({ url: img.url, success: false, error: err?.message || String(err) });
    }
  }

  return results;
}

function sanitizeFilename(name) {
  return (name || 'images')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 80) || 'images';
}

function guessExt(url) {
  if (url.startsWith('data:image/png')) return 'png';
  if (url.startsWith('data:image/jpeg') || url.startsWith('data:image/jpg')) return 'jpg';
  if (url.startsWith('data:image/webp')) return 'webp';
  if (url.startsWith('data:image/gif')) return 'gif';
  if (url.startsWith('data:image/svg')) return 'svg';
  const m = url.split('?')[0].match(/\.(png|jpe?g|webp|gif|svg|avif)$/i);
  return m ? m[1].replace(/jpeg/i, 'jpg').toLowerCase() : 'jpg';
}
