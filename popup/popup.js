/**
 * Popup UI — scan, filter, select, download, export.
 */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const state = {
  tabId: null,
  tabTitle: '',
  pageUrl: '',
  allImages: [],
  filteredImages: [],
  selected: new Set(),
  scanning: false
};

const els = {
  pageInfo: $('#page-info'),
  searchInput: $('#search-input'),
  minWidth: $('#min-width'),
  minHeight: $('#min-height'),
  domainFilter: $('#domain-filter'),
  formatFilters: $('#format-filters'),
  sortBy: $('#sort-by'),
  imageList: $('#image-list'),
  loadingState: $('#loading-state'),
  statTotal: $('#stat-total'),
  statFiltered: $('#stat-filtered'),
  statSelected: $('#stat-selected'),
  btnRescan: $('#btn-rescan'),
  btnSelectAll: $('#btn-select-all'),
  btnDeselect: $('#btn-deselect'),
  btnDownload: $('#btn-download'),
  btnCopy: $('#btn-copy'),
  btnExportJson: $('#btn-export-json'),
  btnExportCsv: $('#btn-export-csv'),
  toast: $('#toast')
};

let toastTimer = null;

function showToast(msg, duration = 2500) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  els.toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove('visible');
    els.toast.classList.add('hidden');
  }, duration);
}

