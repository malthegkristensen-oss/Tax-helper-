// Kør: node test/app.test.js  (kræver Playwright)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.env.SHOTS;
const T = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const srv = http.createServer((q, r) => { const p = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); if (!p.startsWith(root) || !fs.existsSync(p)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(p)); });
(async () => {
  await new Promise(ok => srv.listen(0, ok)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, locale: 'da-DK' }), p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  let sent;
  await c.route('https://api.frankfurter.dev/**', r => r.fulfill({ json: { rates: { DKK: 7.47 } }, headers: { 'access-control-allow-origin': '*' } }));
  await c.route('https://api.anthropic.com/**', r => { const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: h }); sent = r.request().postDataJSON(); return r.fulfill({ headers: h, json: { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ items: [{ kind: 'income', text: 'Show <b>Milano</b>', date: '2026-03-02', paid: '', amount: 1000, cur: 'EUR', country: 'Italy', tax: 0, dk: 0, cat: '' }], note: '' }) }] } }); });
  await p.goto(url); assert.match(await p.textContent('#big'), /^0/);
  const add = async (kind, text, date, amount) => { await p.click('#tadd'); await p.selectOption('#i_kind', kind); await p.fill('#i_text', text); await p.fill('#i_date', date); await p.fill('#i_amount', amount); await p.click('#form .main'); };
  await add('income', 'Kampagne København', '2026-05-04', '20.000'); await add('expense', 'Fly til Paris', '2026-05-02', '1.500,50');
  await add('income', 'Showroom', '2026-09-10', '12000');
  assert.match(await p.textContent('#big'), /12\.200/); // 40 % af 32.000 - 1.500,50
  await p.click('#tabs [data-go=loen]'); assert.equal(await p.locator('.mon div').count(), 12);
  if (shots) await p.screenshot({ path: shots + '/loen.png' });
  // PDF læses med egen nøgle
  await p.goto(url + '#app'); await p.fill('#k_api', 'sk-ant-test-1234567890'); await p.click('#ksave');
  const pdf = path.join(require('os').tmpdir(), 'loen-test.pdf'), pg = await c.newPage(); await pg.setContent('<h1>Milano 1000 EUR</h1>'); await pg.pdf({ path: pdf }); await pg.close();
  await p.click('#tabs [data-go=overblik]'); await p.setInputFiles('#file', pdf); await p.waitForSelector('#review:not([hidden])', { timeout: 20000 }).catch(async e => { throw Error(await p.textContent('#stat')); });
  assert.equal(sent.messages[0].content[0].type, 'image'); assert.match(await p.textContent('#drafts'), /Show <b>Milano<\/b>/); // vises som tekst, ikke kode
  if (shots) await p.screenshot({ path: shots + '/tjek.png' });
  await p.click('#saveall'); await p.waitForSelector('#review', { state: 'hidden' });
  await p.goto(url + '#app');
  const dl = async sel => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]); const f = path.join(require('os').tmpdir(), d.suggestedFilename()); await d.saveAs(f); return f; };
  const csv = fs.readFileSync(await dl('#csv'), 'utf8'); assert.equal(csv.split('\r\n').length, 5); assert.match(csv, /1500,5/);
  const bk = await dl('#bk'); assert(!fs.readFileSync(bk, 'utf8').includes('sk-ant'));
  if (shots) await p.screenshot({ path: shots + '/app.png', fullPage: true });
  await p.click('#wipe'); await p.click('#cfy'); await p.waitForSelector('#cf', { state: 'hidden' }); await p.reload(); assert.match(await p.textContent('#big'), /^0/);
  await p.setInputFiles('#rs', bk); await p.waitForFunction(() => /4 linjer gendannet/.test(document.getElementById('tt').textContent));
  // Uden internet
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller);
  srv.close(); srv.closeAllConnections(); await c.setOffline(true); await p.goto(url + '#overblik'); await p.reload();
  assert.match(await p.textContent('#big'), /\d{2}\.\d{3}/);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  if (shots) { await p.screenshot({ path: shots + '/mobil.png' }); await p.setViewportSize({ width: 1200, height: 800 }); await p.screenshot({ path: shots + '/pc.png' }); }
  assert.deepEqual(errs, []); console.log('Alt virker'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
