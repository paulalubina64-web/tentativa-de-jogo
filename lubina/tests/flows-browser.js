/* Fluxos completos no navegador real, com o relógio controlado (03/12/2026 14:00 Bahia). */
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright');
const { serve } = require('./serve');
const results = [];
const check = (name, ok, extra) => {
  results.push([ok ? 'OK  ' : 'FALHA', name, extra || '']);
};
(async () => {
  const { srv, url } = await serve(path.join(__dirname, '..', 'dist'));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date('2026-12-03T17:00:00Z') });
  await page.goto(url);
  await page.waitForSelector('.hero img');
  const st = (fn, arg) => page.evaluate(fn, arg);

  // 1) concluir pela lista de hoje → vai para Concluídas, progresso 1/4
  const nActs = await st(() => L.app.state.activities.length);
  await page.click('section[aria-labelledby="h-hoje"] .tick');
  await page.waitForTimeout(100);
  const prog = await page.textContent('.prog-num');
  check('concluir atualiza progresso do dia', /1\s*de 4/.test(prog.replace(/\s+/g, ' ')), prog.trim());
  check('concluída aparece em "Concluídas hoje"', (await page.$$('#h-conc ~ ul .row.done')).length === 1);

  // 2) recarregar mantém os dados e não recria a semente
  await st(() => L.db.flush());
  await page.reload();
  await page.waitForSelector('.hero img');
  const after = await st(() => ({ n: L.app.state.activities.length, done: L.app.state.activities.filter((a) => a.status === 'concluida').length, v: L.app.state.seed.version }));
  check('persistência após recarregar', after.n === nActs && after.done === 1, JSON.stringify(after));

  // 3) Pomodoro com tempo passando: 41 min → excedente; contar só o planejado; parcial
  const aid = await st(() => L.app.nextActivity().id);
  await page.click('.next-card [data-a="pomo-start-act"]');
  await page.click('.choices [data-v="def"]');
  await page.waitForSelector('[data-a="pomo-pause"]');
  await page.clock.fastForward('41:00');
  await page.waitForTimeout(1200);
  const shown = await page.textContent('[data-pomo-time]');
  check('Pomodoro mostra excedente "+01:0x"', /^\+01:0\d$/.test(shown.trim()), shown);
  await page.click('[data-a="pomo-finish"]');
  await page.click('.choices [data-v="target"]');
  await page.click('.choices [data-v="partial"]');
  await page.waitForSelector('form[data-form="partial"]');
  await page.click('form[data-form="partial"] button.primary');
  await page.waitForTimeout(200);
  const pr = await st((id) => {
    const a = L.model.activity(L.app.state, id);
    return { status: a.status, doneMin: a.doneMin, spent: L.actions.spentOf(L.app.state, id), sessions: L.app.state.sessions.length };
  }, aid);
  check('Pomodoro registra 40 min (sem excedente) e parcial não duplica tempo', pr.spent === 40 && pr.status === 'parcial' && pr.doneMin === 40, JSON.stringify(pr));

  // 4) Pomodoro sobrevive a recarregar a página
  await st(() => L.app.go('pomodoro'));
  check('após o foco a pausa é oferecida, sem começar sozinha', !!(await page.$('[data-a="pomo-break"]')) && !(await st(() => L.pomo.view(L.app.state, Date.now()).running)));
  await page.click('.pomo-ctrl [data-a="pomo-skip"]');
  await page.click('[data-a="pomo-go"]');
  await page.clock.fastForward('05:00');
  await st(() => L.db.flush());
  await page.reload();
  await page.waitForSelector('.ring-box');
  await page.waitForTimeout(1100);
  const t2 = await page.textContent('[data-pomo-time]');
  check('Pomodoro continua certo após recarregar', /^3[45]:\d\d$/.test(t2.trim()), t2);
  await page.click('[data-a="pomo-reset"]');
  await page.click('[data-confirm]');

  // 5) redimensionar bloco na agenda muda a duração
  await st(() => {
    L.app.ui.agenda.date = '2026-12-04';
    L.app.go('agenda');
  });
  const h = await page.$('.blk.act .rsz');
  const box = await h.boundingBox();
  const info = await h.evaluate((e) => ({ id: e.getAttribute('data-id'), dur: L.model.activity(L.app.state, e.getAttribute('data-id')).dur }));
  await page.mouse.move(box.x + box.width / 2, box.y + 4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 4 + 16, { steps: 4 });
  await page.mouse.up();
  await page.waitForSelector('[data-confirm]');
  await page.click('[data-confirm]');
  await page.waitForTimeout(150);
  const nd = await st((id) => L.model.activity(L.app.state, id).dur, info.id);
  check('redimensionar muda a duração (+10 min)', nd === info.dur + 10, info.dur + ' → ' + nd);
  const audit = await st(() => L.planner.audit(L.app.state).filter((x) => x.type === 'sobreposicao').length);
  check('sem sobreposições depois do redimensionamento', audit === 0, String(audit));

  // 6) criar atividade recorrente pelo formulário
  await st(() => L.app.openActivity(null, null, {}));
  await page.fill('form[data-form="activity"] [name=title]', 'Leitura da lei seca');
  await page.fill('form[data-form="activity"] [name=date]', '2026-12-09');
  await page.fill('form[data-form="activity"] [name=start]', '09:00');
  await page.fill('form[data-form="activity"] [name=dur]', '20');
  await page.selectOption('form[data-form="activity"] [name=recFreq]', 'daily');
  await page.fill('form[data-form="activity"] [name=recUntil]', '2026-12-12');
  await page.click('form[data-form="activity"] button.primary');
  await page.waitForTimeout(150);
  const occ = await st(() => ['2026-12-09', '2026-12-12', '2026-12-13'].map((d) => L.cal.activitiesOn(L.app.state, d).some((x) => x.a.title === 'Leitura da lei seca')));
  check('recorrência diária até 12/12', occ.join() === 'true,true,false', occ.join());

  // 7) excluir + desfazer
  const victim = await st(() => L.app.state.activities.find((a) => a.title === 'Leitura da lei seca').id);
  await st((id) => L.app.deleteActivity(id, 'all', null), victim);
  await page.click('.toast .btn');
  await page.waitForTimeout(100);
  check('excluir e desfazer', await st((id) => !!L.model.activity(L.app.state, id), victim));

  // 8) backup baixa um JSON válido; arquivo inválido é recusado sem alterar nada
  await st(() => {
    L.app.ui.cfgTab = 'dados';
    L.app.go('config');
  });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-a="backup"]')]);
  const tmp = path.join(os.tmpdir(), 'lubina-test-backup.json');
  await dl.saveAs(tmp);
  const data = JSON.parse(fs.readFileSync(tmp, 'utf8'));
  check('backup JSON válido', data.app === 'lubina' && Array.isArray(data.state.activities) && (await st((d) => L.model.validate(d).ok, data)));
  const bad = path.join(os.tmpdir(), 'lubina-bad.json');
  fs.writeFileSync(bad, JSON.stringify({ app: 'outro', x: 1 }));
  const before = await st(() => L.app.state.activities.length);
  await page.setInputFiles('[data-c="restore-file"]', bad);
  await page.waitForSelector('.modal .mtitle');
  const title = await page.textContent('.modal .mtitle');
  check('backup inválido é recusado', title.includes('inválido') && before === (await st(() => L.app.state.activities.length)), title);
  await page.keyboard.press('Escape');

  // 9) pesquisa sem acento
  await st(() => L.app.handlers['search-open']());
  await page.fill('[data-i="search"]', 'producao antecipada');
  await page.waitForTimeout(100);
  check('pesquisa ignora acentos', (await page.$$('.res')).length > 0);
  await page.keyboard.press('Escape');

  // 10) acessibilidade básica: Esc fecha modal e devolve o foco
  await page.focus('[data-a="backup"]');
  await page.keyboard.press('Control+k');
  await page.waitForSelector('.modal');
  await page.keyboard.press('Escape');
  const focusBack = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-a'));
  check('Esc fecha e devolve o foco', focusBack === 'backup', focusBack);

  check('nenhum erro de JavaScript', errors.length === 0, errors.join(' | '));
  await browser.close();
  srv.close();
  results.forEach((r) => console.log(r.join(' · ')));
  process.exit(results.some((r) => r[0] !== 'OK  ') ? 1 : 0);
})();
