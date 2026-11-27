import { DEFAULTS, getSettings, getManagedSettings, saveSettings } from './common.js';

const $ = (id) => document.getElementById(id);

init();

async function init() {
  const ver = chrome.runtime.getManifest?.().version;
  if (ver) $('ver').textContent = `v${ver}`;
  const [s, managed] = await Promise.all([getSettings(), getManagedSettings()]);
  populate(s);

  // Lock any fields enforced by IT admin policy
  for (const key of Object.keys(managed)) {
    const el = $(key);
    if (el) {
      el.disabled = true;
      el.title = 'Managed by your organization';
    }
  }

  document.querySelectorAll('.presets button').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!$('keyDelayMs').disabled) $('keyDelayMs').value = btn.dataset.key;
      if (!$('lineDelayMs').disabled) $('lineDelayMs').value = btn.dataset.line;
      highlightPreset();
    });
  });

  $('keyDelayMs').addEventListener('input', highlightPreset);
  $('lineDelayMs').addEventListener('input', highlightPreset);

  $('save').addEventListener('click', async () => {
    const hosts = $('allowedHosts').value
      .split('\n')
      .map((h) => h.trim())
      .filter(Boolean);

    await saveSettings({
      directTypeOnClick: $('directTypeOnClick').checked,
      autoShowOnBastion: $('autoShowOnBastion').checked,
      defaultMode: $('defaultMode').value,
      keyDelayMs: Math.max(0, Number($('keyDelayMs').value) || 0),
      lineDelayMs: Math.max(0, Number($('lineDelayMs').value) || 0),
      maxChars: Math.max(100, Number($('maxChars').value) || DEFAULTS.maxChars),
      tabSpaces: Math.max(1, Number($('tabSpaces').value) || DEFAULTS.tabSpaces),
      allowedHosts: hosts.length ? hosts : DEFAULTS.allowedHosts,
    });
    showStatus('Saved!');
  });

  $('reset').addEventListener('click', async () => {
    await chrome.storage.local.remove('settings');
    const fresh = await getSettings();
    populate(fresh);
    showStatus('Reset to defaults');
  });
}

function populate(s) {
  $('directTypeOnClick').checked = !!s.directTypeOnClick;
  $('autoShowOnBastion').checked = !!s.autoShowOnBastion;
  $('defaultMode').value = s.defaultMode;
  $('keyDelayMs').value = s.keyDelayMs;
  $('lineDelayMs').value = s.lineDelayMs;
  $('maxChars').value = s.maxChars;
  $('tabSpaces').value = s.tabSpaces;
  $('allowedHosts').value = (s.allowedHosts || []).join('\n');
  highlightPreset();
}

function highlightPreset() {
  const k = String($('keyDelayMs').value);
  const l = String($('lineDelayMs').value);
  document.querySelectorAll('.presets button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.key === k && btn.dataset.line === l);
  });
}

function showStatus(msg) {
  $('status').textContent = msg;
  setTimeout(() => { $('status').textContent = ''; }, 2500);
}
