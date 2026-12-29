// Erzeugt docs/demo.gif: klickt im Demo-Modus (ohne KI, mit erfundenen Beispieldaten)
// einen Check-in durch und zeigt danach den Verlauf.
//
//   npm run demo-gif
//
// Braucht den Chromium von Playwright (`npx playwright-core install chromium`, falls er fehlt).
// Für Emojis wird, wenn vorhanden, die Twemoji-Schrift von Firefox eingebunden.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import gifenc from 'gifenc';
import { chromium } from 'playwright-core';
import pngjs from 'pngjs';
const { applyPalette, GIFEncoder, quantize } = gifenc;
const { PNG } = pngjs;
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(root, 'docs/demo.gif');
const SIZE = { width: 390, height: 720 };
const PASSWORD = 'demo';
const EMOJI_FONTS = ['/usr/lib/firefox-esr/fonts/TwemojiMozilla.ttf', '/usr/lib/firefox/fonts/TwemojiMozilla.ttf'];

const server = await createServer({ root, logLevel: 'error', server: { port: 5199, strictPort: false } });
await server.listen();
const url = server.resolvedUrls.local[0];

/** Erst CHROME, sonst der zur Playwright-Version passende, sonst irgendein schon geladener Chromium. */
function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  if (existsSync(chromium.executablePath())) return undefined;
  const cache = resolve(homedir(), '.cache/ms-playwright');
  const found = existsSync(cache)
    ? readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse().map((d) => resolve(cache, d, 'chrome-linux64/chrome')).find(existsSync)
    : undefined;
  if (!found) throw new Error('Kein Chromium gefunden: npx playwright-core install chromium');
  return found;
}
const browser = await chromium.launch({ executablePath: findChrome() });
const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1, colorScheme: 'light', locale: 'de-DE' });
page.setDefaultTimeout(15000);
page.on('pageerror', (e) => console.error('Seitenfehler:', e.message));
page.on('dialog', (d) => d.accept());

// Garantiert ohne KI: Weiterleitung zu Mistral und alle fremden Adressen sperren und die
// Demo vor jedem Laden einstellen (sonst schaltet der Entwicklungsserver mit .env-Schlüssel auf KI).
await page.route('**/api/mistral/**', (route) => route.abort());
await page.route((u) => u.origin !== new URL(url).origin, (route) => route.abort());
await page.addInitScript(() => {
  localStorage.setItem('kompass.settings', JSON.stringify({ provider: 'demo', apiKey: '', remember: false, region: 'eu', model: '', chatModel: '' }));
});

const emojiFont = EMOJI_FONTS.find(existsSync);
if (emojiFont) {
  await page.route('**/__demo-emoji.ttf', (route) => route.fulfill({ body: readFileSync(emojiFont), contentType: 'font/ttf' }));
}

/** Frisches Browserprofil: leerer Speicher, nichts Echtes im Bild. */
await page.goto(url);
if (emojiFont) {
  await page.addStyleTag({
    content: `@font-face { font-family: DemoEmoji; src: url(/__demo-emoji.ttf); unicode-range: U+1F000-1FAFF, U+2600-27BF, U+2B00-2BFF, U+FE0F, U+200D; }
      html, body, button, input, textarea, select { font-family: DemoEmoji, system-ui, sans-serif !important; }`,
  });
}

