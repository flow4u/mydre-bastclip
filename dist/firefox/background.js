import { keyFor } from './keymap.js';
import { getSettings, saveSettings, isAllowedUrl, normalize, unsupportedChars, MODES } from './common.js';

const SHIFT = 8;
const SHIFT_KEY = { key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, location: 1 };
const PASTE_START = '\x1b[200~';
const PASTE_END = '\x1b[201~';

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

chrome.runtime.onInstalled.addListener(() => { setupContextMenus(); });
chrome.runtime.onStartup.addListener(() => { setupContextMenus(); });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) syncContextMenus();
});

chrome.contextMenus?.onClicked.addListener(async (info) => {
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

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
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

// --- Messages & Commands ---

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'type') {
    const tabId = msg.tabId ?? sender.tab?.id;
    handleType(tabId, msg.text, msg.mode, sendResponse);
    return true;
  }
  if (msg.type === 'status') {
    sendResponse({ busy: !!job });
    return;
  }
  if (msg.type === 'abort') {
    if (job) {
      job.abort = true;
      if (!chrome.debugger && job.tabId) {
        chrome.tabs.sendMessage(job.tabId, { type: 'typer-abort' }).catch(() => {});
      }
    }
    sendResponse({ ok: true });
    return;
  }
  if (msg.type === 'open-options') {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return;
  }
});

chrome.commands.onCommand.addListener((cmd) => {
  if (cmd === 'abort-typing' && job) {
    job.abort = true;
    if (!chrome.debugger && job.tabId) {
      chrome.tabs.sendMessage(job.tabId, { type: 'typer-abort' }).catch(() => {});
    }
  }
});

if (chrome.debugger?.onDetach) {
  chrome.debugger.onDetach.addListener((source) => {
    if (job && source.tabId === job.tabId) job.abort = true;
  });
}

// --- Typing Orchestration ---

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

  const opts = {
    delayMs: s.keyDelayMs,
    lineDelayMs: s.lineDelayMs,
    allowedHosts: s.allowedHosts,
    mode: MODES[mode] ? mode : s.defaultMode,
  };

  if (chrome.debugger) {
    await typeWithDebugger(tabId, text, opts);
  } else {
    await typeWithContentScript(tabId, text, opts);
  }
}

// --- Chrome Backend: chrome.debugger with Shift-State Batching ---

async function typeWithDebugger(tabId, text, { delayMs, lineDelayMs = 0, allowedHosts, mode = 'lines' }) {
  const target = { tabId };
  job = { tabId, abort: false };
  let typed = 0;
  let error = null;
  let inPaste = false;
  let shiftHeld = false;

  const setShift = async (want) => {
    if (want === shiftHeld) return;
    if (want) {
      await key(target, { type: 'rawKeyDown', ...SHIFT_KEY, modifiers: SHIFT });
    } else {
      await key(target, { type: 'keyUp', ...SHIFT_KEY, modifiers: 0 });
    }
    shiftHeld = want;
  };

  try {
    await chrome.debugger.attach(target, '1.3');
    if (mode === 'block') {
      await sendSequence(target, PASTE_START, setShift);
      inPaste = true;
    }

    for (const ch of text) {
      if (job.abort) break;
      if (allowedHosts && typed > 0 && typed % 100 === 0) {
        const t = await chrome.tabs.get(tabId);
        if (t.url && !isAllowedUrl(t.url, allowedHosts)) break;
      }

      await sendChar(target, ch, setShift);
      typed++;

      if (typed % 50 === 0) {
        setBadge(`${Math.floor((typed / text.length) * 100)}%`, '#0063B1');
      }
      if (delayMs > 0) await sleep(delayMs);
      if (ch === '\n' && mode === 'lines' && lineDelayMs > 0) await sleep(lineDelayMs);
    }

    await setShift(false);

    if (inPaste) {
      await sendSequence(target, PASTE_END, setShift);
      await setShift(false);
      inPaste = false;
    }
  } catch (e) {
    error = e;
    console.warn('myDRE BastClip:', e);
  } finally {
    job = null;
    try { await chrome.debugger.detach(target); } catch (_) { /* already detached */ }
    const done = !error && typed === text.length;
    flashBadge(done ? 'OK' : 'STOP', done ? '#107C10' : '#C50F1F');
  }
}

async function sendSequence(target, seq, setShift) {
  for (const ch of seq) {
    if (ch === '\x1b') {
      await setShift(false);
      const k = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 };
      await key(target, { type: 'rawKeyDown', ...k });
      await key(target, { type: 'keyUp', ...k });
    } else {
      await sendChar(target, ch, setShift);
    }
  }
}

function key(target, params) {
  return chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', params);
}

async function sendChar(target, ch, setShift) {
  if (ch === '\n') {
    await setShift(false);
    const k = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
    await key(target, { type: 'keyDown', ...k, text: '\r' });
    await key(target, { type: 'keyUp', ...k });
    return;
  }
  const k = keyFor(ch);
  await setShift(k.shift);
  const modifiers = k.shift ? SHIFT : 0;
  const base = { key: ch, code: k.code, windowsVirtualKeyCode: k.keyCode, modifiers };
  await key(target, { type: 'keyDown', ...base, text: ch });
  await key(target, { type: 'keyUp', ...base });
}

// --- Firefox Backend: Synthetic KeyboardEvents via Content Script ---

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
    console.warn('myDRE BastClip Firefox typer:', e);
  } finally {
    job = null;
    flashBadge(done ? 'OK' : 'STOP', done ? '#107C10' : '#C50F1F');
  }
}

function setBadge(text, color) {
  chrome.action.setBadgeText({ text });
  if (color) chrome.action.setBadgeBackgroundColor({ color });
}

function flashBadge(text, color) {
  setBadge(text, color);
  setTimeout(() => setBadge(''), 3000);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
