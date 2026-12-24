// Forskellen mellem at køre inde i Claude og som selvstændig app på telefon eller computer.
// Inde i Claude: tal på kontoen, og Claude læser billeder. Selvstændigt: tal på enheden og egen nøgle til Claude.
const Platform = (() => {
  const inClaude = !!window.claude?.use;
  const use = name => inClaude ? window.claude.use(name).catch(() => null) : Promise.resolve(null);
  const PRE = 'modelskat:', KEY = 'modelskat-key';

  // Samme metoder som databasen i Claude, så resten af appen er ens
  function localStore() {
    const subs = new Set();
    const all = () => Object.keys(localStorage).filter(k => k.startsWith(PRE)).flatMap(k => {
      try { const d = JSON.parse(localStorage.getItem(k)); return [{ id: k.slice(PRE.length), data: () => d }]; } catch { return []; }
    });
    const tell = () => subs.forEach(f => f({ docs: all() }));
    addEventListener('storage', tell); // En anden fane har gemt noget
    return {
      doc: id => ({
        async set(d) { localStorage.setItem(PRE + id, JSON.stringify(d)); tell(); },
        async delete() { localStorage.removeItem(PRE + id); tell(); },
      }),
      onSnapshot(f, fail) { subs.add(f); try { f({ docs: all() }); } catch (e) { fail(e); } },
    };
  }

  async function store() {
    if (!inClaude) { navigator.storage?.persist?.().catch(() => {}); return localStore(); }
    const [db, user] = await Promise.all([use('db'), use('user')]), id = user && await user.id();
    return db && id ? db.collection('data/users/' + id) : null;
  }

  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
  const str = { type: 'string' }, num = { type: 'number' };
  const obj = p => ({ type: 'object', properties: p, required: Object.keys(p), additionalProperties: false });
  const SCHEMA = obj({ items: { type: 'array', items: obj({ kind: { type: 'string', enum: ['income', 'expense', 'payment'] }, text: str, date: str, paid: str, amount: num, cur: str, country: str, tax: num, dk: num, cat: str }) }, note: str });

  const getKey = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const setKey = k => k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY);

  // Claude direkte fra enheden, med brugerens egen nøgle
  const own = {
    limits: async () => ({ images: { maxCount: 20 } }),
    async json(prompt, { images = [], signal } = {}) {
      const content = [];
      for (const i of images) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await b64(i) } });
      content.push({ type: 'text', text: prompt });
      let r;
      try {
        r = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST', signal,
          headers: { 'content-type': 'application/json', 'x-api-key': getKey(), 'anthropic-version': '2023-06-01', 'anthropic-beta': 'server-side-fallback-2026-07-01', 'anthropic-dangerous-direct-browser-access': 'true' },
          body: JSON.stringify({ model: 'claude-opus-5-6', max_tokens: 16000, fallbacks: 'default', output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } }, messages: [{ role: 'user', content }] }),
        });
      } catch { throw { code: 'offline' }; }
      if (!r.ok) throw { code: r.status === 401 || r.status === 403 ? 'bad_key' : r.status === 429 ? 'rate_limited' : 'http_' + r.status };
      const a = await r.json();
      if (a.stop_reason !== 'end_turn') throw { code: a.stop_reason === 'max_tokens' ? 'too_long' : 'invalid_json' };
      try { return JSON.parse(a.content.filter(b => b.type === 'text').map(b => b.text).join('')); } catch { throw { code: 'invalid_json' }; }
    },
  };
  const ai = () => inClaude ? use('sample') : Promise.resolve(getKey() ? own : null);

  // Den Europæiske Centralbanks kurser. Kun valuta og dato sendes
  async function ecbRates(list) {
    return (await Promise.all(list.map(async x => {
      try {
        const r = await fetch(`https://api.frankfurter.dev/v1/${x.date}?base=${x.cur}&symbols=DKK`);
        return r.ok ? { ...x, rate: (await r.json()).rates?.DKK } : null;
      } catch { return null; }
    }))).filter(Boolean);
  }

  async function save(filename, text, type) {
    if (inClaude) {
      const d = await use('downloads');
      if (!d) throw { code: 'no_downloads' };
      return d.save({ filename, data: new Blob([text], { type }) });
    }
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type }));
    a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
  }

  // PDF-lønsedler laves om til billeder, én pr. side
  async function pdfPages(file, max) {
    const base = new URL('lib/', document.baseURI), lib = await import(new URL('pdf.min.mjs', base));
    lib.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', base).href;
    const task = lib.getDocument({ data: await file.arrayBuffer() }), pdf = await task.promise, out = [];
    try {
      if (pdf.numPages > max) throw { code: 'many_pages', max };
      for (let n = 1; n <= pdf.numPages; n++) {
        const p = await pdf.getPage(n), v = p.getViewport({ scale: 1 }), viewport = p.getViewport({ scale: 1600 / Math.max(v.width, v.height) });
        const canvas = document.createElement('canvas'); canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        await p.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
        out.push(await new Promise(ok => canvas.toBlob(ok, 'image/jpeg', .92)));
      }
    } finally { task.destroy(); }
    return out;
  }

  // Installation
  let prompt = null, onInstall = () => {};
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; onInstall(); });
  addEventListener('appinstalled', () => { prompt = null; onInstall(); });
  async function installState() {
    if (inClaude) {
      const d = await use('desktop'), s = await d?.install?.state?.().catch(() => null);
      return s === 'available' ? { go: () => d.install.request() } : { text: s === 'installed' ? 'Appen er installeret på denne computer.' : 'Åbn den her side i Claude-appen på en computer for at installere den med eget vindue og ikon.' };
    }
    if (standalone()) return { text: 'Appen er installeret.' };
    if (prompt) return { go: async () => { const p = prompt; prompt = null; await p.prompt(); onInstall(); } };
    return { text: /iphone|ipad/i.test(navigator.userAgent) ? 'Tryk på Del i Safari, og vælg Føj til hjemmeskærm.' : 'Åbn browserens menu, og vælg Installer app eller Føj til startskærm.' };
  }
  if (!inClaude && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

  return { inClaude, store, ai, getKey, setKey, ecbRates, save, pdfPages, installState, onInstall: f => onInstall = f };
})();