function formatBytes(bytes) {
  if (bytes == null || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDims(w, h) {
  if (w && h) return `${w} × ${h}`;
  if (w || h) return `${w || '?'} × ${h || '?'}`;
  return '未知尺寸';
}

function getActiveFormats() {
  return $$('#format-filters input:checked').map((cb) => cb.value);
}

function getFilters() {
  return {
    minWidth: parseInt(els.minWidth.value, 10) || 0,
    minHeight: parseInt(els.minHeight.value, 10) || 0,
    domainFilter: els.domainFilter.value,
    formats: getActiveFormats(),
    searchQuery: els.searchInput.value.trim().toLowerCase(),
    sortBy: els.sortBy.value
  };
}

function applyFilters() {
  const f = getFilters();

  let list = state.allImages.filter((img) => {
    if (img.width && img.width < f.minWidth) return false;
    if (img.height && img.height < f.minHeight) return false;
    if (f.domainFilter === 'same' && !img.sameOrigin) return false;
    if (f.domainFilter === 'external' && img.sameOrigin) return false;

    const fmt = img.format || 'unknown';
    if (!f.formats.includes(fmt)) return false;

    if (f.searchQuery) {
      const hay = `${img.url} ${img.alt}`.toLowerCase();
      if (!hay.includes(f.searchQuery)) return false;
    }
    return true;
  });

  list.sort((a, b) => {
    const areaA = (a.width || 0) * (a.height || 0);
    const areaB = (b.width || 0) * (b.height || 0);
    switch (f.sortBy) {
      case 'size-asc': return areaA - areaB;
      case 'url-asc': return a.url.localeCompare(b.url);
      default: return areaB - areaA;
    }
  });

  state.filteredImages = list;

  const validSelected = new Set();
  for (const url of state.selected) {
    if (list.some((img) => img.url === url)) validSelected.add(url);
  }
  state.selected = validSelected;

  renderList();
  updateStats();
  updateActionButtons();
  savePreferences();
}

function updateStats() {
  els.statTotal.textContent = `共 ${state.allImages.length} 张`;
  els.statFiltered.textContent = `显示 ${state.filteredImages.length} 张`;
  els.statSelected.textContent = `已选 ${state.selected.size} 张`;
}

function updateActionButtons() {
  const hasSelection = state.selected.size > 0;
  const hasImages = state.filteredImages.length > 0;
  els.btnDownload.disabled = !hasSelection;
  els.btnCopy.disabled = !hasSelection;
  els.btnExportJson.disabled = !hasImages;
  els.btnExportCsv.disabled = !hasImages;
}

function renderList() {
  if (state.scanning) return;

  if (!state.allImages.length) {
    els.imageList.innerHTML = `
      <div class="empty-state">
        <p>未找到图片</p>
        <p style="font-size:11px;color:var(--color-gray-400)">当前页面可能没有可识别的图片资源</p>
      </div>`;
    return;
  }

  if (!state.filteredImages.length) {
    els.imageList.innerHTML = `
      <div class="empty-state">
        <p>无匹配结果</p>
        <p style="font-size:11px;color:var(--color-gray-400)">尝试调整筛选条件</p>
      </div>`;
    return;
  }

  const fragment = document.createDocumentFragment();

  for (const img of state.filteredImages) {
    const card = document.createElement('article');
    card.className = `image-card${state.selected.has(img.url) ? ' selected' : ''}`;
    card.dataset.url = img.url;
    card.setAttribute('role', 'listitem');

    const corsLabel = img.sameOrigin
      ? (img.corsAccessible === false ? '读取受限' : '可读取')
      : '跨域';
    const corsClass = img.corsAccessible === false ? 'cors-blocked' : 'cors-ok';

    card.innerHTML = `
      <div class="image-card-checkbox">
        <input type="checkbox" ${state.selected.has(img.url) ? 'checked' : ''} aria-label="选择图片">
      </div>
      <div class="image-thumb-wrap"></div>
      <div class="image-meta">
        <div class="image-dims">${formatDims(img.width, img.height)}</div>
        <div class="image-size">${formatBytes(img.fileSize)} · ${(img.format || 'unknown').toUpperCase()}</div>
        ${img.alt ? `<div class="image-alt" title="${escapeAttr(img.alt)}">${escapeHtml(img.alt)}</div>` : ''}
        <div class="image-url" title="${escapeAttr(img.url)}">${escapeHtml(truncateUrl(img.url))}</div>
        <div class="image-tags">
          <span class="badge-tag ${img.sameOrigin ? 'same-origin' : 'external'}">${img.sameOrigin ? '同源' : '跨域'}</span>
          <span class="badge-tag ${corsClass}">${corsLabel}</span>
          ${(img.sources || []).slice(0, 2).map((s) => `<span class="badge-tag">${s}</span>`).join('')}
        </div>
      </div>`;

    const thumbWrap = card.querySelector('.image-thumb-wrap');
    appendThumbnail(thumbWrap, img);

    const checkbox = card.querySelector('input[type="checkbox"]');
    checkbox.addEventListener('change', (e) => {
      e.stopPropagation();
      toggleSelect(img.url, checkbox.checked);
    });

    card.addEventListener('click', (e) => {
      if (e.target.tagName === 'INPUT') return;
      checkbox.checked = !checkbox.checked;
      toggleSelect(img.url, checkbox.checked);
    });

    fragment.appendChild(card);
  }

  els.imageList.innerHTML = '';
  els.imageList.appendChild(fragment);
}

function appendThumbnail(container, img) {
  const thumb = document.createElement('img');
  thumb.className = 'image-thumb';
  thumb.src = img.url;
  thumb.alt = '';
  thumb.loading = 'lazy';
  thumb.decoding = 'async';
  thumb.addEventListener('error', () => {
    const placeholder = document.createElement('div');
    placeholder.className = 'image-thumb-placeholder';
    placeholder.textContent = img.sameOrigin ? '加载失败' : '跨域\n预览受限';
    thumb.replaceWith(placeholder);
  });
  container.appendChild(thumb);
}

function truncateUrl(url, max = 60) {
  if (url.length <= max) return url;
  return url.slice(0, max - 3) + '...';
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, '&#39;');
}

function toggleSelect(url, selected) {
  if (selected) state.selected.add(url);
  else state.selected.delete(url);
  applyFilters();
}

function selectAll() {
  for (const img of state.filteredImages) state.selected.add(img.url);
  applyFilters();
}

function deselectAll() {
  state.selected.clear();
  applyFilters();
}

function getSelectedImages() {
  return state.allImages.filter((img) => state.selected.has(img.url));
}

async function scanCurrentTab() {
  state.scanning = true;
  els.btnRescan.disabled = true;
  els.imageList.innerHTML = `
    <div class="loading">
      <div class="spinner"></div>
      <p>正在扫描页面图片…</p>
    </div>`;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab?.id) throw new Error('无法获取当前标签页');
    if (tab.url?.startsWith('chrome://') || tab.url?.startsWith('chrome-extension://') || tab.url?.startsWith('edge://')) {
      throw new Error('无法在浏览器内部页面上扫描图片');
    }

    state.tabId = tab.id;
    state.tabTitle = tab.title || 'page';
    state.pageUrl = tab.url || '';

    els.pageInfo.textContent = tab.title || tab.url || '';

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js']
    });

    const response = await chrome.tabs.sendMessage(tab.id, { type: 'SCAN_IMAGES' });

    if (!response?.ok) throw new Error(response?.error || '扫描失败');

    state.allImages = response.data.images || [];
    state.pageUrl = response.data.pageUrl || state.pageUrl;

    await chrome.runtime.sendMessage({
      type: 'UPDATE_BADGE',
      count: state.allImages.length,
      tabId: tab.id
    });

    showToast(`扫描完成，找到 ${state.allImages.length} 张图片`);
  } catch (err) {
    els.pageInfo.textContent = '扫描失败';
    els.imageList.innerHTML = `
      <div class="error-state">
        <p>扫描失败</p>
        <p style="font-size:11px;color:var(--color-gray-400)">${escapeHtml(err.message || String(err))}</p>
      </div>`;
    state.allImages = [];
  } finally {
    state.scanning = false;
    els.btnRescan.disabled = false;
    applyFilters();
  }
}

