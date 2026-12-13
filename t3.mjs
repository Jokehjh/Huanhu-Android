import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/usr/local/bin/chromium', args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2 });
const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
await p.goto('file:///tmp/dp/index.html'); await p.waitForTimeout(700);
await p.locator('[aria-label="打开播放卡"]').first().click({ force: true });
await p.waitForTimeout(700);
await p.screenshot({ path: '/tmp/dp/h0.png' });
const t0 = Date.now();
await p.locator('[aria-label="打开播放页"]').first().click();
const shots = [90, 200, 330, 460, 600, 820];
let last = 0;
for (const ms of shots) { await p.waitForTimeout(ms - last); last = ms; await p.screenshot({ path: `/tmp/dp/h${ms}.png` }); console.log('shot', ms, 'navCount', await p.evaluate(()=>window.__nav)); }
await p.waitForTimeout(300);
console.log('final nav', await p.evaluate(()=>window.__nav), 'overlayLeft', await p.evaluate(()=>document.querySelectorAll('div[aria-hidden="true"]').length), errs);
await b.close();
