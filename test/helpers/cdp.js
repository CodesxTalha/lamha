// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Lamha contributors. See LICENSE.
'use strict';
// Minimal Chrome DevTools Protocol driver for headless Chromium-family browsers (Brave, Chrome, Chromium, Edge).
// Used by the browser tests only. Needs Node 22+ for the built-in WebSocket client.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

function findBrowser() {
  if (process.env.BROWSER) return process.env.BROWSER;
  const names = ['brave', 'brave-browser', 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'];
  const extra = ['/opt/brave-bin/brave', '/usr/bin/brave', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'];
  for (const p of extra) if (fs.existsSync(p)) return p;
  for (const n of names) { const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [n], { encoding: 'utf8' }); if (r.status === 0) return r.stdout.split(/\r?\n/)[0].trim(); }
  return null;
}
const getJSON = (url) => new Promise((res, rej) => http.get(url, (r) => { let d = ''; r.on('data', (c) => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }).on('error', rej));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Browser {
  constructor(proc, port, dir) { this.proc = proc; this.port = port; this.dir = dir; this.downloads = path.join(dir, 'downloads'); }
  static async launch() {
    const bin = findBrowser(); if (!bin) return null;
    if (typeof WebSocket === 'undefined') return null;
    const port = 9300 + Math.floor(Math.random() * 500), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lamha-test-'));
    fs.mkdirSync(path.join(dir, 'downloads'));
    const proc = spawn(bin, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(dir, 'profile'), '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--window-size=1400,1100', '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files'], { stdio: 'ignore' });
    const b = new Browser(proc, port, dir);
    for (let i = 0; i < 80; i++) { try { b.version = await getJSON('http://127.0.0.1:' + port + '/json/version'); return b; } catch (e) { await sleep(250); } }
    b.close(); throw new Error('browser did not start');
  }
  async page(url) {
    const tabs = await getJSON('http://127.0.0.1:' + this.port + '/json/list'); const t = tabs.find((x) => x.type === 'page');
    const p = new Page(new WebSocket(t.webSocketDebuggerUrl)); await p.ready();
    await p.send('Runtime.enable'); await p.send('Page.enable'); await p.send('DOM.enable');
    await p.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: this.downloads }).catch(() => {});
    if (url) await p.goto(url); return p;
  }
  close() { try { this.proc.kill('SIGTERM'); } catch (e) { /* already gone */ } setTimeout(() => { try { fs.rmSync(this.dir, { recursive: true, force: true }); } catch (e) { /* ignore */ } }, 1500).unref(); }
}

class Page {
  constructor(ws) { this.ws = ws; this.id = 0; this.cb = {}; this.logs = []; this.events = {};
    ws.onmessage = (m) => { const d = JSON.parse(m.data);
      if (d.id && this.cb[d.id]) { const c = this.cb[d.id]; delete this.cb[d.id]; d.error ? c.rej(new Error(JSON.stringify(d.error))) : c.res(d.result); }
      else if (d.method === 'Runtime.consoleAPICalled') this.logs.push(d.params.type + ': ' + d.params.args.map((a) => a.value !== undefined ? a.value : a.description).join(' '));
      else if (d.method === 'Runtime.exceptionThrown') this.logs.push('EXC: ' + (d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description || d.params.exceptionDetails.text));
      else if (d.method === 'Page.javascriptDialogOpening') this.send('Page.handleJavaScriptDialog', { accept: true });
      else if (d.method && this.events[d.method]) this.events[d.method].forEach((f) => f(d.params)); }; }
  ready() { return new Promise((r) => { this.ws.onopen = r; }); }
  send(method, params = {}) { return new Promise((res, rej) => { const id = ++this.id; this.cb[id] = { res, rej }; this.ws.send(JSON.stringify({ id, method, params })); }); }
  on(m, f) { (this.events[m] = this.events[m] || []).push(f); }
  async eval(expr, timeout = 600000) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout });
    if (r.exceptionDetails) throw new Error('page error: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async goto(url) { await this.send('Page.navigate', { url }); await new Promise((r) => { this.on('Page.loadEventFired', r); setTimeout(r, 30000); }); }
  async setFiles(selector, files) {
    const doc = await this.send('DOM.getDocument', { depth: 0 }); const q = await this.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector });
    await this.send('DOM.setFileInputFiles', { nodeId: q.nodeId, files });
  }
  async waitFor(expr, ms = 120000, step = 400) {
    const t0 = Date.now(); let last;
    while (Date.now() - t0 < ms) { try { if (await this.eval(expr)) return true; } catch (e) { last = e; } await sleep(step); }
    throw new Error('timeout waiting for: ' + expr + (last ? ' (' + last.message + ')' : ''));
  }
  async screenshot(file) { const r = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); }
}
module.exports = { Browser, findBrowser, sleep };
