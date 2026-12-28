const STORAGE_KEY = 'csale_staged_vinted_item';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderPopup(item) {
  const container = document.getElementById('staged-container');
  if (!container) return;

  if (!item) {
    container.innerHTML = `
      <div class="card">
        <div style="font-weight: 700; font-size: 12px; color: #0f766e;">✓ Connected &amp; Ready</div>
        <div class="sub" style="margin-top: 4px;">
          No item staged yet. Open any Vinted item on Step 3 in Closet Sale Toolbox and click
          <strong>Send Photos &amp; Text to Vinted</strong>!
        </div>
      </div>
    `;
    return;
  }

  const photos = Array.isArray(item.photos) ? item.photos : [];
  const cover = photos[0]?.dataUrl || '';
  container.innerHTML = `
    <div class="card">
      <div class="staged-row">
        ${cover ? `<img class="thumb" src="${cover}" alt="Cover" />` : ''}
        <div style="min-width: 0; flex: 1;">
          <div style="font-size: 11px; font-weight: 700; color: #0f766e;">
            Ready to Fill · ${escapeHtml(item.itemCode || 'ITEM')}
          </div>
          <div style="font-weight: 700; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
            ${escapeHtml(item.title || 'Untitled Item')}
          </div>
          <div class="sub">
            ${photos.length} photo${photos.length === 1 ? '' : 's'}${
              item.listingPrice ? ` · $${Math.round(Number(item.listingPrice))}` : ''
            }
          </div>
        </div>
      </div>
      <a
        class="btn btn-primary"
        href="https://www.vinted.com/items/new"
        target="_blank"
        rel="noopener noreferrer"
      >
        Open Vinted &amp; Fill ↗
      </a>
      <button type="button" id="btn-clear" class="btn-clear">Clear staged item</button>
    </div>
  `;

  const clearBtn = document.getElementById('btn-clear');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'CSALE_VINTED_CLEAR_STAGED' }, () => {
        renderPopup(null);
      });
    });
  }
}

chrome.storage.local.get([STORAGE_KEY], (res) => {
  renderPopup(res?.[STORAGE_KEY] || null);
});
