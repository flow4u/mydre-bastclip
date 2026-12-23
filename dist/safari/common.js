import { keyFor } from './keymap.js';

export const DEFAULTS = {
  allowedHosts: ['bastion.azure.com'],
  maxChars: 4000,
  keyDelayMs: 5,
  lineDelayMs: 100, // pause after each Enter in "lines" mode
  tabSpaces: 4,
  defaultMode: 'block', // 'block' = bracketed paste (Linux terminals), 'lines' = Enter per line
  directTypeOnClick: false,
  autoShowOnBastion: false,
};

export const MODES = {
  block: 'Terminal block (Linux shell): lands on the prompt, nothing runs until you press Enter',
  lines: 'Line by line (Windows / PowerShell / editors): Enter after each line except the last',
};

export async function getManagedSettings() {
  try {
    if (chrome.storage?.managed) {
      return (await chrome.storage.managed.get(null)) || {};
    }
  } catch (_) { /* not managed or unsupported */ }
  return {};
}

// Precedence: DEFAULTS < user settings (storage.local) < admin policy (storage.managed)
export async function getSettings() {
  let user = {};
  try {
    const res = await chrome.storage.local.get('settings');
    if (res?.settings && typeof res.settings === 'object') user = res.settings;
  } catch (_) { /* ignore */ }
  const managed = await getManagedSettings();
  return { ...DEFAULTS, ...user, ...managed };
}

export async function saveSettings(partial) {
  let current = {};
  try {
    const res = await chrome.storage.local.get('settings');
    if (res?.settings && typeof res.settings === 'object') current = res.settings;
  } catch (_) { /* ignore */ }
  const next = { ...current, ...partial };
  await chrome.storage.local.set({ settings: next });
  return next;
}

export function isAllowedUrl(url, hosts) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return false;
    return hosts.some((h) => u.hostname === h || u.hostname.endsWith('.' + h));
  } catch (_) {
    return false;
  }
}

const SMART = [
  [/[“”„]/g, '"'],
  [/[‘’‚]/g, "'"],
  [/[–—]/g, '-'],
  [/\u00a0/g, ' '],
  [/…/g, '...'],
];

export function normalize(text, tabSpaces) {
  let t = text.replace(/\r\n?/g, '\n').replace(/\t/g, ' '.repeat(tabSpaces));
  for (const [re, rep] of SMART) t = t.replace(re, rep);
  // Trailing spaces break line continuations (PowerShell ` and bash \).
  t = t.replace(/ +$/gm, '');
  return t.replace(/\n+$/, ''); // never auto-press Enter on the last line
}

export function unsupportedChars(text) {
  return [...new Set([...text].filter((c) => c !== '\n' && !keyFor(c)))];
}
