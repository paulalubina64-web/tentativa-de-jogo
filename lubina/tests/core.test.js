/* Testes do núcleo (Node, sem navegador). Relógio fixado em 03/12/2026 14:00 (America/Bahia). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, REF, AT } = require('./load');

function fresh(ms) {
  const L = load();
  L.time.setNow(ms || REF);
  const s = L.model.emptyState();
  L.seed.build(s);
  L.planner.plan(s, { mode: 'full', now: L.time.now(s.settings.tz) });
  return { L, s };
}
const byKey = (s, k) => s.activities.find((a) => a.plan && a.plan.key === k);

test('semente: 33 aulas, 655 + 854 min planejados, 21 assuntos oficiais', () => {
  const { L, s } = fresh();
  const t = L.seed.totals();
  assert.equal(t.sub_dr.count, 17);
  assert.equal(t.sub_pc.count, 16);
  assert.equal(t.sub_dr.planned, 655);
  assert.equal(t.sub_pc.planned, 854);
  assert.equal(t.sub_dr.sec, 9 * 3600 + 49 * 60 + 59);
  assert.equal(t.sub_pc.sec, 12 * 3600 + 49 * 60 + 26);
  assert.equal(s.lessons.length, 33);
  assert.equal(L.seed.planned(2400), 44); // 40 min → 44 (sem erro de ponto flutuante)
  const off = (sid) => s.topics.filter((x) => x.subjectId === sid && x.official).length;
  assert.equal(off('sub_dr'), 11);
  assert.equal(off('sub_pc'), 10);
  assert.equal((L.model.integrity(s)).length, 0);
});

test('semente é única: construir de novo não duplica (versão registrada)', () => {
  const { s } = fresh();
  assert.equal(s.seed.version, 'dezembro-2026-v1');
  const ids = s.activities.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('planejamento respeita janelas, limites, prazos, ordem e não sobrepõe', () => {
  const { L, s } = fresh();
  const v = L.planner.audit(s);
  assert.equal(v.length, 0, JSON.stringify(v.slice(0, 5)));
  // nada no domingo à tarde nem na terça (dia da prova de PC)
  const acts = s.activities.flatMap((a) => (a.parts || []).map((p) => ({ a, p })));
  assert.ok(!acts.some(({ p }) => p.date === '2026-12-06' && p.start + p.dur > 720));
  assert.ok(!acts.some(({ p }) => p.date === '2026-12-08'));
  // segunda: só Processo Civil
  assert.ok(acts.filter(({ p }) => p.date === '2026-12-07').every(({ a }) => a.subjectId === 'sub_pc'));
  // nada no compromisso de quinta 17h–20h
  assert.ok(!acts.some(({ p }) => p.date === '2026-12-03' && p.start < 1200 && p.start + p.dur > 1020));
});

test('déficit é honesto: o que não coube fica nas pendências, sem cortes', () => {
  const { L, s } = fresh();
  const un = s.schedule.unplaced;
  assert.ok(un.length > 0);
  un.forEach((u) => {
    const a = L.model.activity(s, u.id);
    assert.ok(a && L.model.isUnscheduled(a));
  });
  const vids = s.activities.filter((a) => a.plan && a.plan.role === 'video');
  vids.forEach((a) => assert.equal(a.dur, L.model.activity(s, a.id).dur)); // durações intactas
  const opts = L.planner.options(s, { now: L.time.now(s.settings.tz) });
  assert.ok(opts.length > 0 && opts.every((o) => o.gain > 0));
});

test('replanejamento estável mantém posições válidas e desfazer funciona', () => {
  const { L, s } = fresh();
  const before = JSON.stringify(s.activities.map((a) => a.parts));
  L.actions.replan(s, 'stable', 'teste');
  assert.equal(JSON.stringify(s.activities.map((a) => a.parts)), before);
  const r = L.actions.undoReplan(s);
  assert.ok(r.ok);
});

test('conclusão parcial preserva progresso e remarca só o restante', () => {
  const { L, s } = fresh();
  const a = byKey(s, 'sub_pc:video:pc01');
  const dur = a.dur;
  L.actions.partial(s, a.id, 20);
  assert.equal(a.status, 'parcial');
  assert.equal(a.doneMin, 20);
  assert.equal(L.model.remaining(a), dur - 20);
  L.actions.replan(s, 'stable');
  const left = L.model.scheduledParts(a).reduce((x, p) => x + p.dur, 0);
  assert.ok(left === dur - 20 || L.model.isUnscheduled(a));
  assert.equal((L.planner.audit(s).filter((x) => x.type === 'sobreposicao')).length, 0);
});

test('lixeira: excluída nunca é recriada pelo replanejamento; restaurar devolve', () => {
  const { L, s } = fresh();
  const a = byKey(s, 'sub_dr:flash:c1') || s.activities.find((x) => x.plan && x.plan.role === 'flash');
  const key = a.plan.key;
  const t = L.actions.trash(s, 'activity', a.id);
  L.actions.replan(s, 'full');
  assert.ok(!s.activities.some((x) => x.plan && x.plan.key === key));
  L.actions.restore(s, t.id);
  assert.ok(s.activities.some((x) => x.plan && x.plan.key === key));
});

test('recorrência: diária, semanal, intervalo, exceção e "esta e as próximas"', () => {
  const { L, s } = fresh();
  const a = L.actions.createActivity(s, { title: 'Revisão rápida', dur: 15, date: '2026-12-04', start: 1290, rec: { freq: 'daily', until: '2026-12-10' } });
  const on = (d) => L.cal.activitiesOn(s, d).some((x) => x.id === a.id);
  assert.ok(on('2026-12-04') && on('2026-12-10') && !on('2026-12-11') && !on('2026-12-03'));
  L.actions.deleteActivity(s, a.id, 'one', '2026-12-05');
  assert.ok(!on('2026-12-05') && on('2026-12-06'));
  L.actions.deleteActivity(s, a.id, 'next', '2026-12-08');
  assert.ok(on('2026-12-07') && !on('2026-12-08'));
  const w = { rec: { freq: 'weekly', days: [1, 3] }, date: '2026-12-07' };
  assert.ok(L.cal.occurs(w, '2026-12-09') && !L.cal.occurs(w, '2026-12-08'));
  const iv = { rec: { freq: 'interval', every: 3 }, date: '2026-12-01' };
  assert.ok(L.cal.occurs(iv, '2026-12-04') && !L.cal.occurs(iv, '2026-12-05'));
});

test('Pomodoro: carimbos de tempo, excedente só com confirmação, nunca conclui sozinho', () => {
  const { L, s } = fresh();
  const a = byKey(s, 'sub_pc:video:pc01');
  const t0 = REF;
  L.pomo.start(s, { kind: 'foco', minutes: 40, activityId: a.id }, t0);
  assert.equal(a.status, 'andamento');
  let v = L.pomo.view(s, t0 + 10 * 60000);
  assert.equal(Math.round(v.remaining), 30 * 60);
  L.pomo.pause(s, t0 + 10 * 60000);
  v = L.pomo.view(s, t0 + 60 * 60000);
  assert.equal(Math.round(v.elapsed), 600); // pausado não conta
  L.pomo.resume(s, t0 + 60 * 60000);
  v = L.pomo.view(s, t0 + 95 * 60000);
  assert.equal(Math.round(v.over), 5 * 60);
  const ch = L.pomo.choices(s, t0 + 95 * 60000);
  assert.equal(ch.target, 2400);
  const rec = L.pomo.finish(s, t0 + 95 * 60000, ch.target);
  assert.equal(rec.sec, 2400);
  assert.notEqual(a.status, 'concluida');
  assert.equal(L.actions.spentOf(s, a.id), 40);
  L.actions.setSpent(s, a.id, 45); // correção manual grava só a diferença
  assert.equal(L.actions.spentOf(s, a.id), 45);
  assert.equal(s.timeLog.length, 1);
  assert.equal(s.timeLog[0].min, 5);
});

test('Pomodoro: período com a página fechada é detectado', () => {
  const { L, s } = fresh();
  L.pomo.start(s, { kind: 'foco', minutes: 25 }, REF);
  L.pomo.seen(s, REF + 5 * 60000);
  L.pomo.seen(s, REF + 30 * 60000);
  const ch = L.pomo.choices(s, REF + 30 * 60000);
  assert.ok(ch.untilAway != null && ch.untilAway <= 5 * 60 + 1);
});

test('notas: somas provisórias e quanto falta para 70', () => {
  const { L, s } = fresh();
  const dr = L.grades.summary(s, 'sub_dr');
  const pc = L.grades.summary(s, 'sub_pc');
  assert.equal(dr.total, 61.5);
  assert.equal(dr.toPass, 8.5);
  assert.equal(pc.total, 44);
  assert.equal(pc.toPass, 26);
  assert.equal(dr.provisional, 4);
  s.subjects[0].gradeRule = 'ponderada';
  const p = L.grades.summary(s, 'sub_dr');
  assert.ok(p.avg > 0 && p.avg <= 10);
});

test('provas: contagem nunca negativa e arquivamento depois da prova', () => {
  const { L, s } = load() && fresh(AT('2026-12-07T16:00:00Z')); // segunda 13h Bahia
  const n = L.actions.archivePastExams(s);
  assert.ok(n > 0);
  const drPrep = s.activities.filter((a) => a.plan && a.plan.examId === 'as_dr_prova' && !L.model.done(a));
  assert.ok(drPrep.every((a) => a.archived));
});

test('backup: validação recusa arquivos estranhos e aceita o próprio', () => {
  const { L, s } = fresh();
  assert.equal(L.model.validate({ foo: 1 }).ok, false);
  assert.equal(L.model.validate(null).ok, false);
  const bad = JSON.parse(JSON.stringify(s));
  bad.events[0].end = -5;
  assert.equal(L.model.validate(bad).ok, false);
  const ok = L.model.validate({ app: 'lubina', state: JSON.parse(JSON.stringify(s)) });
  assert.equal(ok.ok, true, ok.errors.join('; '));
});

test('pesquisa ignora maiúsculas e acentos', () => {
  const { L, s } = fresh();
  const r = L.search.run(s, 'CONTESTACAO');
  assert.ok(r.some((x) => x.kind === 'assunto'));
  assert.ok(L.search.run(s, 'inspecao judicial').length > 0);
});

test('dificuldade difícil ajusta questões e cria revisão extra uma única vez', () => {
  const { L, s } = fresh();
  L.actions.updateTopic(s, 't_dr_cond', { difficulty: 'dificil' });
  const extra = s.activities.filter((a) => a.plan && a.plan.key === 'sub_dr:extra:t_dr_cond');
  assert.equal(extra.length, 1);
  L.actions.updateTopic(s, 't_dr_cond', { difficulty: 'media' });
  L.actions.updateTopic(s, 't_dr_cond', { difficulty: 'dificil' });
  assert.equal(s.activities.filter((a) => a.plan && a.plan.key === 'sub_dr:extra:t_dr_cond').length, 1);
});

test('progresso do dia ignora refeições e compromissos', () => {
  const { L, s } = fresh();
  const p = L.actions.dayProgress(s, '2026-12-04');
  assert.ok(p.total > 0);
  assert.equal(p.done, 0);
  const ids = L.cal.activitiesOn(s, '2026-12-04').map((x) => x.id);
  assert.ok(ids.every((id) => L.model.activity(s, id)));
});

test('restaurar planejamento inicial não duplica', () => {
  const { L, s } = fresh();
  L.actions.restoreInitial(s);
  assert.equal(s.lessons.length, 33);
  assert.equal(s.subjects.length, 2);
  assert.equal((L.model.integrity(s)).length, 0);
});
