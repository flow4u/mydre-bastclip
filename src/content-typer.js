// Firefox synthetic KeyboardEvent typer (injected on demand when chrome.debugger is unavailable).
(() => {
  if (globalThis.__bastclipTyperLoaded) return;
  globalThis.__bastclipTyperLoaded = true;

  const US = {};
  const add = (ch, code, keyCode, shift = false) => { US[ch] = { code, keyCode, shift }; };
  for (let i = 0; i < 26; i++) {
    const lower = String.fromCharCode(97 + i);
    const upper = lower.toUpperCase();
    add(lower, 'Key' + upper, 65 + i);
    add(upper, 'Key' + upper, 65 + i, true);
  }
  const digits = '0123456789';
  const shiftedDigits = ')!@#$%^&*(';
  for (let i = 0; i < 10; i++) {
    add(digits[i], 'Digit' + digits[i], 48 + i);
    add(shiftedDigits[i], 'Digit' + digits[i], 48 + i, true);
  }
  [
    ['`', '~', 'Backquote', 192], ['-', '_', 'Minus', 189], ['=', '+', 'Equal', 187],
    ['[', '{', 'BracketLeft', 219], [']', '}', 'BracketRight', 221], ['\\', '|', 'Backslash', 220],
    [';', ':', 'Semicolon', 186], ["'", '"', 'Quote', 222], [',', '<', 'Comma', 188],
    ['.', '>', 'Period', 190], ['/', '?', 'Slash', 191],
  ].forEach(([plain, shifted, code, keyCode]) => {
    add(plain, code, keyCode);
    add(shifted, code, keyCode, true);
  });
  add(' ', 'Space', 32);

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let aborted = false;

  function getTarget() {
    const active = document.activeElement;
    if (active && active !== document.body && active !== document.documentElement) return active;
    return document.querySelector('canvas, textarea, input') || document.body || document;
  }

  function fire(target, type, init) {
    const ev = new KeyboardEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      ...init,
    });
    // WebKit/Safari ignores keyCode and which in KeyboardEventInit (leaving them 0).
    if (init.keyCode !== undefined && ev.keyCode !== init.keyCode) {
      Object.defineProperty(ev, 'keyCode', { get: () => init.keyCode });
    }
    if (init.which !== undefined && ev.which !== init.which) {
      Object.defineProperty(ev, 'which', { get: () => init.which });
    }
    target.dispatchEvent(ev);
  }

  function sendKey(target, ch, shiftHeldRef) {
    if (ch === '\x1b') {
      if (shiftHeldRef.value) {
        fire(target, 'keyup', { key: 'Shift', code: 'ShiftLeft', keyCode: 16, which: 16, shiftKey: false });
        shiftHeldRef.value = false;
      }
      fire(target, 'keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27 });
      fire(target, 'keyup', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27 });
      return;
    }
    if (ch === '\n') {
      if (shiftHeldRef.value) {
        fire(target, 'keyup', { key: 'Shift', code: 'ShiftLeft', keyCode: 16, which: 16, shiftKey: false });
        shiftHeldRef.value = false;
      }
      fire(target, 'keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13 });
      fire(target, 'keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13 });
      return;
    }
    const k = US[ch];
    if (!k) return;
    if (k.shift !== shiftHeldRef.value) {
      fire(target, k.shift ? 'keydown' : 'keyup', {
        key: 'Shift', code: 'ShiftLeft', keyCode: 16, which: 16, shiftKey: k.shift,
      });
      shiftHeldRef.value = k.shift;
    }
    const init = { key: ch, code: k.code, keyCode: k.keyCode, which: k.keyCode, shiftKey: k.shift };
    fire(target, 'keydown', init);
    fire(target, 'keyup', init);
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'typer-abort') {
      aborted = true;
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'typer-start') {
      aborted = false;
      (async () => {
        const target = getTarget();
        if (target.focus) target.focus();
        await sleep(100);
        const shiftHeldRef = { value: false };
        let typed = 0;

        if (msg.mode === 'block') {
          for (const ch of '\x1b[200~') sendKey(target, ch, shiftHeldRef);
        }
        for (const ch of msg.text) {
          if (aborted) break;
          sendKey(target, ch, shiftHeldRef);
          typed++;
          if (msg.delayMs > 0) await sleep(msg.delayMs);
          if (ch === '\n' && msg.mode === 'lines' && msg.lineDelayMs > 0) {
            await sleep(msg.lineDelayMs);
          }
        }
        if (shiftHeldRef.value) {
          fire(target, 'keyup', { key: 'Shift', code: 'ShiftLeft', keyCode: 16, which: 16, shiftKey: false });
          shiftHeldRef.value = false;
        }
        if (msg.mode === 'block') {
          for (const ch of '\x1b[201~') sendKey(target, ch, shiftHeldRef);
        }
        sendResponse({ ok: !aborted, typed });
      })();
      return true;
    }
  });
})();
