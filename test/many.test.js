// Mange billeder på én gang, når Claude kun tager 4 pr. gang. Kør: node test/many.test.js
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), T = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const srv = http.createServer((q, r) => { const p = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); if (!fs.existsSync(p)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': T[p.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(p)); });
(async () => {
  await new Promise(ok => srv.listen(0, ok)); const b = await chromium.launch(), p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    window.calls = []; window.failAt = 0; let n = 0;
    const s = async () => {}; s.limits = async () => ({ images: { maxCount: 4 } });
    s.json = async (t, o) => { calls.push(o.images.length); if (calls.length === failAt) throw { code: window.failCode }; return { items: o.images.map(() => ({ kind: 'income', text: 'Job ' + ++n, date: '2026-04-01', amount: 1000 + n, cur: 'DKK', country: 'Danmark', tax: 0, dk: 0 })) }; };
    window.claude = { use: async k => k === 'sample' ? s : null };
  });
  const png = fs.readFileSync(path.join(root, 'icons/icon-192.png')), pics = n => Array.from({ length: n }, (_, i) => ({ name: `loen${i}.png`, mimeType: 'image/png', buffer: png }));
  const run = async (files, failAt = 0, failCode = '') => { await p.goto(`http://localhost:${srv.address().port}/`); await p.evaluate(([a, c]) => { failAt = a; failCode = c; }, [failAt, failCode]); await p.setInputFiles('#file', files); await idle(); };
  const idle = () => p.waitForFunction(() => !document.getElementById('file').disabled), rows = () => p.locator('#drafts .item').count(), calls = () => p.evaluate(() => calls);
  await run(pics(30)); assert.equal(await rows(), 30); assert.deepEqual(await calls(), [4, 4, 4, 4, 4, 4, 4, 2]); assert(await p.isHidden('#again'));
  // Grænsen nås undervejs: det læste beholdes, og resten kan tages bagefter
  await run(pics(10), 2, 'rate_limited'); assert.equal(await rows(), 4); assert.match(await p.textContent('#stat'), /6 billeder mangler/);
  await p.click('#again'); await idle(); assert.equal(await rows(), 10);
  // Ét hold svarer forkert: de andre læses alligevel
  await run(pics(12), 2, 'invalid_json'); assert.equal(await rows(), 8); await p.click('#again'); await idle(); assert.equal(await rows(), 12);
  // En ødelagt fil stopper ikke de andre
  await run([{ name: 'ødelagt.png', mimeType: 'image/png', buffer: Buffer.from('x') }, ...pics(5)]); assert.equal(await rows(), 5); assert.match(await p.textContent('#stat'), /ødelagt\.png/);
  assert.deepEqual(errs, []); console.log('Mange billeder virker'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
