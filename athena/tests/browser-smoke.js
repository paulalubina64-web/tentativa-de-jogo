/* Teste de fumaça no navegador real (Chromium via Playwright).
 * Uso: node tests/browser-smoke.js   (requer o pacote "playwright" disponível no ambiente)
 * Verifica: telas renderizam sem erros de console, cadastro pela interface, sessão iniciada/encerrada,
 * upload de arquivo, persistência após recarregar, tema escuro, 390 px e 1280 px, demonstração separada. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const ROUTES = ['hoje', 'faculdade', 'faculdade/avaliacoes', 'planejamento', 'planejamento/pendencias', 'planejamento/rotina', 'planejamento/compromissos', 'planejamento/versoes',
  'estudar', 'estudar/biblioteca', 'estudar/edital', 'estudar/trilhas', 'praticar', 'praticar/banco', 'praticar/laboratorio', 'praticar/simulados', 'praticar/flashcards', 'praticar/erros',
  'praticar/pegadinhas', 'praticar/chefoes', 'conhecimento', 'conhecimento/vulnerabilidades', 'preparacao', 'preparacao/painel', 'conquistas', 'conquistas/missoes', 'conquistas/biblioteca',
  'conquistas/historico', 'config', 'config/memoria', 'config/parametros', 'config/dados', 'config/ia', 'config/funcionalidades', 'boasvindas'];

const results = [];
const check = (name, ok, info) => {
  results.push({ name, ok: !!ok, info: info || '' });
  console.log(`${ok ? 'ok    ' : 'FALHOU'} ${name}${info ? ' — ' + info : ''}`);
};

(async () => {
  const server = http.createServer((req, res) => {
    const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!p.startsWith(ROOT) || !fs.existsSync(p)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}/index.html`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  // fontes externas são opcionais: bloqueadas para o teste não depender de rede
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/net::ERR_FAILED|ERR_BLOCKED|fonts/.test(m.text()) && errors.push('console: ' + m.text()));
  const errCount = () => errors.length;
  const ready = () => page.waitForFunction(() => window.Athena && Athena.app && Athena.app.state);

  try {
    await page.goto(base);
    await ready();
    check('Abre vazio na entrevista inicial', (await page.evaluate(() => location.hash === '' && Athena.app.route.view)) === 'boasvindas' && (await page.evaluate(() => Athena.app.state.subjects.length)) === 0);

    // Entrevista: etapa 1 (perfil) pela interface
    await page.click('[data-action="ob-go"][data-step="1"]');
    await page.fill('form[data-form="ob"] input[name="name"]', 'Teste');
    await page.click('form[data-form="ob"] button.primary');
    check('Entrevista salva etapa parcial', (await page.evaluate(() => [Athena.app.state.profile.name, Athena.app.state.profile.onboarding.step].join())) === 'Teste,2');
    await page.click('[data-action="ob-later"]');

    // Cadastro de disciplina pela interface
    await page.goto(base + '#faculdade');
    await page.evaluate(() => Athena.app.actions['subject-form']({}));
    await page.fill('form[data-form="subject"] input[name="name"]', 'Direito Civil');
    await page.fill('form[data-form="subject"] textarea[name="program"]', '1. Posse\n2. Propriedade\n3. Servidões');
    await page.check('form[data-form="subject"] input[name="programToTopics"]');
    await page.click('form[data-form="subject"] button.primary');
    await page.waitForTimeout(150);
    const sub = await page.evaluate(() => ({ n: Athena.app.state.subjects.length, t: Athena.app.state.topics.length }));
    check('Cadastro de disciplina + assuntos pela interface', sub.n === 1 && sub.t >= 3, JSON.stringify(sub));

    // Avaliação + GERAR MINHA PREPARAÇÃO COMPLETA
    await page.evaluate(() => Athena.app.actions['assessment-form']({}));
    await page.fill('form[data-form="assessment"] input[name="name"]', 'P1');
    const d = await page.evaluate(() => Athena.util.addDays(Athena.util.dateStr(new Date()), 10));
    await page.fill('form[data-form="assessment"] input[name="date"]', d);
    await page.fill('form[data-form="assessment"] input[name="maxScore"]', '30');
    await page.$$eval('form[data-form="assessment"] input[name="topicIds[]"]', (els) => els.forEach((e) => (e.checked = true)));
    await page.click('form[data-form="assessment"] button[value="generate"]');
    await page.waitForTimeout(300);
    const plan = await page.evaluate(() => ({ a: Athena.app.state.assessments.length, tasks: Athena.app.state.tasks.filter((t) => t.status === 'planned').length, v: Athena.app.state.schedule.version }));
    check('Avaliação cadastrada e preparação gerada', plan.a === 1 && plan.tasks > 0, JSON.stringify(plan));

    // Sessão livre: iniciar e encerrar
    await page.goto(base + '#estudar');
    await page.waitForTimeout(100);
    await page.evaluate(() => Athena.app.actions['session-free']({}));
    await page.waitForTimeout(1200);
    const started = await page.evaluate(() => !!Athena.app.state.activeSession);
    await page.evaluate(() => Athena.app.actions['session-end']({}));
    await page.waitForTimeout(200);
    const modalForm = await page.$('#modal-root form');
    if (modalForm) await page.click('#modal-root form button.primary').catch(() => {});
    await page.waitForTimeout(200);
    const ended = await page.evaluate(() => !Athena.app.state.activeSession && Athena.app.state.sessions.length >= 1);
    check('Sessão de estudo iniciada e encerrada', started && ended, `iniciada=${started} encerrada=${ended}`);

    // Upload de arquivo na biblioteca
    await page.goto(base + '#estudar/biblioteca');
    await page.evaluate(() => Athena.app.actions['material-form']({}));
    await page.fill('form[data-form="material"] input[name="name"]', 'Anotação de teste');
    const tmp = path.join(require('os').tmpdir(), 'athena-smoke.txt');
    fs.writeFileSync(tmp, 'Posse é o exercício de fato de algum dos poderes inerentes à propriedade.');
    const fileInput = await page.$('form[data-form="material"] input[type="file"]');
    if (fileInput) await fileInput.setInputFiles(tmp);
    await page.click('form[data-form="material"] button.primary');
    await page.waitForTimeout(500);
    const mat = await page.evaluate(async () => {
      const m = Athena.app.state.materials[0];
      return m ? { n: Athena.app.state.materials.length, hasFile: !!(await Athena.db.getFile('file:' + m.id)) } : { n: 0 };
    });
    check('Upload de arquivo armazenado', mat.n === 1 && mat.hasFile, JSON.stringify(mat));

    // Persistência após recarregar
    await page.evaluate(() => Athena.db.flush());
    await page.waitForTimeout(300);
    await page.reload();
    await ready();
    const kept = await page.evaluate(() => ({ s: Athena.app.state.subjects.length, a: Athena.app.state.assessments.length, m: Athena.app.state.materials.length, ses: Athena.app.state.sessions.length }));
    check('Recarregar mantém os dados', kept.s === 1 && kept.a === 1 && kept.m === 1 && kept.ses >= 1, JSON.stringify(kept));

    // Todas as rotas, claro e escuro, 1280 e 390
    for (const [w, h, theme] of [[1280, 900, 'light'], [390, 844, 'dark']]) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate((t) => { Athena.app.state.profile.theme = t; Athena.app.render(); }, theme);
      for (const r of ROUTES) {
        const before = errCount();
        await page.evaluate((x) => (location.hash = '#' + x), r);
        await page.waitForTimeout(60);
        const info = await page.evaluate(() => ({ len: document.getElementById('main').innerHTML.length, overflow: document.documentElement.scrollWidth - window.innerWidth, theme: document.documentElement.dataset.theme }));
        const ok = errCount() === before && info.len > 200 && info.overflow <= 2 && info.theme === theme;
        check(`Tela #${r} (${w}px, ${theme})`, ok, ok ? '' : JSON.stringify(info) + ' ' + errors.slice(before).join(' | '));
      }
    }

    // Exportação real (PDF do cronograma) gera download
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => (location.hash = '#planejamento'));
    await page.waitForTimeout(100);
    const dl = page.waitForEvent('download', { timeout: 3000 }).catch(() => null);
    await page.click('[data-action="export-schedule"][data-fmt="pdf"]').catch(() => {});
    const file = await dl;
    let pdfOk = false;
    if (file) pdfOk = fs.readFileSync(await file.path()).slice(0, 5).toString() === '%PDF-';
    check('Exportação PDF do cronograma baixa um PDF válido', pdfOk);

    // Demonstração em banco separado
    await page.evaluate(() => { sessionStorage.setItem('athena-ns', 'athena-demo'); });
    await page.goto(base + '#hoje');
    await page.reload();
    await ready();
    const demo = await page.evaluate(() => ({ demo: Athena.app.state.meta.demo, subs: Athena.app.state.subjects.map((x) => x.name), banner: !document.getElementById('demo-flag').hidden }));
    check('Demonstração abre com dados fictícios rotulados', demo.demo && demo.banner && demo.subs.every((n) => /demo/.test(n)), JSON.stringify(demo));
    for (const r of ['hoje', 'planejamento', 'praticar', 'conhecimento', 'preparacao', 'preparacao/painel', 'conquistas']) {
      const before = errCount();
      await page.evaluate((x) => (location.hash = '#' + x), r);
      await page.waitForTimeout(60);
      check(`Demonstração #${r}`, errCount() === before, errors.slice(before).join(' | '));
    }

    // Fluxos interativos (na demonstração, para não tocar nos seus dados)
    const flow = async (name, fn) => {
      const before = errCount();
      let info;
      try {
        await page.evaluate(() => Athena.ui.close());
        info = await fn();
      } catch (e) {
        info = { ok: false, erro: e.message };
      }
      const ok = errCount() === before && info && info.ok !== false;
      check(name, ok, ok ? '' : JSON.stringify(info) + ' ' + errors.slice(before).join(' | '));
    };
    const st = (fn, arg) => page.evaluate(fn, arg);
    const submitModal = async () => {
      await page.locator('#modal-root form button.primary').last().click();
      await page.waitForTimeout(150);
    };
    const answerAll = async () => {
      for (let k = 0; k < 40; k++) {
        const done = await st(() => !Athena.app.ui.run || Athena.app.ui.run.i >= Athena.app.ui.run.ids.length);
        if (done) break;
        const radio = await page.$('form[data-form="answer"] input[name="chosen"]');
        if (radio) await radio.check();
        else {
          const ta = await page.$('form[data-form="answer"] textarea');
          if (ta) await ta.fill('resposta');
        }
        await page.click('form[data-form="answer"] button.primary');
        await page.waitForTimeout(40);
        const self = await page.$('[data-action="open-self"][data-ok="1"]');
        if (self) await self.click();
        await page.click('[data-action="run-next"]');
        await page.waitForTimeout(40);
      }
    };
    await flow('Prática: responder questões com confiança declarada', async () => {
      const before = await st(() => Athena.app.state.attempts.length);
      await page.evaluate(() => (location.hash = '#praticar'));
      await page.waitForTimeout(80);
      await st(() => Athena.app.forms['practice-start']({ count: 5 }));
      await page.waitForTimeout(80);
      await answerAll();
      const after = await st(() => Athena.app.state.attempts.length);
      const summary = await page.locator('#main').innerText();
      return { ok: after === before + 5 && /Resultado/.test(summary), before, after };
    });
    await flow('Chefão (6 fases) do início ao resultado', async () => {
      await st(() => Athena.app.actions['boss-start']({ id: 'demo_a1' }));
      await page.waitForTimeout(80);
      const n = await st(() => Athena.app.ui.run && Athena.app.ui.run.ids.length);
      await answerAll();
      const res = await st(() => Athena.app.ui.run.result);
      return { ok: n > 0 && !!res && typeof res.pct === 'number', n, pct: res && res.pct };
    });
    await flow('Simulado (reais + autorais) com gabarito ao final', async () => {
      await page.evaluate(() => (location.hash = '#praticar/simulados'));
      await page.waitForTimeout(80);
      await page.selectOption('form[data-form="simulado"] select[name="assessmentId"]', 'demo_a1');
      await page.selectOption('form[data-form="simulado"] select[name="origin"]', '');
      await page.click('form[data-form="simulado"] button.primary');
      await page.waitForTimeout(80);
      await answerAll();
      const sim = await st(() => Athena.app.state.simulados.slice(-1)[0]);
      return { ok: !!sim && !!sim.finishedAt && sim.answers.length > 0, n: sim && sim.answers.length };
    });
    await flow('Flashcard: mostrar resposta e avaliar', async () => {
      await page.evaluate(() => (location.hash = '#praticar/flashcards'));
      await page.waitForTimeout(80);
      const before = await st(() => Athena.app.state.flashcards.reduce((n, c) => n + (c.log || []).length, 0));
      await page.click('[data-action="card-show"]');
      await page.click('[data-action="card-rate"] >> nth=2');
      const after = await st(() => Athena.app.state.flashcards.reduce((n, c) => n + (c.log || []).length, 0));
      return { ok: after === before + 1, before, after };
    });
    await flow('Check-in de tarefa concluída (com XP)', async () => {
      const id = await st(() => (Athena.app.state.tasks.find((t) => t.status === 'planned' && !t.exerciseCount) || Athena.app.state.tasks.find((t) => t.status === 'planned')).id);
      const xp = await st(() => Athena.game.total(Athena.app.state));
      await st((x) => Athena.app.actions['task-checkin']({ id: x }), id);
      await page.waitForTimeout(80);
      await submitModal();
      const t = await st((x) => Athena.app.state.tasks.find((y) => y.id === x), id);
      const xp2 = await st(() => Athena.game.total(Athena.app.state));
      return { ok: (!t || t.status === 'done') && xp2 > xp, status: t && t.status, xp, xp2 };
    });
    await flow('"Preciso adaptar meu dia" reorganiza o plano', async () => {
      const v = await st(() => Athena.app.state.schedule.generatedAt);
      await st(() => Athena.app.actions['adapt-day']({}));
      await page.waitForTimeout(80);
      await submitModal();
      const v2 = await st(() => Athena.app.state.schedule.generatedAt);
      return { ok: v2 !== v, v, v2 };
    });
    await flow('Desfazer última reorganização', async () => {
      await page.evaluate(() => (location.hash = '#planejamento'));
      await page.waitForTimeout(80);
      const v = await st(() => (Athena.app.state.schedule.versions || []).length);
      await page.click('[data-action="version-undo"]');
      await page.waitForTimeout(80);
      if (await page.$('[data-action="confirm-yes"]')) await page.click('[data-action="confirm-yes"]');
      await page.waitForTimeout(80);
      const v2 = await st(() => (Athena.app.state.schedule.versions || []).length);
      return { ok: v2 !== v, v, v2 };
    });
    await flow('"Ainda não entendi" cria nova abordagem', async () => {
      const n = await st(() => Athena.app.state.extraUnits.length);
      await page.evaluate(() => (location.hash = '#estudar'));
      await page.waitForTimeout(80);
      await st(() => Athena.app.actions['not-understood']({}));
      await page.waitForTimeout(80);
      await page.selectOption('form[data-form="not-understood"] select[name="topicId"]', 'demo_s1_t3');
      await submitModal();
      const n2 = await st(() => Athena.app.state.extraUnits.length);
      return { ok: n2 > n, n, n2 };
    });
    await flow('Exportação XLSX de todos os dados', async () => {
      await page.evaluate(() => (location.hash = '#config/dados'));
      await page.waitForTimeout(80);
      const dl = page.waitForEvent('download', { timeout: 8000 });
      dl.catch(() => {});
      await page.click('[data-action="export-all"][data-fmt="xlsx"]');
      const f = await dl;
      const head = fs.readFileSync(await f.path()).slice(0, 2).toString();
      return { ok: head === 'PK', head };
    });
    await flow('Backup completo → restauração validada', async () => {
      const dl = page.waitForEvent('download', { timeout: 8000 });
      dl.catch(() => {});
      await page.click('[data-action="backup"][data-files="1"]');
      const f = await dl;
      const file = await f.path();
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const subs = data.state.subjects.length;
      await st(() => Athena.app.commit((s) => s.subjects.push({ id: 'tmp_x', name: 'Temporária', grading: s.subjects[0].grading, classes: [] })));
      const copy = path.join(require('os').tmpdir(), 'athena-backup-smoke.json');
      fs.copyFileSync(file, copy);
      await page.setInputFiles('form[data-form="restore"] input[type="file"]', copy);
      await page.click('form[data-form="restore"] button');
      await page.waitForTimeout(150);
      await page.click('[data-action="confirm-yes"]');
      await page.waitForTimeout(300);
      const now = await st(() => Athena.app.state.subjects.length);
      return { ok: data.format === 'athena-backup' && now === subs, subs, now };
    });
    await flow('Restaurar arquivo inválido não altera nada', async () => {
      const bad = path.join(require('os').tmpdir(), 'athena-bad.json');
      fs.writeFileSync(bad, JSON.stringify({ subjects: 'x' }));
      const n = await st(() => Athena.app.state.subjects.length);
      await page.setInputFiles('form[data-form="restore"] input[type="file"]', bad);
      await page.click('form[data-form="restore"] button');
      await page.waitForTimeout(150);
      const txt = await page.locator('#modal-root').innerText();
      await st(() => Athena.ui.close());
      const n2 = await st(() => Athena.app.state.subjects.length);
      return { ok: n === n2 && /inválido/i.test(txt), n, n2 };
    });
    await page.screenshot({ path: path.join(process.env.SMOKE_SHOTS || require('os').tmpdir(), 'athena-demo-hoje.png') }).catch(() => {});
    await page.evaluate(() => sessionStorage.setItem('athena-ns', 'athena'));
    await page.goto(base + '#faculdade');
    await page.reload();
    await ready();
    const mine = await page.evaluate(() => Athena.app.state.subjects.map((x) => x.name));
    check('Seus dados continuam separados da demonstração', mine.length === 1 && mine[0] === 'Direito Civil', JSON.stringify(mine));
  } catch (e) {
    check('Execução do roteiro', false, e.message);
  }
  check('Nenhum erro de console no total', errors.length === 0, errors.slice(0, 5).join(' | '));
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} ok, ${failed} falha(s)`);
  process.exit(failed ? 1 : 0);
})();