async function downloadSelected() {
  const images = getSelectedImages();
  if (!images.length) return;

  els.btnDownload.disabled = true;
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'DOWNLOAD_IMAGES',
      images,
      tabTitle: state.tabTitle
    });

    if (!response?.ok) throw new Error(response?.error || '下载失败');

    const ok = response.results.filter((r) => r.success).length;
    const fail = response.results.length - ok;
    showToast(fail ? `已下载 ${ok} 张，${fail} 张失败` : `已成功下载 ${ok} 张图片`);
  } catch (err) {
    showToast(`下载失败: ${err.message}`);
  } finally {
    els.btnDownload.disabled = state.selected.size === 0;
  }
}

async function copySelectedUrls() {
  const urls = getSelectedImages().map((img) => img.url);
  if (!urls.length) return;

  try {
    await navigator.clipboard.writeText(urls.join('\n'));
    showToast(`已复制 ${urls.length} 个 URL`);
  } catch {
    showToast('复制失败，请检查权限');
  }
}

function exportJson() {
  const data = state.filteredImages.map((img) => ({
    url: img.url,
    alt: img.alt,
    width: img.width,
    height: img.height,
    format: img.format,
    fileSize: img.fileSize,
    sameOrigin: img.sameOrigin,
    corsAccessible: img.corsAccessible,
    sources: img.sources,
    pageUrl: state.pageUrl
  }));

  downloadBlob(
    JSON.stringify(data, null, 2),
    'application/json',
    `images-${Date.now()}.json`
  );
  showToast(`已导出 ${data.length} 条 JSON 记录`);
}

function exportCsv() {
  const headers = ['url', 'alt', 'width', 'height', 'format', 'fileSize', 'sameOrigin', 'corsAccessible', 'sources', 'pageUrl'];
  const rows = state.filteredImages.map((img) =>
    headers.map((h) => {
      let val = img[h];
      if (h === 'sources') val = (img.sources || []).join(';');
      if (h === 'pageUrl') val = state.pageUrl;
      val = val ?? '';
      return `"${String(val).replace(/"/g, '""')}"`;
    }).join(',')
  );

  const csv = [headers.join(','), ...rows].join('\n');
  downloadBlob(csv, 'text/csv;charset=utf-8', `images-${Date.now()}.csv`);
  showToast(`已导出 ${state.filteredImages.length} 条 CSV 记录`);
}

function downloadBlob(content, mime, filename) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function loadPreferences() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_PREFERENCES' });
    if (!response?.ok) return;
    const p = response.preferences;
    els.minWidth.value = p.minWidth ?? 0;
    els.minHeight.value = p.minHeight ?? 0;
    els.domainFilter.value = p.domainFilter ?? 'all';
    els.searchInput.value = p.searchQuery ?? '';
    els.sortBy.value = p.sortBy ?? 'size-desc';

    if (p.formats?.length) {
      $$('#format-filters input').forEach((cb) => {
        cb.checked = p.formats.includes(cb.value);
      });
    }
  } catch {
    /* preferences optional */
  }
}

function savePreferences() {
  chrome.runtime.sendMessage({
    type: 'SAVE_PREFERENCES',
    preferences: getFilters()
  }).catch(() => {});
}

function bindEvents() {
  els.btnRescan.addEventListener('click', scanCurrentTab);
  els.btnSelectAll.addEventListener('click', selectAll);
  els.btnDeselect.addEventListener('click', deselectAll);
  els.btnDownload.addEventListener('click', downloadSelected);
  els.btnCopy.addEventListener('click', copySelectedUrls);
  els.btnExportJson.addEventListener('click', exportJson);
  els.btnExportCsv.addEventListener('click', exportCsv);

  els.searchInput.addEventListener('input', debounce(applyFilters, 200));
  els.minWidth.addEventListener('input', debounce(applyFilters, 300));
  els.minHeight.addEventListener('input', debounce(applyFilters, 300));
  els.domainFilter.addEventListener('change', applyFilters);
  els.sortBy.addEventListener('change', applyFilters);
  $$('#format-filters input').forEach((cb) => cb.addEventListener('change', applyFilters));
}

function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

async function init() {
  bindEvents();
  await loadPreferences();
  await scanCurrentTab();
}

init();
