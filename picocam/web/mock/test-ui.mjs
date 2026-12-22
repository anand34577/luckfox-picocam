// Browser checks for two live-view bugs that were reported by users, run against the mock camera:
//   1. "Reconnect" must open exactly one new connection per click (it used to loop forever)
//   2. the status badges must sit below the picture, never on top of the camera's own time overlay
//   npm run build && npm run mock &   then   npm run test:ui
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';

const base = process.env.MOCK || 'http://localhost:8099';
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
if (!chrome) throw new Error('Chrome not found: set CHROME=/path/to/chrome');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const live = async () => (await fetch(`${base}/__mock/live`)).json();
let failed = 0;
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) failed++; };

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] });
const pg = await browser.newPage();
await pg.setViewport({ width: 1440, height: 900 });
// count from what is already there: the mock keeps counting for as long as it runs, so the check must
// work when it is started once and the test is run twice against it
const beforeOpen = (await live()).opened;
await pg.goto(`${base}/#/live`, { waitUntil: 'networkidle0' });
await sleep(800);
const start = (await live()).opened;
check(start === beforeOpen + 1, `one live connection after opening the page (got ${start - beforeOpen})`);

// 1. Reconnect, three clicks with pauses: exactly three new connections, and then it stays quiet
for (let i = 0; i < 3; i++) {
  await pg.click('button[title="Reconnect"]', { delay: 20 }).catch(async () => { await pg.evaluate(() => document.querySelector('[title="Reconnect"]').click()); });
  await sleep(700);
}
await sleep(5000);  // the old bug kept opening sockets here, every 2 s, forever
const afterClicks = (await live()).opened;
check(afterClicks === start + 3, `3 Reconnect clicks open 3 new connections and no more (got ${afterClicks - start} in ~7 s)`);
check((await live()).open === 1, `exactly one connection is open at the end (got ${(await live()).open})`);

// 2. the camera restarts (all connections dropped): one automatic retry per drop, not a storm
const before = (await live()).opened;
await fetch(`${base}/__mock/live`, { method: 'POST' });
await sleep(5500);
const retried = (await live()).opened - before;
check(retried >= 1 && retried <= 3, `a dropped connection is retried by itself, calmly (${retried} new in 5.5 s)`);
check((await live()).open === 1, 'and it ends with one open connection');

// 3. layout: the badges are below the picture
const geo = await pg.evaluate(() => {
  const player = document.querySelector('.player').getBoundingClientRect();
  const bar = document.querySelector('.hudbar').getBoundingClientRect();
  return { playerBottom: player.bottom, barTop: bar.top };
});
check(geo.barTop >= geo.playerBottom - 1, `status badges start below the picture (${Math.round(geo.barTop)} >= ${Math.round(geo.playerBottom)})`);

// 4. phone width: the page title is readable (one line, not squeezed), no horizontal scrolling
await pg.setViewport({ width: 390, height: 844 });
await sleep(400);
const phone = await pg.evaluate(() => ({
  titleHeight: document.querySelector('.topbar h1').getBoundingClientRect().height,
  scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}));
check(phone.titleHeight < 30, `page title stays on one line on a phone (height ${Math.round(phone.titleHeight)} px)`);
check(phone.scroll <= 0, `no horizontal scrolling on a phone (${phone.scroll} px)`);

await browser.close();
if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log('all UI checks passed');
