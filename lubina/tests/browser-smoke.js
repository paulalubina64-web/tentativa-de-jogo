/* Teste de fumaça no navegador real (Chromium): abre todas as telas, executa os fluxos principais e coleta erros. */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { serve } = require('./serve');
const OUT = process.env.SHOTS || path.join(__dirname, '..', 'shots');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { srv, url } = await serve(path.join(__dirname, '..', 'dist'));
  const browser = await chromium.launch();
  const errors = [];
  const run = async (name, viewport, fn) => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date('2026-12-03T17:00:00Z'));
    page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(name + ' console: ' + m.text()));
    await page.goto(url);
    await page.waitForSelector('.hero img');
    await fn(page);
    await ctx.close();
  };
  const shot = async (page, n, view) => {
    await page.waitForTimeout(250);
    return page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: !view });
  };
  const nav = (page, to) => page.evaluate((t) => L.app.go(t), to);
  await run('desktop', { width: 1366, height: 900 }, async (page) => {
    await shot(page, '01-inicio');
    await nav(page, 'agenda');
    await shot(page, '02-agenda-dia');
    await page.click('[data-a="ag-step"][data-v="1"]');
    await shot(page, '03-agenda-sexta');
    await page.click('[data-a="ag-view"][data-v="semana"]');
    await shot(page, '04-agenda-semana');
    await page.click('[data-a="ag-view"][data-v="mes"]');
    await shot(page, '05-agenda-mes');
    await nav(page, 'materias');
    await shot(page, '06-materias');
    await page.evaluate(() => L.app.go('materia', 'sub_pc'));
    await page.click('[data-a="topic-open"][data-id="t_pc_aud"]');
    await shot(page, '07-materia-pc');
    await nav(page, 'atividades');
    await shot(page, '08-atividades');
    await page.click('[data-a="atv-tab"][data-v="pendencias"]');
    await shot(page, '09-pendencias');
    await page.click('[data-a="deficit"]');
    await page.waitForSelector('.modal');
    await shot(page, '10-viabilidade', true);
    await page.keyboard.press('Escape');
    // abrir e salvar uma atividade
    const first = await page.$('.row [data-a="open-act"]');
    await first.click();
    await page.waitForSelector('form[data-form="activity"]');
    await shot(page, '11-atividade-modal', true);
    await page.keyboard.press('Escape');
    await nav(page, 'pomodoro');
    await shot(page, '12-pomodoro');
    await page.click('[data-a="pomo-go"]');
    await page.waitForTimeout(1200);
    await shot(page, '13-pomodoro-rodando');
    await page.click('[data-a="pomo-finish"]');
    await page.waitForTimeout(300);
    await nav(page, 'config');
    for (const t of ['aparencia', 'agenda', 'atividades', 'pomodoro', 'dados']) {
      await page.click(`[data-a="cfg-tab"][data-v="${t}"]`);
      await shot(page, '14-config-' + t);
    }
    await page.evaluate(() => L.app.handlers['search-open']());
    await page.fill('[data-i="search"]', 'revelia');
    await page.waitForTimeout(100);
    await shot(page, '15-pesquisa', true);
  });
  await run('iphone', { width: 390, height: 844 }, async (page) => {
    await shot(page, '20-iphone-inicio');
    await nav(page, 'agenda');
    await shot(page, '21-iphone-agenda');
    await page.click('.fab');
    await shot(page, '22-iphone-fab', true);
    await page.click('[data-a="new"][data-kind="atividade"]');
    await shot(page, '23-iphone-nova', true);
  });
  await run('ipad', { width: 820, height: 1180 }, async (page) => {
    await shot(page, '30-ipad-inicio');
  });
  await browser.close();
  srv.close();
  if (errors.length) {
    console.log('ERROS:\n' + errors.join('\n'));
    process.exit(1);
  }
  console.log('Fumaça OK · telas em ' + OUT);
})();
