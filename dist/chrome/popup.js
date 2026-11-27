import { getSettings, saveSettings, isAllowedUrl, normalize, unsupportedChars, MODES } from './common.js';

const $ = (id) => document.getElementById(id);
let tab, settings, allowed = false;

init();

async function init() {
  const ver = chrome.runtime.getManifest?.().version;
  if (ver) $('ver').textContent = `v${ver}`;
  settings = await getSettings();
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  allowed = !!tab && isAllowedUrl(tab.url, settings.allowedHosts);
  $('target').textContent = allowed
    ? `Target: ${tab.title}`
    : 'Open this from an Azure Bastion session tab.';

  const status = await chrome.runtime.sendMessage({ type: 'status' });
  const busy = !!status?.busy;
  if (busy) $('stop').style.display = 'inline-block';

  try {
    $('text').value = await navigator.clipboard.readText();
  } catch (_) { /* user can paste manually */ }

  // Remember the user's last mode choice; fall back to default.
  let saved;
  try { saved = (await chrome.storage.local.get('mode')).mode; } catch (_) { /* ignore */ }
  $('mode').value = MODES[saved] ? saved : settings.defaultMode;
  $('mode').addEventListener('change', () => {
    chrome.storage.local.set({ mode: $('mode').value }).catch(() => {});
    update();
  });

  // Sync quick-settings checkboxes
  $('direct-type').checked = !!settings.directTypeOnClick;
  $('auto-show').checked = !!settings.autoShowOnBastion;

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
  $('clear').addEventListener('click', () => {
    $('text').value = '';
    update();
    $('text').focus();
  });
  $('stop').addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'abort' });
    window.close();
  });

  update();

  // Direct-type on click: if enabled and everything is valid, start typing immediately.
  if (settings.directTypeOnClick && !busy && !$('go').disabled) {
    await go();
    return;
  }

  $('text').focus();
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
  const res = await chrome.runtime.sendMessage({
    type: 'type',
    tabId: tab.id,
    text: $('text').value,
    mode: $('mode').value,
  });
  if (res?.ok) window.close();
  else {
    $('warn').textContent = res?.error || 'Failed to start.';
    $('go').disabled = false;
  }
}
