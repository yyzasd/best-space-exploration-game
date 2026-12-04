// Starlight Voyager — local playtest driver (Node 22+, no dependencies).
// Launches the Playwright-cached Chromium over CDP, loads the game, collects
// console errors, plays it with real key events, and saves screenshots.
// Usage: node test-drive.mjs [shot|play] — "shot" takes the 4 staged shots,
// "play" runs an interactive session (launch, thrust, scan, dock, mine).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const PORT = 9222;
const BASE = 'http://localhost:8080';
const mode = process.argv[2] ?? 'shot';
const outDir = join(here, 'screenshots');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launchChrome() {
  const proc = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu',
    `--remote-debugging-port=${PORT}`,
    '--window-size=1280,800', '--hide-scrollbars',
    'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return proc;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('chrome did not come up');
}

async function newTab() {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data);
      pending.delete(data.id);
    } else if (data.method) {
      events.push(data);
    }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  return { ws, send, events };
}

async function shot(tab, url, file) {
  await tab.send('Page.navigate', { url });
  await sleep(2500);
  const { result } = await tab.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  writeFileSync(join(outDir, file), Buffer.from(result.data, 'base64'));
  console.log(`saved ${file}`);
}

async function key(tab, type, code, key, keyCode) {
  await tab.send('Input.dispatchKeyEvent', {
    type, code, key, windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode,
  });
  await sleep(60);
}

async function press(tab, code, keyName, keyCode) {
  await key(tab, 'keyDown', code, keyName, keyCode);
  await key(tab, 'keyUp', code, keyName, keyCode);
}

const proc = await launchChrome();
try {
  const tab = await newTab();
  await tab.send('Runtime.enable');
  await tab.send('Page.enable');
  await tab.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  mkdirSync(outDir, { recursive: true });

  if (mode === 'shot') {
    for (const [name, query] of [['1-start.jpg', '?shot=start'], ['2-explore.jpg', '?shot=explore'], ['3-docked.jpg', '?shot=docked'], ['4-win.jpg', '?shot=win']]) {
      await shot(tab, `${BASE}/${query}`, name);
    }
  } else {
    // Interactive playtest: launch, fly, scan, mine, dock, trade.
    await tab.send('Page.navigate', { url: BASE + '/' });
    await sleep(2000);
    await press(tab, 'Enter', 'Enter', 13);
    await sleep(500);
    // Thrust up-left toward the inner system for 3 s.
    await key(tab, 'keyDown', 'KeyW', 'w', 87);
    await key(tab, 'keyDown', 'KeyA', 'a', 65);
    await sleep(3000);
    await key(tab, 'keyUp', 'KeyW', 'w', 87);
    await key(tab, 'keyUp', 'KeyA', 'a', 65);
    await press(tab, 'KeyE', 'e', 69); // scan
    await sleep(800);
    await press(tab, 'KeyG', 'g', 71); // mine attempt
    await sleep(500);
    const { result: evalResult } = await tab.send('Runtime.evaluate', {
      expression: `({ screen: document.title, shotDone: !!window.__shotDone })`,
      returnByValue: true,
    });
    console.log('page state:', JSON.stringify(evalResult.value));
    const { result: shotResult } = await tab.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    writeFileSync(join(here, 'playtest.jpg'), Buffer.from(shotResult.data, 'base64'));
    console.log('saved playtest.jpg');
  }

  const errors = tab.events.filter((e) =>
    (e.method === 'Runtime.exceptionThrown')
    || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')
    || (e.method === 'Network.loadingFailed' && !e.params.canceled));
  const failedReqs = tab.events.filter((e) => e.method === 'Network.responseReceived' && e.params.response.status >= 400);
  console.log('console/network errors:', JSON.stringify(errors, null, 1).slice(0, 2000));
  console.log('failed requests:', JSON.stringify(failedReqs.map((e) => e.params.response.url + ' ' + e.params.response.status)));
  tab.ws.close();
} catch (err) {
  console.error('playtest failed:', err);
  proc.kill();
  process.exit(1);
}
proc.kill();
process.exit(0);