// Passwort festlegen und vier Wochen Beispiel-Check-ins anlegen.
await page.getByLabel('Passwort', { exact: true }).fill(PASSWORD);
await page.getByLabel('Passwort wiederholen').fill(PASSWORD);
await page.getByRole('button', { name: 'Festlegen' }).click();
await page.locator('.screen').waitFor({ state: 'detached' });
await page.evaluate(async (password) => {
  const { saveCheckIn, unlockVault } = await import('/src/ui/vault.svelte.ts');
  const { createCheckIn, setNeed, toggleEmotion, getExploration, addCause, updateExploration } = await import('/src/core/checkin.ts');
  await unlockVault(password);
  const pos = ['happy', 'calm', 'grateful', 'content'];
  const neg = ['stressed', 'exhausted', 'sad', 'anxious'];
  for (let i = 0; i < 14; i++) {
    let c = createCheckIn(new Date(Date.now() - (29 - i * 2) * 864e5 - 3 * 36e5));
    const mood = Math.sin(i / 2.5);
    for (const [k, id] of ['body', 'safety', 'social', 'esteem', 'growth'].entries())
      c = setNeed(c, id, 5 + mood * 3 + ((i + k * 3) % 4) - 1.5);
    c = toggleEmotion(c, mood > 0 ? pos[i % 4] : neg[i % 4], 4 + (i % 6));
    c = toggleEmotion(c, neg[(i + 1) % 4], 3 + (i % 5));
    if (i % 3 === 0) c = toggleEmotion(c, pos[(i + 2) % 4], 5);
    let e = getExploration(c, 'body');
    e = addCause(e, { label: 'Zu wenig Schlaf', domain: 'health', origin: 'suggested' }, 4 + (i % 6));
    if (i % 2) e = addCause(e, { label: 'Druck bei der Arbeit', domain: 'work', origin: 'own' }, 7);
    if (i % 4 === 0) e = addCause(e, { label: 'Miete zu hoch', domain: 'money', origin: 'own' }, 6);
    await saveCheckIn(updateExploration(c, e));
  }
}, PASSWORD);
// Frisch laden, damit die Startseite die Einträge zeigt.
await page.reload();
if (emojiFont) await page.addStyleTag({ content: `@font-face { font-family: DemoEmoji; src: url(/__demo-emoji.ttf); unicode-range: U+1F000-1FAFF, U+2600-27BF, U+2B00-2BFF, U+FE0F, U+200D; } html, body, button, input, textarea, select { font-family: DemoEmoji, system-ui, sans-serif !important; }` });
await page.getByLabel('Passwort', { exact: true }).fill(PASSWORD);
await page.getByRole('button', { name: 'Entsperren', exact: true }).click();
await page.locator('.screen').waitFor({ state: 'detached' });
await page.evaluate(() => document.fonts.ready);
await page.addStyleTag({
  content: `.demo-tap { position: fixed; z-index: 99; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%;
    background: rgb(40 120 200 / 0.35); border: 2px solid rgb(40 120 200 / 0.8); pointer-events: none; }`,
});

// ---- Aufnahme: so oft wie möglich ein Bild, gleiche Bilder werden zusammengefasst.
const frames = [];
let recording = true;
const recorder = (async () => {
  let last = null;
  let lastAt = Date.now();
  while (recording) {
    const buf = await page.screenshot();
    const now = Date.now();
    if (last && buf.equals(last.buf)) continue;
    if (last) last.ms = now - lastAt;
    last = { buf, ms: 100 };
    lastAt = now;
    frames.push(last);
  }
  if (last) last.ms = Math.max(last.ms, Date.now() - lastAt, 2500);
})();

const pause = (ms) => page.waitForTimeout(ms);
/** Klick mit sichtbarem Tipp-Punkt, damit man im GIF sieht, wo getippt wird. */
async function tap(locator, wait = 450) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.evaluate(([x, y]) => {
    const dot = Object.assign(document.createElement('div'), { className: 'demo-tap' });
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    document.body.append(dot);
    setTimeout(() => dot.remove(), 350);
  }, [x, y]);
  await pause(200);
  await locator.click();
  await pause(wait);
}
/** Regler in Schritten bewegen und dann loslassen. */
async function slide(locator, to) {
  await locator.scrollIntoViewIfNeeded();
  const from = Number(await locator.inputValue()) || 5;
  const step = to > from ? 1 : -1;
  for (let v = from; v !== to + step; v += step) {
    await locator.evaluate((el, v) => {
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, v);
    await pause(60);
  }
  await locator.evaluate((el) => el.dispatchEvent(new Event('change', { bubbles: true })));
  await pause(250);
}
const scrollTo = async (y) => {
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'smooth' }), y);
  await pause(900);
};

// 1. Start
await pause(1800);
await tap(page.getByRole('button', { name: 'Check-in starten' }));

