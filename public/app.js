/* ═══════════════════════════════════════════════════════════════════════════
   Video Downloader — Frontend Logic
   ═══════════════════════════════════════════════════════════════════════════ */

(() => {
  'use strict';

  // ─── DOM References ─────────────────────────────────────────────────────
  const $ = (sel) => document.querySelector(sel);
  const urlInput        = $('#url-input');
  const btnClear        = $('#btn-clear');
  const btnFetch        = $('#btn-fetch');
  const loaderSection   = $('#loader-section');
  const infoCard        = $('#info-card');
  const infoThumbnail   = $('#info-thumbnail');
  const infoDuration    = $('#info-duration');
  const infoTitle       = $('#info-title');
  const infoExtractor   = $('#info-extractor');
  const infoUploader    = $('#info-uploader');
  const qualitySelect   = $('#quality-select');
  const btnDownload     = $('#btn-download');
  const progressSection = $('#progress-section');
  const progressStatus  = $('#progress-status');
  const progressPercent = $('#progress-percent');
  const progressBarFill = $('#progress-bar-fill');
  const progressBarGlow = $('#progress-bar-glow');
  const progressSpeed   = $('#progress-speed');
  const progressEta     = $('#progress-eta');
  const progressSize    = $('#progress-size');
  const completeSection = $('#complete-section');
  const completeFilename = $('#complete-filename');
  const btnOpenFile     = $('#btn-open-file');
  const btnOpenFolder   = $('#btn-open-folder');
  const btnNewDownload  = $('#btn-new-download');
  const historyList     = $('#history-list');
  const historyEmpty    = $('#history-empty');
  const btnClearHistory = $('#btn-clear-history');
  const errorSection    = $('#error-section');
  const errorMessage    = $('#error-message');
  const btnErrorRetry   = $('#btn-error-retry');

  // ─── State ──────────────────────────────────────────────────────────────
  let currentUrl = '';
  let selectedQuality = 'best';
  let lastDownload = null;

  const HISTORY_KEY = 'videodl_history';

  // ─── SVG Icons ──────────────────────────────────────────────────────────
  const ICON_MONITOR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>';
  const ICON_MUSIC   = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
  const ICON_CROWN   = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 4l3 12h14l3-12-5 4-5-4-5 4z"/><path d="M5 16v2a2 2 0 002 2h10a2 2 0 002-2v-2"/></svg>';

  // ─── Init ───────────────────────────────────────────────────────────────
  renderHistory();
  urlInput.focus();

  // ─── URL Input Handling ─────────────────────────────────────────────────
  urlInput.addEventListener('input', () => {
    const hasValue = urlInput.value.trim().length > 0;
    btnClear.classList.toggle('visible', hasValue);
  });

  urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && urlInput.value.trim()) {
      fetchInfo();
    }
  });

  btnClear.addEventListener('click', () => {
    urlInput.value = '';
    btnClear.classList.remove('visible');
    urlInput.focus();
  });

  btnFetch.addEventListener('click', fetchInfo);

  // ─── Quality Selection (delegated) ─────────────────────────────────────
  qualitySelect.addEventListener('click', (e) => {
    const btn = e.target.closest('.quality-btn');
    if (!btn) return;
    qualitySelect.querySelectorAll('.quality-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedQuality = btn.dataset.quality;
  });

  // ─── Download Button ───────────────────────────────────────────────────
  btnDownload.addEventListener('click', startDownload);

  // ─── Complete Section Buttons ───────────────────────────────────────────
  btnOpenFile.addEventListener('click', () => {
    if (lastDownload?.filepath) {
      fetch('/api/open-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filepath: lastDownload.filepath }),
      });
    }
  });

  btnOpenFolder.addEventListener('click', () => {
    fetch('/api/open-folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filepath: lastDownload?.filepath || '' }),
    });
  });

  btnNewDownload.addEventListener('click', resetToStart);

  btnClearHistory.addEventListener('click', () => {
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
  });

  btnErrorRetry.addEventListener('click', () => {
    if (currentUrl) {
      urlInput.value = currentUrl;
      btnClear.classList.add('visible');
    }
    showOnly('input');
    urlInput.focus();
  });

  // ─── Build Quality Buttons ─────────────────────────────────────────────
  function buildQualityButtons(qualities) {
    selectedQuality = 'best';

    // "Best" is always first
    let html = `<button class="quality-btn active" data-quality="best">${ICON_CROWN}<span>Best</span></button>`;

    // Dynamic resolution buttons
    if (qualities && qualities.length > 0) {
      for (const q of qualities) {
        const isHD = q.height >= 1080;
        html += `<button class="quality-btn${isHD ? ' quality-btn--hd' : ''}" data-quality="${q.height}">${ICON_MONITOR}<span>${q.label}</span></button>`;
      }
    } else {
      // Fallback if no format info returned
      html += `<button class="quality-btn" data-quality="720">${ICON_MONITOR}<span>720p</span></button>`;
    }

    // Audio qualities
    html += `<button class="quality-btn" data-quality="audio-320">${ICON_MUSIC}<span>MP3 (320k)</span></button>`;
    html += `<button class="quality-btn" data-quality="audio-192">${ICON_MUSIC}<span>MP3 (192k)</span></button>`;
    html += `<button class="quality-btn" data-quality="audio-128">${ICON_MUSIC}<span>MP3 (128k)</span></button>`;

    qualitySelect.innerHTML = html;
  }

  // ─── Fetch Video Info ───────────────────────────────────────────────────
  async function fetchInfo() {
    const url = urlInput.value.trim();
    if (!url) return;

    currentUrl = url;
    showOnly('loader');
    btnFetch.disabled = true;

    try {
      const res = await fetch('/api/info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to fetch video info');
      }

      const info = await res.json();

      // Populate info card
      infoThumbnail.src = info.thumbnail || '';
      infoThumbnail.alt = info.title;
      infoDuration.textContent = info.duration_string || '0:00';
      infoTitle.textContent = info.title;
      infoExtractor.textContent = info.extractor || 'Unknown';
      infoUploader.textContent = info.uploader || '';

      // Build dynamic quality buttons
      buildQualityButtons(info.qualities);

      showOnly('info');
    } catch (err) {
      showError(err.message);
    } finally {
      btnFetch.disabled = false;
    }
  }

  // ─── Start Download ────────────────────────────────────────────────────
  function startDownload() {
    if (!currentUrl) return;

    showOnly('progress');
    resetProgress();

    const params = new URLSearchParams({ url: currentUrl, quality: selectedQuality });
    const evtSource = new EventSource(`/api/download?${params}`);

    evtSource.addEventListener('status', (e) => {
      const data = JSON.parse(e.data);
      progressStatus.textContent = data.message || data.stage;
    });

    evtSource.addEventListener('progress', (e) => {
      const data = JSON.parse(e.data);
      const pct = Math.min(data.percent || 0, 100);

      progressPercent.textContent = `${pct.toFixed(1)}%`;
      progressBarFill.style.width = `${pct}%`;
      progressBarGlow.style.width = `${pct}%`;
      progressSpeed.textContent = data.speed || '-- MB/s';
      progressEta.textContent = data.eta ? `ETA ${data.eta}` : 'ETA --:--';
      progressSize.textContent = data.size || '-- MB';
    });

    evtSource.addEventListener('complete', (e) => {
      const data = JSON.parse(e.data);
      evtSource.close();

      lastDownload = {
        filename: data.filename,
        filepath: data.filepath,
      };

      addToHistory({
        filename: data.filename,
        filepath: data.filepath,
        quality: selectedQuality,
        url: currentUrl,
        date: new Date().toISOString(),
      });

      completeFilename.textContent = data.filename;
      showOnly('complete');
    });

    evtSource.addEventListener('error', (e) => {
      if (e.data) {
        const data = JSON.parse(e.data);
        progressStatus.textContent = `Error: ${data.message}`;
        progressStatus.style.color = 'var(--accent-pink)';
      }
    });

    evtSource.onerror = () => {
      evtSource.close();
    };
  }

  // ─── UI State Management ────────────────────────────────────────────────
  function showOnly(section) {
    loaderSection.classList.add('hidden');
    infoCard.classList.add('hidden');
    progressSection.classList.add('hidden');
    completeSection.classList.add('hidden');
    errorSection.classList.add('hidden');

    switch (section) {
      case 'loader':
        loaderSection.classList.remove('hidden');
        break;
      case 'info':
        infoCard.classList.remove('hidden');
        break;
      case 'progress':
        progressSection.classList.remove('hidden');
        break;
      case 'complete':
        completeSection.classList.remove('hidden');
        break;
      case 'error':
        errorSection.classList.remove('hidden');
        break;
      case 'input':
      default:
        break;
    }
  }

  function showError(message) {
    errorMessage.textContent = message;
    showOnly('error');
  }

  function resetProgress() {
    progressPercent.textContent = '0%';
    progressBarFill.style.width = '0%';
    progressBarGlow.style.width = '0%';
    progressSpeed.textContent = '-- MB/s';
    progressEta.textContent = 'ETA --:--';
    progressSize.textContent = '-- MB';
    progressStatus.textContent = 'Initializing...';
    progressStatus.style.color = '';
  }

  function resetToStart() {
    currentUrl = '';
    lastDownload = null;
    urlInput.value = '';
    btnClear.classList.remove('visible');
    showOnly('input');
    urlInput.focus();
  }

  // ─── History Management ─────────────────────────────────────────────────
  function getHistory() {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
    } catch {
      return [];
    }
  }

  function addToHistory(item) {
    const history = getHistory();
    const filtered = history.filter(h => h.filepath !== item.filepath);
    filtered.unshift(item);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(filtered.slice(0, 20)));
    renderHistory();
  }

  function renderHistory() {
    const history = getHistory();

    if (history.length === 0) {
      historyList.classList.add('hidden');
      historyEmpty.classList.remove('hidden');
      return;
    }

    historyList.classList.remove('hidden');
    historyEmpty.classList.add('hidden');

    historyList.innerHTML = history.map((item, i) => `
      <div class="history-item" data-index="${i}">
        <div class="history-item__icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            ${item.quality === 'audio'
              ? '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'
              : '<polygon points="5 3 19 12 5 21 5 3"/>'}
          </svg>
        </div>
        <div class="history-item__info">
          <div class="history-item__name" title="${escapeHtml(item.filename)}">${escapeHtml(item.filename)}</div>
          <div class="history-item__date">${formatDate(item.date)}</div>
        </div>
        <div class="history-item__actions">
          <button class="history-item__btn" title="Open file" onclick="openHistoryFile(${i})">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
          </button>
          <button class="history-item__btn" title="Open folder" onclick="openHistoryFolder(${i})">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          </button>
        </div>
      </div>
    `).join('');
  }

  // ─── History Actions (global scope for inline onclick) ──────────────────
  window.openHistoryFile = (index) => {
    const history = getHistory();
    if (history[index]?.filepath) {
      fetch('/api/open-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filepath: history[index].filepath }),
      });
    }
  };

  window.openHistoryFolder = (index) => {
    const history = getHistory();
    if (history[index]?.filepath) {
      fetch('/api/open-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filepath: history[index].filepath }),
      });
    }
  };

  // ─── Helpers ────────────────────────────────────────────────────────────
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function formatDate(isoString) {
    try {
      const d = new Date(isoString);
      const now = new Date();
      const diff = now - d;

      if (diff < 60000) return 'Just now';
      if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
      if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;

      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }

})();
