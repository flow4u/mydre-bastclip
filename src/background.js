import { getSettings, saveSettings, isAllowedUrl, normalize, unsupportedChars, MODES } from './common.js';

const MENU_DIRECT = 'bastclip-direct-type';
const MENU_AUTOSHOW = 'bastclip-auto-show';
const MENU_OPTIONS = 'bastclip-open-options';

let job = null; // { tabId, abort }

// --- Context Menus (Right-click on extension icon) ---

async function setupContextMenus() {
  if (!chrome.contextMenus) return;
  try {
    await chrome.contextMenus.removeAll();
    const s = await getSettings();
    chrome.contextMenus.create({
      id: MENU_DIRECT,
      title: 'Direct-type on icon click',
      type: 'checkbox',
      checked: !!s.directTypeOnClick,
      contexts: ['action'],
    });
    chrome.contextMenus.create({
      id: MENU_AUTOSHOW,
      title: 'Auto-show panel on Bastion',
      type: 'checkbox',
      checked: !!s.autoShowOnBastion,
      contexts: ['action'],
    });
    chrome.contextMenus.create({
      id: MENU_OPTIONS,
      title: 'Settings…',
      contexts: ['action'],
    });
  } catch (e) {
    console.warn('myDRE BastClip menu setup:', e);
  }
}

async function syncContextMenus() {
  if (!chrome.contextMenus) return;
  const s = await getSettings();
  try {
    chrome.contextMenus.update(MENU_DIRECT, { checked: !!s.directTypeOnClick });
    chrome.contextMenus.update(MENU_AUTOSHOW, { checked: !!s.autoShowOnBastion });
  } catch (_) { /* menu not yet created */ }
}

chrome.runtime?.onInstalled?.addListener(() => { setupContextMenus(); });
chrome.runtime?.onStartup?.addListener(() => { setupContextMenus(); });

chrome.storage?.onChanged?.addListener((changes, area) => {
  if (area === 'local' && changes.settings) syncContextMenus();
});

chrome.contextMenus?.onClicked?.addListener(async (info) => {
  if (info.menuItemId === MENU_DIRECT) {
    await saveSettings({ directTypeOnClick: !!info.checked });
    flashBadge(info.checked ? '1-CLK' : 'POPUP', '#0063B1');
  } else if (info.menuItemId === MENU_AUTOSHOW) {
    await saveSettings({ autoShowOnBastion: !!info.checked });
    flashBadge(info.checked ? 'AUTO' : 'OFF', '#0063B1');
  } else if (info.menuItemId === MENU_OPTIONS) {
    chrome.runtime.openOptionsPage();
  }
});

// --- Auto-show Floating Panel on Bastion Tabs ---

chrome.tabs?.onUpdated?.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete' || !tab.url) return;
  const s = await getSettings();
  if (!s.autoShowOnBastion) return;
  if (!isAllowedUrl(tab.url, s.allowedHosts)) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content-panel.js'],
    });
  } catch (e) {
    console.warn('myDRE BastClip auto-panel inject failed:', e);
  }
});

const NATIVE_APP_ID = 'org.mydre.bastclip';

async function readNativeClipboard() {
  try {
    if (globalThis.browser?.runtime?.sendNativeMessage) {
      const res = await globalThis.browser.runtime.sendNativeMessage(NATIVE_APP_ID, { action: 'readClipboard' });
      if (res && typeof res.text === 'string') return { ok: true, text: res.text };
      return { ok: false };
    }
    if (chrome.runtime?.sendNativeMessage) {
      const res = await new Promise((resolve) => {
        chrome.runtime.sendNativeMessage(NATIVE_APP_ID, { action: 'readClipboard' }, (r) => {
          if (chrome.runtime.lastError) resolve(null);
          else resolve(r);
        });
      });
      if (res && typeof res.text === 'string') return { ok: true, text: res.text };
    }
  } catch (_) { /* native handler unavailable (e.g. Chrome/Firefox or temporary Safari extension) */ }
  return { ok: false };
}

// --- Messages & Commands ---

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'type') {
    const tabId = msg.tabId ?? sender.tab?.id;
    handleType(tabId, msg.text, msg.mode, sendResponse);
    return true;
  }
  if (msg.type === 'read-clipboard') {
    readNativeClipboard().then(sendResponse);
    return true;
  }
  if (msg.type === 'status') {
    sendResponse({ busy: !!job });
    return;
  }
  if (msg.type === 'abort') {
    abortJob();
    sendResponse({ ok: true });
    return;
  }
  if (msg.type === 'open-options') {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return;
  }
});

chrome.commands?.onCommand?.addListener((cmd) => {
  if (cmd === 'abort-typing') abortJob();
});

function abortJob() {
  if (!job) return;
  job.abort = true;
  if (job.tabId) {
    chrome.tabs.sendMessage(job.tabId, { type: 'typer-abort' }).catch(() => {});
  }
}

// --- Typing Orchestration (Banner-free synthetic KeyboardEvents) ---

async function handleType(tabId, raw, mode, respond) {
  if (job) return respond({ ok: false, error: 'Already typing. Press Alt+Shift+X to stop.' });
  if (!tabId) return respond({ ok: false, error: 'Target tab not found.' });

  const s = await getSettings();
  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch (_) {
    return respond({ ok: false, error: 'Target tab not found.' });
  }
  if (!isAllowedUrl(tab.url, s.allowedHosts)) {
    return respond({ ok: false, error: 'This tab is not an allowed Bastion session.' });
  }

  const text = normalize(raw || '', s.tabSpaces);
  if (!text) return respond({ ok: false, error: 'Nothing to type.' });
  if (text.length > s.maxChars) {
    return respond({ ok: false, error: `Too long: ${text.length} chars (limit ${s.maxChars}).` });
  }
  const bad = unsupportedChars(text);
  if (bad.length) return respond({ ok: false, error: `Unsupported characters: ${bad.join(' ')}` });

  respond({ ok: true, chars: text.length });

  await typeWithContentScript(tabId, text, {
    delayMs: s.keyDelayMs,
    lineDelayMs: s.lineDelayMs,
    mode: MODES[mode] ? mode : s.defaultMode,
  });
}

async function typeWithContentScript(tabId, text, { delayMs, lineDelayMs = 0, mode = 'lines' }) {
  job = { tabId, abort: false };
  let done = false;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content-typer.js'],
    });
    const res = await chrome.tabs.sendMessage(tabId, {
      type: 'typer-start',
      text,
      delayMs,
      lineDelayMs,
      mode,
    });
    done = !!res?.ok && res.typed === text.length;
  } catch (e) {
    console.warn('myDRE BastClip typer:', e);
  } finally {
    job = null;
    flashBadge(done ? 'OK' : 'STOP', done ? '#107C10' : '#C50F1F');
  }
}

function setBadge(text, color) {
  try {
    const p1 = chrome.action.setBadgeText?.({ text });
    if (p1?.catch) p1.catch(() => {});
    if (color && chrome.action.setBadgeBackgroundColor) {
      const p2 = chrome.action.setBadgeBackgroundColor({ color });
      if (p2?.catch) p2.catch(() => {});
    }
  } catch (_) { /* unsupported in some browsers */ }
}

function flashBadge(text, color) {
  setBadge(text, color);
  setTimeout(() => setBadge(''), 3000);
}
