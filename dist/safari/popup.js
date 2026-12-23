import { getSettings, saveSettings, isAllowedUrl, normalize, unsupportedChars, MODES } from './common.js';

const $ = (id) => document.getElementById(id);
const IS_SAFARI = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
const withTimeout = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
  ]);

let tab, settings, allowed = false;

init();

async function readNativeClipboard(timeoutMs = 400) {
  try {
    const res = await withTimeout(chrome.runtime.sendMessage({ type: 'read-clipboard' }), timeoutMs);
    if (res?.ok && res.text) return res.text;
  } catch (_) { /* native handler unavailable or timed out */ }
  return '';
}

async function readClipboardAuto() {
  if (!IS_SAFARI) {
    try {
      const clip = await withTimeout(navigator.clipboard.readText(), 300);
      if (clip) return clip;
    } catch (_) { /* fall back to native clipboard */ }
  }
  return await readNativeClipboard(400);
}

async function readClipboardOnClick() {
  try {
    const clip = await withTimeout(navigator.clipboard.readText(), 1500);
    if (clip) return clip;
  } catch (_) { /* fall back to native clipboard */ }
  return await readNativeClipboard(500);
}

async function init() {
  const ver = chrome.runtime.getManifest?.().version;
  if (ver) $('ver').textContent = `v${ver}`;
  settings = await getSettings();
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  allowed = !!tab && isAllowedUrl(tab.url, settings.allowedHosts);
  $('target').textContent = allowed
    ? `Target: ${tab.title}`
    : 'Open this from an Azure Bastion session tab.';

  // Remember the user's last mode choice; fall back to default.
  let saved;
  try { saved = (await chrome.storage.local.get('mode')).mode; } catch (_) { /* ignore */ }
  $('mode').value = MODES[saved] ? saved : settings.defaultMode;
  $('direct-type').checked = !!settings.directTypeOnClick;
  $('auto-show').checked = !!settings.autoShowOnBastion;

  // Wire ALL event listeners immediately so the UI is never blocked by background/clipboard calls.
  $('mode').addEventListener('change', () => {
    chrome.storage.local.set({ mode: $('mode').value }).catch(() => {});
    update();
  });
  $('direct-type').addEventListener('change', async () => {
    await saveSettings({ directTypeOnClick: $('direct-type').checked });
  });
  $('auto-show').addEventListener('change', async () => {
    await saveSettings({ autoShowOnBastion: $('auto-show').checked });
  });
  $('open-options').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  $('text').addEventListener('input', update);
  $('text').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); }
  });
  $('go').addEventListener('click', go);
  $('paste').addEventListener('click', async () => {
    const clip = await readClipboardOnClick();
    if (clip) {
      $('text').value = clip;
      update();
    } else {
      $('warn').textContent = 'Clipboard empty or blocked — press ⌘V / Ctrl+V in the box.';
      $('text').focus();
    }
  });
  $('clear').addEventListener('click', () => {
    $('text').value = '';
    update();
    $('text').focus();
  });
  $('stop').addEventListener('click', async () => {
    try { await chrome.runtime.sendMessage({ type: 'abort' }); } catch (_) { /* ignore */ }
    window.close();
  });

  update();
  $('text').focus();

  // Non-blocking status check & clipboard auto-fill (with strict timeouts so Safari never hangs).
  let busy = false;
  try {
    const status = await withTimeout(chrome.runtime.sendMessage({ type: 'status' }), 500);
    busy = !!status?.busy;
  } catch (e) {
    console.warn('myDRE BastClip status check failed:', e);
  }
  if (busy) $('stop').style.display = 'inline-block';

  if ($('text').value === '') {
    const initialClip = await readClipboardAuto();
    if (initialClip && !$('text').value) {
      $('text').value = initialClip;
      update();
    }
  }

  // Direct-type on click: if enabled and everything is valid, start typing immediately.
  if (settings.directTypeOnClick && !busy && !$('go').disabled) {
    await go();
  }
}

function update() {
  const text = normalize($('text').value, settings.tabSpaces);
  const lines = text ? text.split('\n').length : 0;
  const bad = unsupportedChars(text);
  const perCharMs = Math.max(2, settings.keyDelayMs + 2);
  const secs = Math.max(1, Math.ceil((text.length * perCharMs) / 1000));
  $('info').textContent = `${text.length} chars · ${lines} line(s) · ~${secs}s`;
  $('mode').title = MODES[$('mode').value];

  let warn = '';
  if (text.length > settings.maxChars) warn = `Too long (limit ${settings.maxChars} chars).`;
  else if (bad.length) warn = `Unsupported characters: ${bad.join(' ')}`;
  $('warn').textContent = warn;

  $('go').disabled = !allowed || !text || text.length > settings.maxChars || bad.length > 0;
}

async function go() {
  if ($('go').disabled) return;
  $('go').disabled = true;
  let res;
  try {
    res = await chrome.runtime.sendMessage({
      type: 'type',
      tabId: tab.id,
      text: $('text').value,
      mode: $('mode').value,
    });
  } catch (e) {
    res = { ok: false, error: e?.message || 'Background script unreachable.' };
  }
  if (res?.ok) window.close();
  else {
    $('warn').textContent = res?.error || 'Failed to start.';
    $('go').disabled = false;
  }
}
