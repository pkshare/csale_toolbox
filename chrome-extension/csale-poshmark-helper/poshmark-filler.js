(() => {
  const STORAGE_KEY = 'csale_staged_poshmark_item';
  const HOST_ID = 'csale-poshmark-helper-root';

  let currentItem = null;
  let lastFillReport = null;
  let isMinimized = false;
  let hostEl = null;
  let shadowRoot = null;

  function isListingPage() {
    const p = window.location.pathname.toLowerCase();
    return p.includes('/create-listing') || p.includes('/edit-listing');
  }

  function dataUrlToFile(dataUrl, filename) {
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl || '');
    if (!match) return null;
    try {
      const mime = match[1];
      const binary = atob(match[2]);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new File([bytes], filename, { type: mime });
    } catch {
      return null;
    }
  }

  function setNativeFieldValue(el, value) {
    if (!el) return false;
    const isTextarea = el.tagName === 'TEXTAREA';
    const proto = isTextarea ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    el.focus();
    if (descriptor && typeof descriptor.set === 'function') {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  function isVisible(el) {
    if (!el || el.disabled) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findInputBySelectors(selectors, predicate) {
    for (const sel of selectors) {
      const matches = Array.from(document.querySelectorAll(sel));
      for (const el of matches) {
        if (!isVisible(el)) continue;
        if (!predicate || predicate(el)) return el;
      }
    }
    return null;
  }

  function findInputNearLabel(labelRegex, tagNames = ['INPUT', 'TEXTAREA']) {
    const labels = Array.from(document.querySelectorAll('label, h4, h5, span, div'));
    for (const node of labels) {
      if (node.children.length > 2) continue;
      const txt = (node.textContent || '').trim();
      if (!txt || txt.length > 60 || !labelRegex.test(txt)) continue;

      if (node.tagName === 'LABEL' && node.htmlFor) {
        const linked = document.getElementById(node.htmlFor);
        if (linked && tagNames.includes(linked.tagName) && isVisible(linked)) return linked;
      }

      const container = node.closest('section, .form__group, .listing-editor__section, div');
      if (container) {
        for (const tag of tagNames) {
          const found = Array.from(container.querySelectorAll(tag)).find((el) => isVisible(el));
          if (found) return found;
        }
      }
    }
    return null;
  }

  function findPhotoFileInput() {
    const candidates = Array.from(document.querySelectorAll('input[type="file"]')).filter(
      (el) => !el.disabled
    );
    if (!candidates.length) return null;

    // Prefer inputs accepting images and allowing multiple files (Poshmark's main photo uploader)
    const imageMulti = candidates.find(
      (el) => /image/i.test(el.accept || '') && el.multiple
    );
    if (imageMulti) return imageMulti;

    const imageAny = candidates.find((el) => /image/i.test(el.accept || ''));
    if (imageAny) return imageAny;

    return candidates[0];
  }

  function attachPhotosToPoshmark(photos) {
    if (!Array.isArray(photos) || photos.length === 0) {
      return { ok: false, count: 0, note: 'No photos staged' };
    }

    const fileInput = findPhotoFileInput();
    if (!fileInput) {
      return {
        ok: false,
        count: 0,
        note: 'Photo box not found yet — use Download Photos below and drag them in.',
      };
    }

    const files = photos
      .map((p, idx) => dataUrlToFile(p.dataUrl, p.filename || `photo_${idx + 1}.jpg`))
      .filter(Boolean);

    if (!files.length) {
      return { ok: false, count: 0, note: 'Could not decode staged photos.' };
    }

    try {
      const dt = new DataTransfer();
      const filesToAttach = fileInput.multiple ? files : [files[0]];
      for (const f of filesToAttach) {
        dt.items.add(f);
      }
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
      fileInput.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));

      return {
        ok: true,
        count: filesToAttach.length,
        total: files.length,
        note:
          filesToAttach.length < files.length
            ? `Attached cover photo (1 of ${files.length}) — click Download Photos below to add the rest.`
            : `Attached ${filesToAttach.length} photo${filesToAttach.length === 1 ? '' : 's'}! If Poshmark pops up a crop window, click Apply.`,
      };
    } catch {
      return {
        ok: false,
        count: 0,
        note: 'Poshmark blocked automatic photo attach — click Download Photos below and drag them in.',
      };
    }
  }

  function fillPoshmarkForm(item) {
    const filled = [];
    const manual = [];

    // 1. Photos
    if (Array.isArray(item.photos) && item.photos.length > 0) {
      const photoRes = attachPhotosToPoshmark(item.photos);
      if (photoRes.ok) {
        filled.push(photoRes.note);
      } else {
        manual.push(photoRes.note);
      }
    }

    // 2. Title (max 80 chars on Poshmark)
    if (item.title) {
      const titleInput =
        findInputBySelectors([
          'input[data-vv-name="title"]',
          'input[placeholder*="What are you selling" i]',
          'input[name="title"]',
          'input[aria-label*="title" i]',
          'input[maxlength="80"]',
        ]) || findInputNearLabel(/^title\b/i, ['INPUT']);

      if (titleInput && setNativeFieldValue(titleInput, String(item.title).slice(0, 80))) {
        filled.push('Title filled');
      } else {
        manual.push('Title (use Copy Title below)');
      }
    }

    // 3. Description
    if (item.description) {
      const descInput =
        findInputBySelectors([
          'textarea[data-vv-name="description"]',
          'textarea[placeholder*="Describe" i]',
          'textarea[name="description"]',
          'textarea[aria-label*="description" i]',
          'textarea',
        ]) || findInputNearLabel(/^description\b/i, ['TEXTAREA']);

      if (descInput && setNativeFieldValue(descInput, String(item.description))) {
        filled.push('Description filled');
      } else {
        manual.push('Description (use Copy Description below)');
      }
    }

    // 4. Brand
    if (item.brand) {
      const brandInput =
        findInputBySelectors([
          'input[data-vv-name="brand"]',
          'input[placeholder*="Enter the Brand" i]',
          'input[placeholder*="brand" i]',
          'input[name="brand"]',
        ]) || findInputNearLabel(/^brand\b/i, ['INPUT']);

      if (brandInput && setNativeFieldValue(brandInput, String(item.brand))) {
        filled.push(`Brand (${item.brand})`);
      } else {
        manual.push(`Brand: ${item.brand}`);
      }
    }

    // 5. Listing Price (never invent Original Retail Price!)
    if (item.listingPrice && Number(item.listingPrice) > 0) {
      const priceStr = String(Math.round(Number(item.listingPrice)));
      const priceInput =
        findInputBySelectors([
          'input[data-vv-name="listingPrice"]',
          'input[data-vv-name="price"]',
          'input[placeholder*="Listing Price" i]',
          'input[name="listingPrice"]',
          'input[aria-label*="Listing Price" i]',
        ]) || findInputNearLabel(/listing price/i, ['INPUT']);

      if (priceInput && setNativeFieldValue(priceInput, priceStr)) {
        filled.push(`Listing Price ($${priceStr})`);
      } else {
        manual.push(`Listing Price: $${priceStr}`);
      }
    }

    return { filled, manual };
  }

  async function downloadAllPhotos(item) {
    if (!Array.isArray(item?.photos) || !item.photos.length) return;
    for (let i = 0; i < item.photos.length; i += 1) {
      const p = item.photos[i];
      const file = dataUrlToFile(p.dataUrl, p.filename || `photo_${i + 1}.jpg`);
      if (!file) continue;
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      if (i < item.photos.length - 1) {
        await new Promise((r) => window.setTimeout(r, 260));
      }
    }
  }

  async function copyText(text) {
    if (!text) return false;
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function removeWidget() {
    if (hostEl && hostEl.parentNode) {
      hostEl.parentNode.removeChild(hostEl);
    }
    hostEl = null;
    shadowRoot = null;
  }

  function ensureWidget() {
    if (!isListingPage() || !currentItem) {
      removeWidget();
      return;
    }

    if (!hostEl) {
      hostEl = document.createElement('div');
      hostEl.id = HOST_ID;
      hostEl.style.position = 'fixed';
      hostEl.style.right = '18px';
      hostEl.style.bottom = '18px';
      hostEl.style.zIndex = '2147483640';
      hostEl.style.fontFamily =
        '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      shadowRoot = hostEl.attachShadow({ mode: 'open' });
      document.body.appendChild(hostEl);
    }

    renderWidget();
  }

  function renderWidget() {
    if (!shadowRoot || !currentItem) return;
    const item = currentItem;
    const photos = Array.isArray(item.photos) ? item.photos : [];
    const coverSrc = photos[0]?.dataUrl || '';

    const quickFacts = [
      item.category && `Category: ${item.category}`,
      item.size && `Size: ${item.size}`,
      item.color && `Color: ${item.color}`,
      item.condition && `Condition: ${item.condition}`,
      item.listingPrice ? `Asking: $${Math.round(Number(item.listingPrice))}` : '',
    ].filter(Boolean);

    shadowRoot.innerHTML = `
      <style>
        * { box-sizing: border-box; }
        .card {
          width: 344px;
          max-width: calc(100vw - 28px);
          background: #ffffff;
          border: 2px solid #065f46;
          border-radius: 16px;
          box-shadow: 0 18px 40px rgba(0, 0, 0, 0.22);
          color: #1c1917;
          overflow: hidden;
          font-size: 13px;
          line-height: 1.4;
        }
        .header {
          background: #065f46;
          color: #ffffff;
          padding: 10px 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .header-title {
          font-weight: 700;
          font-size: 13px;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .badge {
          background: rgba(255,255,255,0.2);
          border-radius: 999px;
          padding: 2px 7px;
          font-size: 11px;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        }
        .icon-btn {
          background: rgba(255,255,255,0.16);
          border: none;
          color: #ffffff;
          border-radius: 8px;
          padding: 4px 8px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        .icon-btn:hover { background: rgba(255,255,255,0.28); }
        .body { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
        .preview { display: flex; gap: 10px; align-items: center; }
        .thumb {
          width: 52px;
          height: 52px;
          border-radius: 10px;
          object-fit: cover;
          border: 1px solid #e7e5e4;
          background: #f5f5f4;
          flex-shrink: 0;
        }
        .item-title {
          font-weight: 700;
          font-size: 13px;
          color: #0c0a09;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .sub { font-size: 11px; color: #57534e; margin-top: 2px; }
        .primary-btn {
          width: 100%;
          background: #065f46;
          color: #ffffff;
          border: none;
          border-radius: 11px;
          padding: 11px 14px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.15s;
        }
        .primary-btn:hover { background: #064e3b; }
        .row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
        .sec-btn {
          background: #f5f5f4;
          color: #292524;
          border: 1px solid #d6d3d1;
          border-radius: 9px;
          padding: 7px 8px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          text-align: center;
        }
        .sec-btn:hover { background: #e7e5e4; }
        .report {
          background: #ecfdf5;
          border: 1px solid #a7f3d0;
          border-radius: 10px;
          padding: 8px 10px;
          font-size: 11px;
          color: #064e3b;
        }
        .report ul { margin: 4px 0 0 16px; padding: 0; }
        .manual {
          background: #fffbeb;
          border: 1px solid #fcd34d;
          border-radius: 10px;
          padding: 8px 10px;
          font-size: 11px;
          color: #78350f;
        }
        .chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
        .chip {
          background: #ffffff;
          border: 1px solid #e7e5e4;
          border-radius: 999px;
          padding: 2px 8px;
          font-size: 11px;
          color: #44403c;
        }
        .foot {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 11px;
          color: #78716c;
          border-top: 1px solid #f5f5f4;
          padding-top: 8px;
        }
        .clear-link {
          background: none;
          border: none;
          color: #9f1239;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          padding: 0;
        }
        .clear-link:hover { text-decoration: underline; }
        .pill-min {
          background: #065f46;
          color: #ffffff;
          border: 2px solid #ffffff;
          border-radius: 999px;
          padding: 10px 14px;
          font-size: 12px;
          font-weight: 700;
          box-shadow: 0 10px 26px rgba(0,0,0,0.25);
          cursor: pointer;
        }
      </style>
      ${
        isMinimized
          ? `<button class="pill-min" id="btn-expand">Closet Sale Helper · ${escapeHtml(
              item.itemCode || 'Ready'
            )} ▲</button>`
          : `
      <div class="card">
        <div class="header">
          <div class="header-title">
            <span>Closet Sale Helper</span>
            <span class="badge">${escapeHtml(item.itemCode || 'ITEM')}</span>
          </div>
          <button class="icon-btn" id="btn-min">Hide</button>
        </div>

        <div class="body">
          <div class="preview">
            ${coverSrc ? `<img class="thumb" src="${coverSrc}" alt="Cover" />` : ''}
            <div style="min-width:0;flex:1;">
              <div class="item-title">${escapeHtml(item.title || 'Untitled Item')}</div>
              <div class="sub">
                ${photos.length} photo${photos.length === 1 ? '' : 's'} ready${
                  item.listingPrice ? ` · Asking $${Math.round(Number(item.listingPrice))}` : ''
                }
              </div>
            </div>
          </div>

          <button class="primary-btn" id="btn-fill">
            Fill Photos &amp; Text Into Poshmark
          </button>

          ${
            lastFillReport
              ? `
            ${
              lastFillReport.filled.length
                ? `<div class="report">
                    <strong>✓ Filled for you:</strong>
                    <ul>${lastFillReport.filled.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>
                  </div>`
                : ''
            }
            ${
              lastFillReport.manual.length
                ? `<div class="manual">
                    <strong>Quick manual step:</strong> ${lastFillReport.manual
                      .map((m) => escapeHtml(m))
                      .join(' · ')}
                  </div>`
                : ''
            }
          `
              : ''
          }

          ${
            quickFacts.length
              ? `
            <div style="background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;padding:8px 10px;">
              <div style="font-size:11px;font-weight:700;color:#44403c;">
                Quick picks left on Poshmark (pick dropdowns + Original Price):
              </div>
              <div class="chips">
                ${quickFacts.map((q) => `<span class="chip">${escapeHtml(q)}</span>`).join('')}
              </div>
            </div>
          `
              : ''
          }

          <div class="row">
            <button class="sec-btn" id="btn-dl-photos" ${photos.length === 0 ? 'disabled' : ''}>
              Download ${photos.length} Photo${photos.length === 1 ? '' : 's'}
            </button>
            <button class="sec-btn" id="btn-copy-title">Copy Title</button>
            <button class="sec-btn" id="btn-copy-desc">Copy Description</button>
            <button class="sec-btn" id="btn-copy-tags" ${!item.tags ? 'disabled' : ''}>
              Copy Tags
            </button>
          </div>

          <div class="foot">
            <span>Review &amp; click List yourself</span>
            <button class="clear-link" id="btn-clear">Clear item</button>
          </div>
        </div>
      </div>`
      }
    `;

    const bind = (id, fn) => {
      const el = shadowRoot.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };

    bind('btn-min', () => {
      isMinimized = true;
      renderWidget();
    });
    bind('btn-expand', () => {
      isMinimized = false;
      renderWidget();
    });
    bind('btn-fill', () => {
      lastFillReport = fillPoshmarkForm(currentItem);
      renderWidget();
    });
    bind('btn-dl-photos', () => {
      void downloadAllPhotos(currentItem);
    });
    bind('btn-copy-title', async (e) => {
      if (await copyText(currentItem.title || '')) {
        e.target.textContent = 'Copied Title ✓';
        window.setTimeout(() => renderWidget(), 1500);
      }
    });
    bind('btn-copy-desc', async (e) => {
      if (await copyText(currentItem.description || '')) {
        e.target.textContent = 'Copied Desc ✓';
        window.setTimeout(() => renderWidget(), 1500);
      }
    });
    bind('btn-copy-tags', async (e) => {
      if (await copyText(currentItem.tags || '')) {
        e.target.textContent = 'Copied Tags ✓';
        window.setTimeout(() => renderWidget(), 1500);
      }
    });
    bind('btn-clear', () => {
      chrome.runtime.sendMessage({ type: 'CSALE_CLEAR_STAGED' }, () => {
        currentItem = null;
        lastFillReport = null;
        removeWidget();
      });
    });
  }

  function loadStagedItem() {
    try {
      chrome.storage.local.get([STORAGE_KEY], (res) => {
        currentItem = res?.[STORAGE_KEY] || null;
        ensureWidget();
      });
    } catch {
      // Ignore if extension context invalidated
    }
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && STORAGE_KEY in changes) {
      currentItem = changes[STORAGE_KEY].newValue || null;
      lastFillReport = null;
      isMinimized = false;
      ensureWidget();
    }
  });

  // Watch SPA route changes on Poshmark (e.g. login redirect -> /create-listing)
  let lastPath = window.location.pathname;
  window.setInterval(() => {
    if (window.location.pathname !== lastPath) {
      lastPath = window.location.pathname;
      ensureWidget();
    }
  }, 800);

  loadStagedItem();
})();
