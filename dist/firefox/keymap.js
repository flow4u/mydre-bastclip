// US keyboard layout: character -> { code, keyCode, shift }
// Set the Bastion session's keyboard language to en-US to match.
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
  ['`', '~', 'Backquote', 192],
  ['-', '_', 'Minus', 189],
  ['=', '+', 'Equal', 187],
  ['[', '{', 'BracketLeft', 219],
  [']', '}', 'BracketRight', 221],
  ['\\', '|', 'Backslash', 220],
  [';', ':', 'Semicolon', 186],
  ["'", '"', 'Quote', 222],
  [',', '<', 'Comma', 188],
  ['.', '>', 'Period', 190],
  ['/', '?', 'Slash', 191],
].forEach(([plain, shifted, code, keyCode]) => {
  add(plain, code, keyCode);
  add(shifted, code, keyCode, true);
});

add(' ', 'Space', 32);

export function keyFor(ch) {
  return US[ch];
}
