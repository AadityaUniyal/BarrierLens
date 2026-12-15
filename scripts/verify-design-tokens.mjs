// Contrast gate for app/styles/tokens.css. Fails if any pairing the UI relies on
// drops below WCAG 2.2 AA (4.5:1 for text, 3:1 for non-text UI such as borders and focus rings).
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../app/styles/tokens.css', import.meta.url), 'utf8');
function block(selector) {
  const start = css.indexOf(selector);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
}
const themes = { light: block(':root,\n[data-theme="light"]'), dark: block('[data-theme="dark"]') };

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const surfaces = ['bg', 'bg-subtle', 'surface', 'surface-raised', 'surface-sunken', 'surface-hover'];
const pairs = [];
for (const fg of ['fg', 'fg-muted', 'fg-subtle', 'accent-text', 'info-text', 'success-text', 'warning-text', 'danger-text'])
  for (const bg of surfaces) pairs.push([fg, bg, 4.5]);
for (const tone of ['info', 'success', 'warning', 'danger', 'accent']) pairs.push([`${tone}-text`, `${tone}-soft`, 4.5]);
pairs.push(['fg', 'accent-soft', 4.5]);
pairs.push(['accent-fg', 'accent', 4.5], ['accent-fg', 'accent-hover', 4.5], ['danger-fg', 'danger', 4.5]);
for (const bg of surfaces) pairs.push(['border-strong', bg, 3], ['focus', bg, 3]);

let failures = 0;
for (const [name, t] of Object.entries(themes)) {
  for (const [fg, bg, min] of pairs) {
    if (!t[fg] || !t[bg]) { console.error(`✗ ${name}: missing --${fg} or --${bg}`); failures++; continue; }
    const r = ratio(t[fg], t[bg]);
    if (r < min) { console.error(`✗ ${name}: --${fg} on --${bg} = ${r.toFixed(2)} (needs ${min})`); failures++; }
  }
  console.log(`${name}: ${pairs.length} pairings checked`);
}
if (failures) { console.error(`${failures} contrast failure(s)`); process.exit(1); }
console.log('All token pairings meet WCAG 2.2 AA contrast.');
