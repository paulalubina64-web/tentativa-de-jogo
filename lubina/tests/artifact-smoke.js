/* Teste do MODO ARTEFATO com uma imitação local das capacidades do Claude (db, user, downloads).
 * A imitação aplica as regras que importam: documentos de no máximo 256 KiB, caminhos com número par de segmentos
 * e área privada data/users/<id>. Verifica: salvar na "conta", recarregar sem cópia local e reencontrar tudo,
 * dados antigos do Athena detectados e preservados (não importados), backup pelo canal de downloads.
 * Uso: node tools/bundle.js && node tests/artifact-smoke.js */
const path = require('path');
const { chromium } = require('playwright');
const { serve } = require('./serve');
const results = [];
const check = (name, ok, info) => {
  results.push(ok);
  console.log(`${ok ? 'ok    ' : 'FALHOU'} ${name}${info ? ' — ' + info : ''}`);
};

const MOCK = () => {
  const KEY = 'mock-claude-db';
  const load = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const saveAll = (o) => localStorage.setItem(KEY, JSON.stringify(o));
  const segs = (p) => p.split('/').filter(Boolean);
  const UID = 'u123';
  const parity = (p, even) => {
    if ((segs(p).length % 2 === 0) !== even) throw new TypeError('parity ' + p);
    if (!segs(p).every((s) => /^[A-Za-z0-9_\-.~:@+]+$/.test(s))) throw new TypeError('bad segment ' + p);
  };
  window.__mock = { writes: 0, maxDoc: 0, downloads: [] };
  // dados antigos do Athena já gravados na conta (mesmo artefato)
  if (!localStorage.getItem(KEY)) {
    const legacy = JSON.stringify({ subjects: [{ id: 1 }, { id: 2 }, { id: 3 }], tasks: [{ id: 1 }], questions: [{ id: 1 }, { id: 2 }], meta: { updatedAt: '2026-11-30T10:00:00Z' } });
    saveAll({ 'data/users/u123/athena~state.m': { ids: ['athena~state.c.x1'], length: legacy.length }, 'data/users/u123/athena~state.c.x1': { s: legacy } });
  }
  const docRef = (p) => {
    parity(p, true);
    return {
      id: segs(p).pop(),
      path: p,
      async get() {
        const d = load()[p];
        return { id: segs(p).pop(), exists: !!d, data: () => d };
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
      async delete() {
        const o = load();
        delete o[p];
        saveAll(o);
      },
      collection: (c) => colRef(p + '/' + c)
    };
  };
  const colRef = (p) => {
    parity(p, false);
    return { path: p, doc: (id) => docRef(p + '/' + id) };
  };
  const caps = {
    db: { doc: docRef, collection: colRef },
    user: { id: async () => UID },
    downloads: {
      async save({ filename, data }) {
        if (!/\.(json|txt|md|csv)$/i.test(filename)) throw { code: 'rejected_extension' };
        window.__mock.downloads.push({ filename, size: data.size, head: await data.slice(0, 20).text() });
        return { status: 'saved' };
      }
    }
  };
  window.claude = { use: async (n) => caps[n] || null };
};

(async () => {
  const { srv, url } = await serve(path.join(__dirname, '..', 'dist'));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(MOCK);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-12-03T17:00:00Z'));
  await page.goto(url);
  await page.waitForSelector('.hero img');
  await page.evaluate(() => L.db.flush());
  await page.waitForTimeout(500);

  const info = await page.evaluate(() => ({ inArtifact: L.host.inArtifact, mode: L.db.mode, legacy: L.app.state.meta.legacy, writes: window.__mock.writes, maxDoc: window.__mock.maxDoc, save: document.getElementById('save-status').textContent }));
  check('detecta o ambiente do artefato e salva na conta', info.inArtifact && info.mode === 'remote' && info.writes > 0, `${info.writes} gravações, maior documento ${Math.round(info.maxDoc / 1024)} KB`);
  check('documentos abaixo de 256 KiB', info.maxDoc <= 256 * 1024);
  check('indicador "Salvo na sua conta do Claude"', /conta do Claude/.test(info.save), info.save);
  check('dados do Athena detectados e não importados', info.legacy && info.legacy.found && info.legacy.subjects === 3, JSON.stringify(info.legacy));
  check('aviso de Athena preservado no primeiro uso', !!(await page.$('[data-a="dismiss-first"]')));
  const subj = await page.evaluate(() => L.app.state.subjects.map((s) => s.name).join(','));
  check('nada do Athena foi importado (só as matérias novas)', subj === 'Direitos Reais,Processo Civil', subj);

  // altera algo, apaga a cópia local (IndexedDB) e recarrega: deve vir da conta
  await page.evaluate(() => {
    const a = L.app.state.activities.find((x) => x.plan && x.plan.key === 'sub_pc:video:pc01');
    L.app.commit((s) => L.actions.complete(s, a.id));
  });
  await page.evaluate(() => L.db.flush());
  await page.waitForTimeout(400);
  await page.evaluate(() => new Promise((r) => {
    const q = indexedDB.deleteDatabase('lubina');
    q.onsuccess = q.onerror = q.onblocked = () => r();
  }));
  await page.reload();
  await page.waitForSelector('.hero img');
  const back = await page.evaluate(() => ({ done: L.app.state.activities.filter((a) => a.status === 'concluida').map((a) => a.plan && a.plan.key), n: L.app.state.activities.length, mode: L.db.mode }));
  check('recarregar sem cópia local reencontra os dados na conta', back.mode === 'remote' && back.done.includes('sub_pc:video:pc01'), JSON.stringify(back.done));
  check('a semente não é recriada (sem duplicatas)', back.n === (await page.evaluate(() => new Set(L.app.state.activities.map((a) => a.plan && a.plan.key ? a.plan.key : a.id)).size)));

  // navegação interna (sem mexer no endereço) e backup pelo canal de downloads
  const href0 = await page.evaluate(() => location.href);
  await page.evaluate(() => {
    L.app.ui.cfgTab = 'dados';
    L.app.go('config');
  });
  check('navegação interna não altera o endereço', href0 === (await page.evaluate(() => location.href)));
  await page.click('[data-a="backup"]');
  await page.waitForTimeout(400);
  const dl = await page.evaluate(() => window.__mock.downloads);
  check('backup sai pelo canal de downloads do Claude', dl.length === 1 && /^lubina-backup-2026-12-03\.json$/.test(dl[0].filename) && dl[0].head.startsWith('{'), JSON.stringify(dl[0] || {}));
  await page.click('[data-a="legacy-dl"]');
  await page.waitForTimeout(400);
  const dl2 = await page.evaluate(() => window.__mock.downloads);
  check('cópia do Athena pode ser baixada', dl2.length === 2 && /athena-backup/.test(dl2[1].filename));
  const athenaIntact = await page.evaluate(() => !!JSON.parse(localStorage.getItem('mock-claude-db'))['data/users/u123/athena~state.m']);
  check('dados do Athena continuam intactos na conta', athenaIntact);
  check('nenhum erro de JavaScript', errors.length === 0, errors.join(' | '));
  await browser.close();
  srv.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
