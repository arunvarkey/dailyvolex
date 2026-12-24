/* A minimal Chrome DevTools Protocol client.
 *
 * Dependency-free on purpose: the alternative is installing Playwright or
 * Puppeteer on every scheduled run, which costs minutes of CI time and pulls
 * a browser download. Every CI runner already has Chrome.
 */

import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

async function firstExisting(paths) {
  const { access } = await import('node:fs/promises');
  for (const p of paths) {
    try { await access(p); return p; } catch { /* keep looking */ }
  }
  return null;
}

const wait = ms => new Promise(r => setTimeout(r, ms));

/* A Chrome of one's own. `port` is no longer used, and callers may go on
   naming one: Chrome picks a free one and writes it in its profile. With the
   port given, a second job on the same machine found the first one's Chrome
   answering there and drew through it: on 2026-12-22 a card from the sample
   list was saved as the Buffalo story's first card. Seen on the app's screen
   before it was pushed. */
/* A Chrome that does not come up in twenty seconds is started again, afresh:
   on 2026-12-22 one did not, once, on GitHub's machine, and the whole run
   failed with it. `start` is one attempt (null when it did not come up). */
export const CHROME_TRIES = 3;
export async function launchChrome({ start = startChrome, tries = CHROME_TRIES } = {}) {
  const bin = await firstExisting(CHROME_CANDIDATES);
  if (!bin) throw new Error('no Chrome found — set CHROME_PATH');
  for (let i = 1; i <= tries; i++) {
    const chrome = await start(bin);
    if (chrome) return chrome;
    if (i < tries) console.error(`Chrome did not start (try ${i} of ${tries}); starting it again`);
  }
  throw new Error(`Chrome did not start, ${tries} times over`);
}

async function startChrome(bin) {
  const profile = await mkdtemp(join(tmpdir(), 'dv-chrome-'));
  const child = spawn(bin, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-sandbox',
    '--disable-dev-shm-usage',       // small /dev/shm on CI crashes tabs
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    'about:blank',
  ], { stdio: 'ignore' });

  // Wait for the debugging endpoint rather than guessing at a sleep.
  for (let i = 0; i < 100; i++) {
    try {
      const port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]);
      const res = port ? await fetch(`http://127.0.0.1:${port}/json/version`) : null;
      if (res?.ok) return { child, port, profile };
    } catch { /* not up yet */ }
    await wait(200);
  }
  try { child.kill('SIGKILL'); } catch {}
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  return null;
}

export async function closeChrome(chrome) {
  if (!chrome) return;
  try { chrome.child.kill(); } catch {}

  // Wait for it to actually exit: Chrome keeps writing to its profile while
  // shutting down, and deleting underneath it fails with ENOTEMPTY — which
  // used to abort a run that had already rendered everything successfully.
  await new Promise(resolve => {
    if (chrome.child.exitCode !== null) return resolve();
    const done = () => resolve();
    chrome.child.once('exit', done);
    setTimeout(() => { try { chrome.child.kill('SIGKILL'); } catch {} done(); }, 5000);
  });

  // Tidy-up is best effort — a temp directory left behind is not a failure.
  for (let i = 0; i < 3; i++) {
    try { await rm(chrome.profile, { recursive: true, force: true }); return; }
    catch { await wait(300); }
  }
}

/* A page that stops answering is given up, and said so. One froze half way through a card on 2026-12-24, with nothing
   waiting on it but the machine's own limit: the whole test run stood for fourteen minutes and was stopped, and an
   hour's news would have stood as long. A call unanswered for `patience`, or a page that closes, fails every call on it,
   at once, now and after (`gone`); whoever asked starts another (render.mjs, renderUrl). */
export const PATIENCE = 60000;
export async function openPage(port, url, { patience = PATIENCE } = {}) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = list.find(t => t.type === 'page');
  if (!target) throw new Error('no page target');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  let gone = null;
  const giveUp = why => { if (gone) return; gone = Object.assign(new Error(why), { gone: true }); for (const p of pending.values()) p.no(gone); pending.clear(); try { ws.close(); } catch {} };
  const errors = [];

  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.exceptionThrown')
      errors.push((m.params.exceptionDetails.exception?.description || '').split('\n')[0]);
    if (m.id && pending.has(m.id)) { pending.get(m.id).yes(m); pending.delete(m.id); }
  };
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('could not attach to the page'));
  });

  ws.onclose = () => giveUp('Chrome closed the page');
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    if (gone) { reject(gone); return; }
    const i = ++id, late = setTimeout(() => giveUp(`Chrome stopped answering (${method}, ${Math.round(patience / 1000)} s)`), patience);
    pending.set(i, { yes: m => { clearTimeout(late); resolve(m); }, no: e => { clearTimeout(late); reject(e); }, drop: () => clearTimeout(late) });
    ws.send(JSON.stringify({ id: i, method, params }));
  });

  await send('Runtime.enable');
  await send('Page.enable');

  const evaluate = async (expression, awaitPromise = false) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
    if (r.result?.exceptionDetails)
      throw new Error((r.result.exceptionDetails.exception?.description || 'evaluate failed').split('\n')[0]);
    return r.result?.result?.value;
  };

  await send('Page.navigate', { url });

  return { send, evaluate, errors, close: () => { gone ||= Object.assign(new Error('the page was closed'), { gone: true }); for (const p of pending.values()) p.drop(); pending.clear(); ws.close(); } };
}
