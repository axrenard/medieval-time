import { chromium } from 'playwright-core';
const [html, out, from = '0', to = '99'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'msedge' });
const page = await (await browser.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1 })).newPage();
await page.goto('file:///' + html);
await page.evaluate(([a, b]) => { [...document.querySelectorAll('figure')].forEach((f, i) => { if (i < a || i > b) f.remove(); }); }, [Number(from), Number(to)]);
await page.waitForTimeout(400);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
