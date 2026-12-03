/* Teste do MODO ARTEFATO com uma imitação local das capacidades do Claude (db, user, assets, downloads, sample).
 * A imitação aplica as mesmas regras que importam aqui: documentos de no máximo 256 KiB, caminhos com número par
 * de segmentos, área privada data/users/<id>, arquivos servidos em /_blob/<id>.
 * Verifica: salvar na "conta", recarregar e reencontrar tudo (inclusive estado grande, em vários pedaços),
 * arquivo da biblioteca, demonstração separada, navegação interna, downloads e IA pela conta.
 * Uso: node tests/artifact-smoke.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const results = [];
const check = (name, ok, info) => {
  results.push(ok);
  console.log(`${ok ? 'ok    ' : 'FALHOU'} ${name}${info ? ' — ' + info : ''}`);
};

// Roda dentro da página antes de qualquer script: imita window.claude.
const MOCK = () => {
  const KEY = 'mock-claude-db';
  const load = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const saveAll = (o) => localStorage.setItem(KEY, JSON.stringify(o));
  const segs = (p) => p.split('/').filter(Boolean);
  const UID = 'u123';
  const check = (p, even) => {
    const n = segs(p).length;
    if ((n % 2 === 0) !== even) throw new TypeError('parity ' + p);
    if (!segs(p).every((s) => /^[A-Za-z0-9_\-.~:@+]+$/.test(s))) throw new TypeError('bad segment ' + p);
  };
  window.__mock = { writes: 0, maxDoc: 0, downloads: [], samples: 0 };
  const docRef = (p) => {
    check(p, true);
    return {
      id: segs(p).pop(),
      path: p,
      async get() {
        const d = load()[p];
        return { id: segs(p).pop(), exists: !!d, data: () => d, metadata: { fromCache: false, hasPendingWrites: false } };
      },
      async set(data) {
        const size = new Blob([JSON.stringify(data)]).size;
        window.__mock.maxDoc = Math.max(window.__mock.maxDoc, size);
        if (size > 256 * 1024) throw { code: 'invalid_argument', message: 'document over 256 KiB' };
        if (!p.startsWith('data/users/' + UID + '/')) throw { code: 'invalid_argument', message: 'not your subtree' };
        const o = load();
        o[p] = JSON.parse(JSON.stringify(data));
        saveAll(o);
        window.__mock.writes++;
      },
      async update(data) {
        const o = load();
        if (!o[p]) throw { code: 'invalid_argument', message: 'missing' };
        Object.assign(o[p], data);
        saveAll(o);
      },
      async delete() {
        const o = load();
        delete o[p];
        saveAll(o);
      },
      collection: (c) => colRef(p + '/' + c)
    };
  };
  const colRef = (p) => {
    check(p, false);
    return { path: p, doc: (id) => docRef(p + '/' + (id || Math.random().toString(36).slice(2))) };
  };
  const blobs = {};
  const caps = {
    db: { doc: docRef, collection: colRef },
    user: { id: async () => UID, isOwner: async () => true, canEdit: async () => true },
    assets: {
      async upload(blob) {
        const id = 'as' + Math.random().toString(36).slice(2);
        const buf = await blob.arrayBuffer();
        const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
        const o = JSON.parse(localStorage.getItem('mock-assets') || '{}');
        o[id] = { b64, type: blob.type };
        localStorage.setItem('mock-assets', JSON.stringify(o));
        blobs[id] = blob;
        return { id, url: '/_blob/' + id, sizeBytes: blob.size, contentType: blob.type };
      },
      async delete(id) {
        const o = JSON.parse(localStorage.getItem('mock-assets') || '{}');
        delete o[id];
        localStorage.setItem('mock-assets', JSON.stringify(o));
      }
    },
    downloads: {
      async save({ filename, data }) {
        const size = data instanceof Blob ? data.size : String(data).length;
        if (!/\.(txt|json|md|docx|csv|pdf|xlsx|zip|html)$/i.test(filename)) throw { code: 'rejected_extension', message: filename };
        window.__mock.downloads.push({ filename, size, head: data instanceof Blob ? await data.slice(0, 5).text() : String(data).slice(0, 5) });
        return { status: 'saved' };
      }
    },
    sample: Object.assign(async () => ({ text: 'ok', truncated: false }), {
      json: async (input) => {
        window.__mock.samples++;
        if (/Diga "ok"/.test(input)) return { status: 'ok' };
        return { questions: [{ stem: 'Questão gerada pela IA de teste?', options: ['A', 'B', 'C', 'D'], answer_index: 1, explanation: 'Porque sim (teste).', trap: '', difficulty: 2 }] };
      }
    })
  };
  window.claude = { use: async (name) => caps[name] || null };
};

(async () => {
  const server = http.createServer((req, res) => {
    const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' });
    fs.createReadStream(p).pipe(res);
  }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}/athena.html`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  // /_blob/<id> servido a partir do armazenamento da imitação
  await ctx.route(/\/_blob\//, async (route) => {
    const id = route.request().url().split('/_blob/')[1];
    const page = route.request().frame().page();
    const a = await page.evaluate((x) => JSON.parse(localStorage.getItem('mock-assets') || '{}')[x], id);
    if (!a) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ status: 200, contentType: a.type, body: Buffer.from(a.b64, 'base64') });
  });
  await ctx.addInitScript(MOCK);
  // IndexedDB indisponível, como num quadro isolado restritivo: a conta tem de bastar
  await ctx.addInitScript(() => Object.defineProperty(window, 'indexedDB', { get() { throw new Error('bloqueado'); } }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/fonts|ERR_|404/.test(m.text()) && errors.push(m.text()));
  const ready = () => page.waitForFunction(() => window.Athena && Athena.app && Athena.app.state, null, { timeout: 20000 });
  const st = (fn, a) => page.evaluate(fn, a);

  try {
    await page.goto(base);
    await ready();
    check('Modo artefato detectado e salvando na conta', (await st(() => [Athena.host.inArtifact, Athena.db.mode].join())) === 'true,remote');
    check('Começa vazio (entrevista inicial)', (await st(() => Athena.app.route.view)) === 'boasvindas');

    // Navegação interna (sem depender de #rota/sub na URL)
    await page.click('[data-action="ob-done"]');
    await page.click('#nav a[href="#planejamento"]');
    await page.click('nav.tabs a[href="#planejamento/rotina"]');
    check('Navegação interna por abas', (await st(() => Athena.app.route.view + '/' + Athena.app.route.parts.join('/'))) === 'planejamento/rotina' && (await st(() => location.hash)) === '');

    // Cadastro e preparação
    await st(() => Athena.app.actions['subject-form']({}));
    await page.fill('form[data-form="subject"] input[name="name"]', 'Direito Civil');
    await page.fill('form[data-form="subject"] textarea[name="program"]', Array.from({ length: 25 }, (_, i) => `${i + 1}. Assunto número ${i + 1} — conteúdo com acentuação`).join('\n'));
    await page.check('form[data-form="subject"] input[name="programToTopics"]');
    await page.click('form[data-form="subject"] button.primary');
    await st(() => Athena.app.actions['assessment-form']({}));
    await page.fill('form[data-form="assessment"] input[name="name"]', 'P1');
    await page.fill('form[data-form="assessment"] input[name="date"]', await st(() => Athena.util.addDays(Athena.util.dateStr(new Date()), 40)));
    await page.$$eval('form[data-form="assessment"] input[name="topicIds[]"]', (els) => els.forEach((e) => (e.checked = true)));
    await page.click('form[data-form="assessment"] button[value="generate"]');
    await page.waitForTimeout(300);
    // Estado grande: muitas questões autorais para forçar vários pedaços
    await st(() => Athena.app.commit((s) => {
      for (let i = 0; i < 900; i++) s.questions.push(Athena.questions.newQuestion({ origin: 'authored', stem: `Pergunta de treino número ${i} sobre posse, propriedade e servidões — com ç, ã e é? ${'x'.repeat(200)}`, options: ['a', 'b', 'c', 'd'], answer: i % 4, topicId: s.topics[i % s.topics.length].id, subjectId: s.subjects[0].id }));
    }));
    await st(() => Athena.db.flush());
    const size = await st(() => JSON.stringify(Athena.app.state).length);
    const mock = await st(() => window.__mock);
    check('Estado grande dividido em pedaços < 256 KiB', size > 300000 && mock.maxDoc < 256 * 1024, `estado ${Math.round(size / 1024)} KB, maior documento ${Math.round(mock.maxDoc / 1024)} KB`);

    // Arquivo na biblioteca (vai para "assets")
    await st(() => Athena.ui.close());
    await page.click('#nav a[href="#estudar"]');
    await st(() => Athena.app.actions['material-form']({}));
    await page.fill('form[data-form="material"] input[name="name"]', 'Resumo');
    const tmp = path.join(require('os').tmpdir(), 'athena-art.txt');
    fs.writeFileSync(tmp, 'Posse é o exercício de fato de algum dos poderes inerentes à propriedade.');
    await page.setInputFiles('form[data-form="material"] input[type="file"]', tmp);
    await page.click('form[data-form="material"] button.primary');
    await page.waitForTimeout(600);
    await st(() => Athena.db.flush());

    // Recarregar: tudo volta da "conta"
    const before = await st(() => ({ s: Athena.app.state.subjects.length, q: Athena.app.state.questions.length, t: Athena.app.state.tasks.length, m: Athena.app.state.materials.length }));
    await page.reload();
    await ready();
    const after = await st(() => ({ s: Athena.app.state.subjects.length, q: Athena.app.state.questions.length, t: Athena.app.state.tasks.length, m: Athena.app.state.materials.length }));
    check('Recarregar reencontra tudo na conta', JSON.stringify(before) === JSON.stringify(after) && after.q === 900, JSON.stringify(after));
    const txt = await st(async () => {
      const m = Athena.app.state.materials[0];
      const b = await Athena.db.getFile(m.fileKey);
      const pages = await Athena.db.getFile('text:' + m.id);
      return { file: b && (await b.text()).slice(0, 5), pages: pages && pages.length };
    });
    check('Arquivo e texto extraído recuperados após recarregar', txt.file === 'Posse' && txt.pages >= 1, JSON.stringify(txt));

    // Abrir material dentro do artefato (sem nova aba)
    await page.click('#nav a[href="#estudar"]');
    await page.click('nav.tabs a[href="#estudar/biblioteca"]');
    await st(() => Athena.app.actions['material-open']({ id: Athena.app.state.materials[0].id }));
    await page.waitForTimeout(200);
    check('Material abre dentro da página', /Posse é o exercício/.test(await page.locator('#modal-root').innerText()));
    await st(() => Athena.ui.close());

    // Downloads pela capacidade da plataforma
    await page.click('#nav a[href="#config"]');
    await page.click('nav.tabs a[href="#config/dados"]');
    await page.click('[data-action="backup"][data-files="0"]');
    await page.click('[data-action="export-all"][data-fmt="xlsx"]');
    await page.waitForTimeout(400);
    await st(() => Athena.app.actions['cards-export'] && Athena.app.commit((s) => s.flashcards.push(Athena.review.newCard('Frente', 'Verso', {}))));
    await st(() => Athena.app.actions['cards-export']({ fmt: 'anki' }));
    await page.waitForTimeout(300);
    const dls = await st(() => window.__mock.downloads);
    check('Downloads saem pela capacidade do Claude (JSON, XLSX, Anki .txt)', dls.length === 3 && /\.json$/.test(dls[0].filename) && dls[1].head.startsWith('PK') && /\.txt$/.test(dls[2].filename), dls.map((d) => d.filename).join(', '));

    // IA pela conta do Claude (sem chave)
    await page.click('nav.tabs a[href="#config/ia"]');
    check('Tela de IA sem pedido de chave', !(await page.$('input[name="key"]')));
    await page.check('form[data-form="ai"] input[name="consent"]');
    await page.check('form[data-form="ai"] input[name="enabled"]');
    await page.click('form[data-form="ai"] button.primary');
    await st(() => Athena.ai.questionDialog());
    await page.click('#modal-root form button.primary');
    await page.waitForTimeout(500);
    const ai = await st(() => Athena.app.state.questions.filter((q) => q.origin === 'ai').map((q) => q.source));
    check('Questão gerada pela conta do Claude, rotulada como IA', ai.length === 1 && /sua conta/.test(ai[0]), JSON.stringify(ai));

    // Demonstração separada, sem recarregar
    await st(() => Athena.app.actions['demo-enter']());
    await page.waitForFunction(() => Athena.app.state && Athena.app.state.meta.demo);
    const demo = await st(() => Athena.app.state.subjects.map((x) => x.name));
    await st(() => Athena.app.actions['demo-exit']());
    await page.waitForFunction(() => Athena.app.state && !Athena.app.state.meta.demo);
    const mine = await st(() => Athena.app.state.questions.length);
    check('Demonstração separada e volta aos seus dados', demo.every((n) => /demo/.test(n)) && mine === 901, `demo=${demo.length} meus=${mine}`);

    // Falha ao ler a conta NÃO apaga nada
    await page.evaluate(() => { localStorage.setItem('mock-break', '1'); localStorage.removeItem('athena:state'); });
    await ctx.addInitScript(() => {
      if (localStorage.getItem('mock-break')) {
        localStorage.removeItem('athena:state'); // sem cópia local: o único caminho é a conta, que está inacessível
        const orig = window.claude.use;
        window.claude = { use: async (n) => { const c = await orig(n); if (n !== 'db') return c; return { collection: (p) => ({ doc: (id) => Object.assign({}, c.collection(p).doc(id), { get: async () => { throw { code: 'unavailable', message: 'sem rede' }; } }) }), doc: c.doc }; } };
      }
    });
    await page.reload();
    await page.waitForSelector('[data-action="reload-data"]', { timeout: 30000 });
    const writesBefore = await st(() => window.__mock.writes);
    await page.waitForTimeout(1500);
    const stillThere = await st(() => Object.keys(JSON.parse(localStorage.getItem('mock-claude-db'))).length);
    check('Sem acesso à conta: avisa e não sobrescreve nada', (await st(() => window.__mock.writes)) === writesBefore && writesBefore === 0 && stillThere > 3);
  } catch (e) {
    check('Execução do roteiro', false, e.message);
  }
  check('Nenhum erro de console', errors.length === 0, errors.slice(0, 4).join(' | '));
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed} ok, ${failed} falha(s)`);
  process.exit(failed ? 1 : 0);
})();