// 2. Gefühle
await pause(700);
await tap(page.getByRole('button', { name: /gestresst/ }), 250);
await tap(page.getByRole('button', { name: /erschöpft/ }), 250);
await tap(page.getByRole('button', { name: /zuversichtlich/ }), 250);
await slide(page.locator('main input[type=range]').first(), 8);
await pause(500);
await tap(page.getByRole('button', { name: 'Weiter' }));

// 3. Bedürfnisse
await pause(600);
const needs = { Körper: 3, Sicherheit: 6, Zugehörigkeit: 8, Anerkennung: 5, Entfaltung: 7 };
for (const [label, value] of Object.entries(needs)) await slide(page.getByLabel(`Wie gut ist ${label} erfüllt?`), value);
await pause(500);
await tap(page.getByRole('button', { name: 'Weiter' }));

// 4. Fokus und Gespräch
await pause(1200);
await tap(page.locator('button.area').first(), 900);
await page.locator('.chip').first().waitFor();
await pause(800);
await page.getByLabel('Deine Antwort').click();
await page.keyboard.type('Ich schlafe seit Wochen schlecht, abends geht mir die Arbeit nicht aus dem Kopf.', { delay: 28 });
await tap(page.getByRole('button', { name: 'Senden' }), 1500);
await tap(page.locator('.chip').first(), 500);
await tap(page.locator('.chip').first(), 600);
await slide(page.locator('.cause input[type=range]').last(), 9);
await pause(900);
await tap(page.getByRole('button', { name: /^Fertig mit/ }));
await pause(600);
await tap(page.getByRole('button', { name: 'Zur Auswertung' }));

// 5. Auswertung
await pause(1600);
await scrollTo(420);
await pause(1200);
await scrollTo(900);
await pause(1400);

// 6. Verlauf
await scrollTo(0);
await tap(page.getByRole('button', { name: 'Verlauf' }), 1800);
await scrollTo(380);
await pause(1600);
await scrollTo(820);
await pause(2000);

recording = false;
await recorder;
await browser.close();
await server.close();

// Zum Prüfen: DEMO_FRAMES=<Ordner> legt einige Einzelbilder als PNG ab.
if (process.env.DEMO_FRAMES) {
  mkdirSync(process.env.DEMO_FRAMES, { recursive: true });
  for (let i = 0; i < frames.length; i += Math.ceil(frames.length / 16))
    writeFileSync(resolve(process.env.DEMO_FRAMES, `frame-${String(i).padStart(3, '0')}.png`), frames[i].buf);
}

// ---- GIF bauen: eine gemeinsame Farbpalette, unveränderte Pixel durchsichtig (kleine Datei).
console.log(`${frames.length} Bilder, kodiere …`);
const decode = (f) => PNG.sync.read(f.buf).data;
const sample = [];
for (let i = 0; i < frames.length; i += Math.max(1, Math.floor(frames.length / 12))) sample.push(decode(frames[i]));
const joined = new Uint8Array(sample.reduce((n, s) => n + s.length, 0));
let offset = 0;
for (const s of sample) {
  joined.set(s, offset);
  offset += s.length;
}
const colors = quantize(joined, 255);
const TRANSPARENT = colors.length;
const palette = [...colors, [255, 0, 255]];

const gif = GIFEncoder();
let previous = null;
for (const [i, frame] of frames.entries()) {
  const index = applyPalette(decode(frame), colors);
  const out = index;
  if (previous) {
    for (let p = 0; p < index.length; p++) if (index[p] === previous[p]) out[p] = TRANSPARENT;
  }
  gif.writeFrame(out, SIZE.width, SIZE.height, {
    palette: i === 0 ? palette : undefined,
    delay: Math.min(frame.ms, 4000),
    transparent: i > 0,
    transparentIndex: TRANSPARENT,
    dispose: 1,
  });
  previous = previous ? previous.map((v, p) => (out[p] === TRANSPARENT ? v : out[p])) : index.slice();
}
gif.finish();
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, gif.bytes());
console.log(`Fertig: ${OUT} (${(gif.bytes().length / 1e6).toFixed(1)} MB)`);
