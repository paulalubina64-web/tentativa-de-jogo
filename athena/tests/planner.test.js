/* Testes do motor de cronograma — os 15 cenários exigidos + emergência, bloqueio e versões. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load');
const F = require('./fixtures');

const A = load();
const U = A.util;
const NOW = new Date(2026, 11, 1, 8, 0); // terça, 01/12/2026 08:00

function noViolations(s, extra) {
  const v = A.planner.validate(s, s.tasks.filter((t) => t.status === 'planned'));
  assert.equal(v.length, 0, `violações: ${JSON.stringify(v)} ${extra || ''}`);
}
function planned(s) {
  return s.tasks.filter((t) => t.status === 'planned');
}
function scenario(nTopics, days, opts) {
  const s = F.build(A, opts);
  const sub = F.subject(s, 'Direito Administrativo');
  const ts = F.topics(A, s, sub, Array.from({ length: nTopics }, (_, i) => `Assunto ${i + 1}`));
  const a = F.assessment(s, sub, 'P1', U.addDays(U.dateStr(NOW), days), ts);
  return { s, sub, ts, a };
}

test('T1 · cinco avaliações próximas, pesos e dificuldades diferentes', () => {
  const s = F.build(A);
  const subs = ['Administrativo', 'Constitucional', 'Civil', 'Penal', 'Processo'].map((n, i) => F.subject(s, n));
  subs.forEach((sub, i) => {
    const ts = F.topics(A, s, sub, ['Fundamentos', 'Regras', 'Exceções'], { difficulty: 1 + i });
    F.assessment(s, sub, `Prova ${i + 1}`, U.addDays('2026-12-01', 3 + i), ts, { weight: 1 + i, maxScore: 10 + 5 * i });
  });
  const r = A.planner.replan(s, { now: NOW });
  noViolations(s);
  assert.equal(r.feasibility.assessments, 5);
  // todas as avaliações têm revisão de véspera (ou a pendência é declarada)
  s.assessments.forEach((a) => {
    const eve = planned(s).filter((t) => t.stage === 'eve' && t.assessmentId === a.id);
    assert.ok(eve.length || r.pending.some((p) => p.assessmentId === a.id && p.type === 'revisao-vespera'), `véspera de ${a.name}`);
  });
  // considera todas simultaneamente: mais de uma disciplina já no primeiro dia
  const first = planned(s).filter((t) => t.date === '2026-12-01');
  assert.ok(new Set(first.map((t) => t.subjectId)).size >= 2, 'intercala disciplinas');
  // toda tarefa termina antes da sua avaliação
  planned(s).forEach((t) => {
    const a = s.assessments.find((x) => x.id === t.assessmentId);
    assert.ok(U.dt(t.date, U.toMin(t.end)) <= U.dt(a.date, U.toMin(a.time)));
  });
});

test('T2 · tempo insuficiente para preparação completa: cobertura essencial antes de aprofundar', () => {
  const { s } = scenario(8, 2, { profile: { dailyLimitMin: 150, dailyGoalMin: 150 } });
  const r = A.planner.replan(s, { now: NOW });
  noViolations(s);
  assert.notEqual(r.feasibility.classification, 'viavel');
  assert.ok(r.feasibility.counts.essencial + r.feasibility.counts.pendente > 0);
  // a cobertura essencial vem antes do aprofundamento: nenhum assunto em nível 3 enquanto outro ficou pendente
  if (r.feasibility.counts.pendente) assert.equal(r.feasibility.counts.excelencia, 0);
  const byDay = U.groupBy(planned(s), (t) => t.date);
  Object.values(byDay).forEach((list) => assert.ok(U.sum(list, (t) => t.durationMin) <= 150));
});

test('T3 · atividades atrasadas são marcadas e reorganizadas sem duplicar', () => {
  const { s } = scenario(3, 6);
  A.planner.replan(s, { now: NOW });
  const firstDay = planned(s).filter((t) => t.date === '2026-12-01').map((t) => t.key);
  A.planner.replan(s, { now: new Date(2026, 11, 2, 7, 0) });
  const missed = s.tasks.filter((t) => t.status === 'missed');
  assert.equal(missed.length, firstDay.length);
  const keys = planned(s).map((t) => t.key);
  assert.equal(new Set(keys).size, keys.length, 'sem chaves duplicadas');
  firstDay.forEach((k) => assert.ok(keys.includes(k) || s.schedule.pending.length, `${k} reagendada`));
  planned(s).forEach((t) => assert.ok(t.date >= '2026-12-02'));
  noViolations(s);
});

test('T4 · compromisso inesperado sobre um bloco de estudo', () => {
  const { s } = scenario(3, 5);
  A.planner.replan(s, { now: NOW });
  const t0 = planned(s).sort(U.byKey((t) => t.date, (t) => t.start))[0];
  s.commitments.push({ id: 'c1', title: 'Consulta', kind: 'fixed', date: t0.date, start: t0.start, end: U.fromMin(U.toMin(t0.start) + 90) });
  A.planner.replan(s, { now: NOW });
  noViolations(s);
  planned(s).filter((t) => t.date === t0.date).forEach((t) => {
    assert.ok(U.toMin(t.end) <= U.toMin(t0.start) || U.toMin(t.start) >= U.toMin(t0.start) + 90);
  });
});

test('T5 · redução da disponibilidade diária', () => {
  const { s } = scenario(4, 6);
  A.planner.replan(s, { now: NOW });
  s.profile.dailyLimitMin = 90;
  s.profile.dailyGoalMin = 90;
  A.planner.replan(s, { now: NOW });
  noViolations(s);
  Object.values(U.groupBy(planned(s), (t) => t.date)).forEach((l) => assert.ok(U.sum(l, (t) => t.durationMin) <= 90));
});

test('T6 · conclusão antecipada libera o tempo (não é preenchido automaticamente)', () => {
  const { s } = scenario(3, 6);
  A.planner.replan(s, { now: NOW });
  const t0 = planned(s).sort(U.byKey((t) => t.date, (t) => t.start))[0];
  const xpBefore = A.game.total(s);
  A.actions.checkIn(s, t0.id, { status: 'done', actualMin: 20, now: new Date(2026, 11, 1, 8, 20) });
  assert.ok(A.game.total(s) > xpBefore, 'XP concedido');
  A.planner.replan(s, { now: new Date(2026, 11, 1, 8, 20) });
  const inside = planned(s).filter((t) => t.date === t0.date && U.toMin(t.start) < U.toMin(t0.end));
  assert.equal(inside.length, 0, 'o restante do horário ficou livre');
  noViolations(s);
});

test('T7 · antecipação de uma avaliação', () => {
  const { s, a } = scenario(4, 10);
  A.planner.replan(s, { now: NOW });
  a.date = '2026-12-05';
  A.planner.replan(s, { now: NOW });
  noViolations(s);
  planned(s).forEach((t) => assert.ok(U.dt(t.date, U.toMin(t.end)) <= U.dt('2026-12-05', U.toMin(a.time))));
  assert.ok(planned(s).some((t) => t.stage === 'eve' && t.date === '2026-12-04'));
});

test('T8 · cadastro de novo material aparece nas tarefas (sem inventar páginas)', () => {
  const { s, ts } = scenario(2, 5);
  A.planner.replan(s, { now: NOW });
  s.materials.push({ id: 'm1', name: 'PDF do professor', kind: 'pdf', subjectId: ts[0].subjectId, status: 'processed' });
  ts[0].materialRefs = [{ materialId: 'm1', pages: '12-18', confirmed: true }];
  ts[1].materialRefs = [{ materialId: 'm1', pages: null, confirmed: false }];
  A.planner.replan(s, { now: NOW });
  const t1 = planned(s).find((t) => t.topicId === ts[0].id && /^learn/.test(t.stage));
  assert.ok(t1.materials[0].text.includes('12-18'));
  const t2 = planned(s).find((t) => t.topicId === ts[1].id && /^learn/.test(t.stage));
  assert.ok(!/p[áa]ginas/.test(t2.materials[0].text), 'sem páginas inventadas');
});

test('T9 · pré-requisitos: aprende o fundamento antes', () => {
  const { s, ts } = scenario(3, 6);
  ts[0].prereqIds = [ts[2].id]; // Assunto 1 depende do Assunto 3
  A.planner.replan(s, { now: NOW });
  noViolations(s);
  const at = (t) => U.dt(t.date, U.toMin(t.start));
  const learn3 = planned(s).filter((t) => t.topicId === ts[2].id && /^learn/.test(t.stage));
  const learn1 = planned(s).filter((t) => t.topicId === ts[0].id && /^learn/.test(t.stage));
  assert.ok(Math.max(...learn3.map(at)) < Math.min(...learn1.map(at)));
});

test('T9b · pré-requisito fora da prova entra no plano', () => {
  const { s, sub, ts } = scenario(1, 6);
  const base = F.topics(A, s, sub, ['Base fora da prova'])[0];
  ts[0].prereqIds = [base.id];
  A.planner.replan(s, { now: NOW });
  assert.ok(planned(s).some((t) => t.topicId === base.id && /^learn/.test(t.stage)));
});

test('T10 · revisão geral de véspera reservada', () => {
  const { s, a } = scenario(3, 5);
  A.planner.replan(s, { now: NOW });
  const eve = planned(s).filter((t) => t.stage === 'eve');
  assert.ok(eve.length >= 1);
  eve.forEach((t) => assert.equal(t.date, U.addDays(a.date, -1)));
  assert.equal(U.sum(eve, (t) => t.durationMin), s.settings.eveReviewMinutes);
});

test('T11 · tarefa parcialmente concluída gera residual só com o que falta', () => {
  const { s, ts } = scenario(2, 6);
  A.planner.replan(s, { now: NOW });
  const t0 = planned(s).find((t) => t.topicId === ts[0].id && /^learn/.test(t.stage));
  const r = A.actions.checkIn(s, t0.id, { status: 'partial', achieved: 0.6, missingItems: ['conceito D', 'conceito E'], now: new Date(2026, 11, 1, 8, 40) });
  assert.ok(r.needsReplan);
  const res = s.extraUnits.find((u) => u.key === `${t0.key}|res`);
  assert.ok(res && res.objective.includes('conceito D') && res.minutes <= t0.durationMin * 0.5);
  A.planner.replan(s, { now: new Date(2026, 11, 1, 8, 45) });
  assert.ok(planned(s).some((t) => t.key === res.key), 'residual planejada');
  assert.ok(!planned(s).some((t) => t.key === t0.key), 'original não é repetida');
  assert.ok(A.game.total(s) > 0, 'esforço preservado (XP de bloco)');
  noViolations(s);
});

test('T12 · horários insuficientes até para a cobertura essencial', () => {
  const { s } = scenario(6, 1, { profile: { dailyLimitMin: 40, dailyGoalMin: 40 } });
  const r = A.planner.replan(s, { now: NOW });
  noViolations(s);
  assert.equal(r.feasibility.classification, 'critico');
  assert.ok(r.pending.some((p) => p.type === 'sem-cobertura'));
  Object.values(U.groupBy(planned(s), (t) => t.date)).forEach((l) => assert.ok(U.sum(l, (t) => t.durationMin) <= 40));
});

test('T13 · alteração do tempo fixo por assunto é respeitada', () => {
  const { s, ts } = scenario(1, 8);
  A.planner.replan(s, { now: NOW });
  const learnMin = () => U.sum(planned(s).filter((t) => t.topicId === ts[0].id && ['learn', 'learnE', 'deep'].includes(t.stage)), (t) => t.durationMin);
  assert.equal(learnMin(), 80);
  ts[0].fixedMinutes = { learn: 120 };
  A.planner.replan(s, { now: NOW });
  assert.equal(learnMin(), 120);
  noViolations(s);
});

test('T14 · replanejamento repetido sem mudanças é estável e não duplica', () => {
  const { s } = scenario(5, 9);
  A.planner.replan(s, { now: NOW });
  const sig = () => planned(s).map((t) => `${t.key}@${t.date} ${t.start}`).sort().join('\n');
  const first = sig();
  for (let i = 0; i < 5; i++) A.planner.replan(s, { now: NOW });
  assert.equal(sig(), first);
  const keys = planned(s).map((t) => t.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(s.schedule.versions.length >= 5, 'versões anteriores preservadas');
});

test('T15 · compromissos recorrentes e horários protegidos', () => {
  const { s } = scenario(5, 7);
  s.commitments.push({ id: 'alm', title: 'Almoço', kind: 'protected', recurrence: { weekdays: [0, 1, 2, 3, 4, 5, 6] }, start: '12:00', end: '13:30' });
  s.commitments.push({ id: 'trab', title: 'Estágio', kind: 'fixed', recurrence: { weekdays: [1, 2, 3, 4, 5] }, start: '08:00', end: '12:00', travelAfter: 0, travelBefore: 30 });
  s.subjects[0].classes = [{ weekday: 3, start: '19:00', end: '22:00' }];
  A.planner.replan(s, { now: new Date(2026, 11, 1, 6, 0) });
  noViolations(s);
  planned(s).forEach((t) => {
    const s0 = U.toMin(t.start);
    const e0 = U.toMin(t.end);
    assert.ok(e0 <= 720 || s0 >= 810, 'almoço protegido');
    if ([1, 2, 3, 4, 5].includes(U.weekday(t.date))) assert.ok(e0 <= 450 || s0 >= 720, 'estágio + deslocamento');
    assert.ok(s0 >= 420 && e0 <= 1380, 'dentro de acordar/dormir');
  });
});

test('Emergência · prova amanhã sem estudo → cobertura essencial ampla, sem cronograma concorrente', () => {
  const { s, a } = scenario(6, 1);
  const r = A.planner.replan(s, { now: NOW });
  assert.equal(JSON.stringify(r.emergency), JSON.stringify([a.id]));
  assert.ok(!planned(s).some((t) => ['advanced', 'review'].includes(t.stage)), 'sem atividades redundantes');
  assert.ok(planned(s).some((t) => t.stage === 'learnE'));
  assert.ok(planned(s).filter((t) => t.stage === 'eve').length >= 1, 'revisão preservada');
  noViolations(s);
});

test('Bloqueio · tarefa bloqueada não é movimentada', () => {
  const { s } = scenario(3, 6);
  A.planner.replan(s, { now: NOW });
  const t = planned(s)[3];
  t.locked = true;
  const before = `${t.date} ${t.start}`;
  s.profile.dailyLimitMin = 120;
  A.planner.replan(s, { now: NOW });
  const after = s.tasks.find((x) => x.id === t.id);
  assert.equal(`${after.date} ${after.start}`, before);
  assert.equal(after.status, 'planned');
});

test('Versões · desfazer restaura o plano anterior', () => {
  const { s } = scenario(3, 6);
  A.planner.replan(s, { now: NOW, reason: 'v1' });
  const sig = () => planned(s).map((t) => `${t.key}@${t.date} ${t.start}`).sort().join('|');
  const v1 = sig();
  s.profile.dailyLimitMin = 80;
  s.profile.dailyGoalMin = 80;
  A.planner.replan(s, { now: NOW, reason: 'v2' });
  assert.notEqual(sig(), v1);
  s.profile.dailyLimitMin = 240;
  s.profile.dailyGoalMin = 200;
  const ver = s.schedule.versions[s.schedule.versions.length - 1];
  assert.ok(A.planner.restoreVersion(s, ver.id, NOW));
  assert.equal(sig(), v1);
});

test('Adaptar o dia · energia reduzida corta carga e prioriza atividades leves', () => {
  const { s } = scenario(4, 6);
  A.planner.replan(s, { now: NOW });
  A.actions.adaptDay(s, '2026-12-01', { energy: 'muito-reduzida' });
  A.planner.replan(s, { now: NOW });
  const today = planned(s).filter((t) => t.date === '2026-12-01');
  assert.ok(U.sum(today, (t) => t.durationMin) <= Math.floor(240 * 0.3));
  assert.ok(today.every((t) => t.energy !== 'heavy'));
  noViolations(s);
});

test('Cálculo de disponibilidade · janela de 180 min = 160 min líquidos', () => {
  assert.equal(A.availability.netOfWindow(180, 40, 5), 160);
  const s = F.build(A, { profile: { wake: '08:00', sleep: '11:00', dailyLimitMin: 600 } });
  const d = A.availability.dayInfo(s, '2026-12-01');
  assert.equal(d.freeMin, 180);
  assert.equal(d.netFreeMin, 160);
});
