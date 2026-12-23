// Floating Shadow DOM panel injected automatically on Azure Bastion tabs when autoShowOnBastion is enabled.
(() => {
  const HOST_ID = 'mydre-bastclip-floating-host';
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>
      :host { all: initial; font-family: system-ui, sans-serif; }
      .panel {
        width: 380px; background: #1e1e1e; color: #f3f3f3;
        border: 1px solid rgba(255,255,255,.16); border-radius: 8px;
        box-shadow: 0 8px 28px rgba(0,0,0,.45); font-size: 13px; overflow: hidden;
      }
      @media (prefers-color-scheme: light) {
        .panel { background: #ffffff; color: #1a1a1a; border-color: rgba(0,0,0,.15); }
      }
      .bar {
        display: flex; align-items: center; gap: 6px; padding: 8px 10px;
        background: #0063B1; color: #fff; cursor: move; user-select: none;
      }
      .bar strong { font-size: 13px; flex: 1; }
      .bar button {
        background: rgba(255,255,255,.18); color: #fff; border: 0; border-radius: 4px;
        padding: 2px 7px; cursor: pointer; font-size: 12px;
      }
      .bar button:hover { background: rgba(255,255,255,.32); }
      .body { padding: 10px; }
      .body.collapsed { display: none; }
      .mode { display: flex; gap: 6px; align-items: center; margin-bottom: 8px; }
      .mode select { flex: 1; font: inherit; padding: 3px; }
      textarea {
        width: 100%; box-sizing: border-box; height: 120px; resize: vertical;
        font: 12px ui-monospace, Consolas, monospace; padding: 6px;
      }
      .info { font-size: 11px; opacity: .75; margin: 5px 0; }
      .warn { font-size: 12px; color: #e81123; min-height: 1em; margin: 4px 0; }
      .row { display: flex; gap: 6px; align-items: center; }
      button.primary {
        padding: 6px 12px; border: 0; border-radius: 4px;
        background: #0063B1; color: #fff; cursor: pointer; font-weight: 600;
      }
      button.primary:disabled { opacity: .45; cursor: default; }
      button.stop { background: #C50F1F; display: none; }
      button.ghost {
        padding: 5px 9px; border: 1px solid rgba(128,128,128,.35); border-radius: 4px;
        background: transparent; color: inherit; cursor: pointer; font-size: 12px;
      }
      .toggles {
        display: flex; flex-direction: column; gap: 4px; margin-top: 8px;
        padding-top: 8px; border-top: 1px solid rgba(128,128,128,.25); font-size: 12px;
      }
      .toggles label { display: flex; align-items: center; gap: 6px; cursor: pointer; }
    </style>
    <div class="panel">
      <div class="bar" id="bar">
        <strong>myDRE BastClip <span id="ver" style="font-weight:400;opacity:.85;font-size:11px;"></span></strong>
        <button id="gear" title="Settings">⚙</button>
        <button id="min" title="Minimize">–</button>
        <button id="close" title="Close">×</button>
      </div>
      <div class="body" id="body">
        <label class="mode">Mode
          <select id="mode">
            <option value="block">Terminal block (Linux shell)</option>
            <option value="lines">Line by line (Windows / PowerShell)</option>
          </select>
        </label>
        <textarea id="text" spellcheck="false" placeholder="Paste text here (Ctrl+V) or click Paste"></textarea>
        <div class="info" id="info">0 chars</div>
        <div class="warn" id="warn"></div>
        <div class="row">
          <button id="go" class="primary" disabled>Type into session</button>
          <button id="stop" class="primary stop">Stop</button>
          <button id="paste" class="ghost">Paste</button>
          <button id="clear" class="ghost">Clear</button>
        </div>
        <div class="toggles">
          <label><input type="checkbox" id="direct-type"> Direct-type on next icon click</label>
          <label><input type="checkbox" id="auto-show"> Auto-show on Bastion session</label>
        </div>
      </div>
    </div>
  `;

  document.documentElement.appendChild(host);

  const $ = (id) => shadow.getElementById(id);
  const ver = chrome.runtime.getManifest?.().version;
  if (ver) $('ver').textContent = `v${ver}`;

  // Draggable header
  let dragging = false, ox = 0, oy = 0;
  $('bar').addEventListener('mousedown', (e) => {
    if (e.target.tagName === 'BUTTON') return;
    dragging = true;
    const rect = host.getBoundingClientRect();
    ox = e.clientX - rect.left;
    oy = e.clientY - rect.top;
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    host.style.left = `${Math.max(0, e.clientX - ox)}px`;
    host.style.top = `${Math.max(0, e.clientY - oy)}px`;
    host.style.right = 'auto';
  });
  window.addEventListener('mouseup', () => { dragging = false; });

  $('min').addEventListener('click', () => {
    const collapsed = $('body').classList.toggle('collapsed');
    $('min').textContent = collapsed ? '+' : '–';
  });
  $('close').addEventListener('click', () => host.remove());
  $('gear').addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'open-options' });
  });

  // Load settings
  chrome.storage.local.get(['settings', 'mode'], (res) => {
    const s = res?.settings || {};
    $('direct-type').checked = !!s.directTypeOnClick;
    $('auto-show').checked = s.autoShowOnBastion !== false;
    $('mode').value = res?.mode || s.defaultMode || 'block';
    updateInfo();
  });

  const saveToggle = (key, val) => {
    chrome.storage.local.get('settings', (res) => {
      const next = { ...(res?.settings || {}), [key]: val };
      chrome.storage.local.set({ settings: next });
    });
  };

  $('direct-type').addEventListener('change', () => saveToggle('directTypeOnClick', $('direct-type').checked));
  $('auto-show').addEventListener('change', () => saveToggle('autoShowOnBastion', $('auto-show').checked));
  $('mode').addEventListener('change', () => chrome.storage.local.set({ mode: $('mode').value }));

  const IS_SAFARI = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
  const withTimeout = (promise, ms) =>
    Promise.race([
      promise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
    ]);

  let lastClip = '';

  async function syncClipboard(showError = false) {
    // Don't overwrite while the user is actively typing in the textarea
    if (!showError && shadow.activeElement === $('text')) return;
    let clip = '';
    if (!IS_SAFARI || showError) {
      try {
        clip = await withTimeout(navigator.clipboard.readText(), showError ? 1500 : 300);
      } catch (_) { /* fall back to native clipboard */ }
    }
    if (!clip) {
      try {
        const native = await withTimeout(chrome.runtime.sendMessage({ type: 'read-clipboard' }), 400);
        if (native?.ok && native.text) clip = native.text;
      } catch (_) { /* ignore */ }
    }
    if (clip && (showError || clip !== lastClip)) {
      lastClip = clip;
      $('text').value = clip;
      $('warn').textContent = '';
      updateInfo();
    } else if (!clip && showError) {
      $('warn').textContent = 'Clipboard read blocked — press ⌘V / Ctrl+V in the box.';
    }
  }

  $('paste').addEventListener('click', () => syncClipboard(true));
  $('clear').addEventListener('click', () => {
    $('text').value = '';
    $('warn').textContent = '';
    updateInfo();
    $('text').focus();
  });

  // Auto-populate clipboard on load, when returning to the Bastion tab, or hovering the panel
  syncClipboard(false);
  window.addEventListener('focus', () => syncClipboard(false));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncClipboard(false);
  });
  host.addEventListener('mouseenter', () => syncClipboard(false));

  function updateInfo() {
    const len = $('text').value.length;
    const lines = len ? $('text').value.split('\n').length : 0;
    $('info').textContent = `${len} chars · ${lines} line(s)`;
    $('go').disabled = len === 0;
  }

  $('text').addEventListener('input', updateInfo);
  $('text').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); startTyping(); }
  });

  async function startTyping() {
    if ($('go').disabled) return;
    $('warn').textContent = '';
    $('go').disabled = true;
    $('stop').style.display = 'inline-block';
    const res = await chrome.runtime.sendMessage({
      type: 'type',
      text: $('text').value,
      mode: $('mode').value,
    });
    if (!res?.ok) {
      $('warn').textContent = res?.error || 'Failed to start.';
      $('go').disabled = false;
      $('stop').style.display = 'none';
    } else {
      // Minimize panel while typing so it doesn't obscure the session
      $('body').classList.add('collapsed');
      $('min').textContent = '+';
      $('go').disabled = false;
      $('stop').style.display = 'none';
    }
  }

  $('go').addEventListener('click', startTyping);
  $('stop').addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'abort' });
    $('stop').style.display = 'none';
    $('go').disabled = false;
  });
})();
