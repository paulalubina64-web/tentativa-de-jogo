/* Testes de rigor acadêmico (Mastery + Excellence + Questions). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load');
const F = require('./fixtures');

const A = load();
const U = A.util;
const NOW = new Date(2026, 11, 1, 8, 0);

function setup(n, days) {
  const s = F.build(A);
  const sub = F.subject(s, 'Direito Civil');
  const ts = F.topics(A, s, sub, Array.from({ length: n || 2 }, (_, i) => `Tema ${i + 1}`));
  const a = F.assessment(s, sub, 'P1', U.addDays('2026-12-01', days || 8), ts);
  return { s, sub, ts, a };
}
function addQ(s, t, diff, extra) {
  const q = A.questions.newQuestion(Object.assign({ topicId: t.id, subjectId: t.subjectId, type: 'mc', stem: `Q${Math.random()}`, options: ['a', 'b', 'c', 'd'], answer: 0, difficulty: diff }, extra || {}));
  s.questions.push(q);
  return q;
}

test('Concluir a leitura NÃO produz domínio automático', () => {
  const { s, ts } = setup();
  A.planner.replan(s, { now: NOW });
  s.tasks.filter((t) => t.topicId === ts[0].id && /^learn/.test(t.stage)).forEach((t) => A.actions.checkIn(s, t.id, { status: 'done', now: NOW }));
  const m = A.mastery.topicMastery(s, ts[0].id);
  assert.ok(m.value == null || m.status !== 'estimado', 'sem evidência, sem domínio estimado');
});

test('Declarar "aprendi" gera exercícios de comprovação', () => {
  const { s, ts } = setup();
  A.planner.replan(s, { now: NOW });
  const t = s.tasks.find((x) => x.topicId === ts[0].id && /^learn/.test(x.stage));
  const r = A.actions.checkIn(s, t.id, { status: 'done', declaredLearned: true, now: NOW });
  assert.ok(r.needsReplan || s.tasks.some((x) => x.key === `${ts[0].id}|proof|1` && x.status === 'planned'));
  assert.ok(s.evidence.some((e) => e.kind === 'declared'));
  const m = A.mastery.topicMastery(s, ts[0].id);
  assert.notEqual(m.status, 'estimado', 'declaração não consolida');
});

test('Objetivo não atingido vira conclusão parcial', () => {
  const { s } = setup();
  A.planner.replan(s, { now: NOW });
  const t = s.tasks.find((x) => x.status === 'planned');
  A.actions.checkIn(s, t.id, { status: 'partial', achieved: 0.4, now: NOW });
  assert.equal(t.status, 'partial');
  assert.ok(s.extraUnits.length === 1);
});

test('Acerto por chute é acerto bruto, mas não evidência de domínio', () => {
  const { s, ts } = setup();
  const q = addQ(s, ts[0], 2);
  A.actions.answer(s, q.id, 0, 'guess');
  const m = A.mastery.topicMastery(s, ts[0].id);
  assert.equal(m.raw.rate, 1, 'acerto bruto');
  assert.equal(m.parts.questions.score, 0, 'domínio: crédito nulo para chute');
  const st = A.questions.stats(s, { topicId: ts[0].id });
  assert.equal(st.insecure, 1);
});

test('Não presume chute quando a segurança não é informada', () => {
  const { s, ts } = setup();
  const q = addQ(s, ts[0], 2);
  A.actions.answer(s, q.id, 0, null);
  assert.ok(A.mastery.topicMastery(s, ts[0].id).parts.questions.score > 0.5);
});

test('Dificuldade sobe progressivamente com desempenho consistente (e não com 1 questão)', () => {
  const { s, ts } = setup();
  const one = addQ(s, ts[0], 1);
  A.actions.answer(s, one.id, 0, 'sure');
  assert.equal(A.questions.currentLevel(s, ts[0].id), 1, 'uma questão não basta');
  for (let i = 0; i < 4; i++) A.actions.answer(s, addQ(s, ts[0], 1).id, 0, 'sure');
  assert.equal(A.questions.currentLevel(s, ts[0].id), 2);
});

test('Estagnação produz intervenção no cronograma (exercícios ampliados)', () => {
  const { s, ts } = setup();
  A.planner.replan(s, { now: NOW });
  s.tasks.filter((t) => t.topicId === ts[0].id && /^learn/.test(t.stage)).forEach((t) => A.actions.checkIn(s, t.id, { status: 'done', now: NOW }));
  const pattern = [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0];
  pattern.forEach((ok, i) => {
    const q = addQ(s, ts[0], 2);
    A.questions.recordAttempt(s, q, ok ? 0 : 1, 'sure', { at: new Date(2026, 10, 1 + i).toISOString() });
  });
  A.actions.bump(s);
  assert.ok(A.questions.stagnation(s, ts[0].id).stagnant);
  A.planner.replan(s, { now: new Date(2026, 11, 1, 12, 0) });
  const stg = s.tasks.find((t) => t.status === 'planned' && /fix-stg/.test(t.key));
  assert.ok(stg && stg.stagnant && stg.exerciseCount > Math.round(30 / 3), 'conjunto ampliado');
});

test('Vulnerabilidades geram tarefas de recuperação', () => {
  const { s, ts } = setup();
  A.planner.replan(s, { now: NOW });
  s.tasks.filter((t) => t.topicId === ts[0].id && /^learn/.test(t.stage)).forEach((t) => A.actions.checkIn(s, t.id, { status: 'done', now: NOW }));
  A.actions.answer(s, addQ(s, ts[0], 2).id, 1, 'doubt');
  A.actions.answer(s, addQ(s, ts[0], 2).id, 2, 'doubt');
  A.planner.replan(s, { now: new Date(2026, 11, 1, 12, 0) });
  assert.ok(s.tasks.some((t) => t.status === 'planned' && /fix-err/.test(t.key)));
  const au = A.excellence.audit(s, s.assessments[0].id, NOW);
  assert.ok(au.corrective.some((c) => /Erros|erro/i.test(c.problem) && c.scheduled));
});

test('Questões avançadas são exigidas para a meta de 95%', () => {
  const { s, ts } = setup();
  for (let i = 0; i < 8; i++) A.actions.answer(s, addQ(s, ts[0], 1).id, 0, 'sure');
  A.actions.addEvidence(s, ts[0].id, 'recall', 1);
  A.actions.addEvidence(s, ts[0].id, 'retention', 1);
  const c = A.mastery.excellenceCriteria(s, ts[0].id);
  assert.equal(c.criteria.find((x) => x.key === 'aplicacao').ok, false);
  assert.equal(c.met, false);
});

test('Meta de 95% possui critérios e pode ser cumprida com evidências reais', () => {
  const { s, ts } = setup();
  for (let i = 0; i < 6; i++) A.actions.answer(s, addQ(s, ts[0], 3).id, 0, 'sure');
  A.actions.addEvidence(s, ts[0].id, 'recall', 1);
  A.actions.addEvidence(s, ts[0].id, 'retention', 1);
  A.actions.addEvidence(s, ts[0].id, 'oral', 1);
  ts[0].selfAssessment = 5;
  const c = A.mastery.excellenceCriteria(s, ts[0].id);
  assert.ok(c.mastery.value >= 95, `valor ${c.mastery.value}`);
  assert.ok(c.met, JSON.stringify(c.criteria));
});

test('Autoavaliação sozinha não consolida (preliminar e com teto)', () => {
  const { s, ts } = setup();
  ts[0].selfAssessment = 5;
  const m = A.mastery.topicMastery(s, ts[0].id);
  assert.equal(m.status, 'preliminar');
  assert.ok(m.value <= 60);
  assert.equal(A.mastery.excellenceCriteria(s, ts[0].id).met, false);
});

test('Classificação A–F: faixas pelo valor não arredondado', () => {
  assert.equal(A.excellence.letter(89.99), 'B');
  assert.equal(A.excellence.letter(90), 'A');
  assert.equal(A.excellence.letter(59.9), 'E');
  assert.equal(A.excellence.letter(39.9), 'F');
  assert.equal(A.excellence.letter(70), 'C');
});

test('Ausência de dados = "ainda não avaliada", nunca F', () => {
  const { s, a } = setup();
  const au = A.excellence.audit(s, a.id, NOW);
  assert.equal(au.status, 'nao-avaliada');
  assert.equal(au.grade, null);
});

test('Auditoria identifica assuntos pendentes com ação executável', () => {
  const { s, a } = setup(3);
  A.planner.replan(s, { now: NOW });
  const au = A.excellence.audit(s, a.id, NOW);
  assert.equal(au.pending.filter((p) => p.type === 'nao-estudado').length, 3);
  au.pending.forEach((p) => assert.ok(p.action && p.timeMin >= 0));
});

test('Classificação alta não esconde lacuna crítica (fundamental não estudado limita a D)', () => {
  const { s, ts, a } = setup(3);
  ts[1].prereqIds = [ts[0].id]; // Tema 1 é fundamental
  [ts[1], ts[2]].forEach((t) => {
    for (let i = 0; i < 6; i++) A.actions.answer(s, addQ(s, t, 3).id, 0, 'sure');
    ['recall', 'retention', 'oral'].forEach((k) => A.actions.addEvidence(s, t.id, k, 1));
    s.tasks.push({ id: 'x' + t.id, key: `${t.id}|learn|1`, topicId: t.id, stage: 'learn', status: 'done', date: '2026-11-20', start: '08:00', end: '09:20', durationMin: 80, completedAt: '2026-11-20T09:20:00Z', assessmentId: a.id });
  });
  A.actions.bump(s);
  const au = A.excellence.audit(s, a.id, NOW);
  assert.ok(['D', 'E', 'F'].includes(au.grade), `nota ${au.grade}`);
  assert.ok(au.reasons.some((r) => /fundamental/i.test(r)));
});

test('Pontuação de A sem requisitos é limitada a B com explicação', () => {
  const { s, ts, a } = setup(1);
  const t = ts[0];
  for (let i = 0; i < 10; i++) A.actions.answer(s, addQ(s, t, 3).id, 0, 'sure');
  ['recall', 'retention', 'oral'].forEach((k) => A.actions.addEvidence(s, t.id, k, 1));
  // estudou só o essencial → cobertura não integral
  s.tasks.push({ id: 'e1', key: `${t.id}|learnE|1`, topicId: t.id, stage: 'learnE', status: 'done', date: '2026-11-20', start: '08:00', end: '08:40', durationMin: 40, completedAt: '2026-11-20T08:40:00Z', assessmentId: a.id });
  s.errors = [];
  A.actions.bump(s);
  const au = A.excellence.audit(s, a.id, NOW);
  if (au.score.total >= 90) {
    assert.equal(au.grade, 'B');
    assert.ok(au.reasons.some((r) => /permitiria A/.test(r)));
  } else assert.notEqual(au.grade, 'A');
});

test('Causa de erro é inferida (não certeza) e pode ser corrigida', () => {
  const { s, ts } = setup();
  const q = addQ(s, ts[0], 2, { tags: ['exceção'] });
  const r = A.actions.answer(s, q.id, 2, 'doubt');
  assert.equal(r.error.cause, 'regra-excecao');
  assert.equal(r.error.causeConfirmed, false);
});

test('Simulado "somente reais" informa a falta de questões verificáveis', () => {
  const { s, ts } = setup();
  addQ(s, ts[0], 2);
  addQ(s, ts[0], 2, { origin: 'real', banca: 'Banca X', year: '2024' });
  const r = A.questions.select(s, { origin: 'real', count: 5 });
  assert.equal(r.questions.length, 1);
  assert.equal(r.shortfall, 4);
  assert.ok(r.questions.every((q) => q.origin === 'real'));
});

test('Questão real exige fonte; autorais ficam rotuladas', () => {
  const q = A.questions.newQuestion({ origin: 'real', stem: 'Enunciado', options: ['a', 'b'], answer: 0 });
  assert.ok(A.questions.validateQuestion(q).some((e) => /fonte/.test(e)));
});
