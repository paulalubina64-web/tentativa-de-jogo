/* Testes de gamificação e de dados (notas, persistência, backup, integridade, importação, exportação). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load');
const F = require('./fixtures');

const A = load();
const U = A.util;
const NOW = new Date(2026, 11, 1, 8, 0);

function base() {
  const s = F.build(A);
  const sub = F.subject(s, 'Penal');
  const ts = F.topics(A, s, sub, ['Dolo', 'Culpa', 'Erro']);
  const a = F.assessment(s, sub, 'P1', '2026-12-09', ts);
  A.planner.replan(s, { now: NOW });
  return { s, sub, ts, a };
}
const roundtrip = (s) => A.model.migrate(JSON.parse(JSON.stringify(s)));

/* ---------------- Gamificação ---------------- */
test('XP persiste após serialização (reabertura)', () => {
  const { s } = base();
  const t = s.tasks.find((x) => x.status === 'planned');
  A.actions.checkIn(s, t.id, { status: 'done', now: NOW });
  const xp = A.game.total(s);
  assert.ok(xp > 0);
  assert.equal(A.game.total(roundtrip(s)), xp);
});

test('Sem duplicidade: marcar/desmarcar/remarcar não acumula XP', () => {
  const { s } = base();
  const t = s.tasks.find((x) => x.status === 'planned' && /^learn/.test(x.stage));
  A.actions.checkIn(s, t.id, { status: 'done', now: NOW });
  const xp = A.game.total(s);
  for (let i = 0; i < 3; i++) {
    t.status = 'planned';
    A.actions.checkIn(s, t.id, { status: 'done', now: NOW });
  }
  assert.equal(A.game.total(s), xp);
  assert.equal(A.game.grant(s, 'x', 10, 'a'), true);
  assert.equal(A.game.grant(s, 'x', 10, 'a'), false);
});

test('Recompensas cumulativas definidas: bloco + missão no mesmo evento', () => {
  const { s } = base();
  const t = s.tasks.find((x) => x.status === 'planned' && /^learn/.test(x.stage));
  const r = A.actions.checkIn(s, t.id, { status: 'done', now: NOW });
  assert.equal(r.xp, s.settings.xp.block + s.settings.xp.mission);
});

test('Progressão de níveis', () => {
  const s = A.model.emptyState();
  assert.equal(A.game.level(s).name, 'Aprendiz');
  A.game.grant(s, 'a', 650, 'teste');
  const lv = A.game.level(s);
  assert.equal(lv.name, 'Investigadora');
  assert.equal(lv.remaining, 1200 - 650);
});

test('Missões vinculadas a tarefas reais do cronograma', () => {
  const { s, ts } = base();
  const ms = A.game.mainMissions(s, NOW);
  assert.equal(ms.length, 3);
  ms.forEach((m) => assert.ok(m.steps.every((st) => s.tasks.some((t) => t.id === st.taskId))));
  assert.ok(ms.some((m) => m.topicId === ts[0].id));
});

test('Chefão: critérios de vitória, tentativas registradas e XP só na 1ª vitória', () => {
  const { s, ts, a } = base();
  const mk = (t, d, extra) => {
    const q = A.questions.newQuestion(Object.assign({ topicId: t.id, subjectId: t.subjectId, stem: 'q' + Math.random(), options: ['a', 'b'], answer: 0, difficulty: d }, extra || {}));
    s.questions.push(q);
    return q;
  };
  ts.forEach((t) => [1, 2, 3, 4, 5].forEach((d) => mk(t, d, d === 4 ? { trap: 'exceção' } : {})));
  const b = A.game.buildBoss(s, a.id);
  assert.ok(b.playable);
  const all = b.phases.flatMap((p) => p.questionIds.map((id) => ({ phaseId: p.id, questionId: id })));
  const lose = A.actions.finishBoss(s, a.id, all.map((x, i) => Object.assign({}, x, { correct: i % 2 === 0, confidence: 'sure' })));
  assert.equal(lose.win, false);
  const xp0 = A.game.total(s);
  const win = A.actions.finishBoss(s, a.id, all.map((x) => Object.assign({}, x, { correct: true, confidence: 'sure' })));
  assert.equal(win.win, true);
  assert.equal(A.game.total(s) - xp0, 100);
  A.actions.finishBoss(s, a.id, all.map((x) => Object.assign({}, x, { correct: true, confidence: 'sure' })));
  assert.equal(A.game.total(s) - xp0, 100, 'sem XP duplicado');
  assert.equal(s.bosses[0].attempts.length, 3);
  assert.ok(s.achievements.chefao);
});

test('Chefão: acertos por chute não contam como pontos elegíveis', () => {
  const s = A.model.emptyState();
  const ev = A.game.evaluateBoss(s, {}, [{ phaseId: 1, correct: true, confidence: 'guess' }, { phaseId: 1, correct: true, confidence: 'guess' }]);
  assert.equal(ev.win, false);
  assert.equal(ev.pct, 0);
});

test('Conquistas e decorações desbloqueadas por eventos verificáveis', () => {
  const { s } = base();
  assert.ok(!s.achievements['primeira-missao']);
  const t = s.tasks.find((x) => x.status === 'planned');
  const r = A.actions.checkIn(s, t.id, { status: 'done', now: NOW });
  assert.ok(s.achievements['primeira-missao']);
  assert.ok(s.rewards.caneca, 'decoração vinculada à conquista');
  assert.ok(r.unlocked.length >= 1);
});

test('Sem punições: não realizar, reagendar e adaptar o dia nunca retiram XP', () => {
  const { s } = base();
  const list = s.tasks.filter((x) => x.status === 'planned');
  A.actions.checkIn(s, list[0].id, { status: 'done', now: NOW });
  const xp = A.game.total(s);
  A.actions.checkIn(s, list[1].id, { status: 'missed', now: NOW });
  A.actions.checkIn(s, list[2].id, { status: 'rescheduled', now: NOW });
  A.actions.adaptDay(s, '2026-12-01', { energy: 'indisponivel' });
  A.planner.replan(s, { now: NOW });
  assert.equal(A.game.total(s), xp);
  assert.ok(s.xpEvents.every((e) => e.amount > 0));
});

test('Adaptação de metas: dia indisponível zera a carga sem criar dívida', () => {
  const { s } = base();
  A.actions.adaptDay(s, '2026-12-01', { energy: 'indisponivel' });
  A.planner.replan(s, { now: NOW });
  assert.equal(s.tasks.filter((t) => t.status === 'planned' && t.date === '2026-12-01').length, 0);
  const next = s.tasks.filter((t) => t.status === 'planned' && t.date === '2026-12-02');
  assert.ok(U.sum(next, (t) => t.durationMin) <= s.profile.dailyLimitMin, 'sem acúmulo acima do limite');
});

test('Flashcards: XP limitado (1ª revisão do dia, teto diário) e repetição espaçada', () => {
  const s = A.model.emptyState();
  for (let i = 0; i < 60; i++) s.flashcards.push(A.review.newCard('f' + i, 'v' + i));
  s.flashcards.forEach((c) => A.actions.rateCard(s, c.id, 'good', NOW));
  assert.equal(A.game.total(s) - U.sum(s.xpEvents.filter((e) => e.key.startsWith('side:')), (e) => e.amount), s.settings.xp.flashcardDailyCap);
  const c = s.flashcards[0];
  assert.equal(c.interval, 1);
  A.actions.rateCard(s, c.id, 'good', NOW);
  const again = A.review.rateCard(s.flashcards[0], 'again', '2026-12-05');
  assert.equal(again.interval, 0);
  assert.equal(again.lapses, 1);
});

test('Missão secundária concede XP uma vez por dia', () => {
  const s = A.model.emptyState();
  for (let i = 0; i < 6; i++) s.flashcards.push(A.review.newCard('f' + i, 'v'));
  s.flashcards.forEach((c) => A.actions.rateCard(s, c.id, 'good'));
  const n1 = s.xpEvents.filter((e) => e.key.startsWith('side:')).length;
  A.game.settleSideMissions(s);
  A.game.settleSideMissions(s);
  assert.equal(s.xpEvents.filter((e) => e.key.startsWith('side:')).length, n1);
  assert.equal(n1, 1);
});

/* ---------------- Notas ---------------- */
test('Notas · sistema cumulativo (exemplo do enunciado)', () => {
  const s = A.model.emptyState();
  const sub = { id: 's1', name: 'X', grading: { type: 'cumulative', passMark: 70, target: 90, scale: 100 } };
  s.subjects.push(sub);
  s.assessments.push({ id: 'a1', subjectId: 's1', name: 'P1', maxScore: 35, score: 30 }, { id: 'a2', subjectId: 's1', name: 'P2', maxScore: 35, score: 31.5 }, { id: 'a3', subjectId: 's1', name: 'P3', maxScore: 30, score: null });
  const r = A.grades.compute(s, sub);
  assert.equal(r.obtained, 61.5);
  assert.equal(r.remainingMax, 30);
  assert.equal(U.round(r.needPass, 2), 8.5);
  assert.equal(U.round(r.needTarget, 2), 28.5);
  assert.equal(r.maxPossible, 91.5);
});

test('Notas · média ponderada (contribuição real de cada peso)', () => {
  const s = A.model.emptyState();
  const sub = { id: 's1', name: 'X', grading: { type: 'weighted', passMark: 6, target: 9, scale: 10 } };
  s.subjects.push(sub);
  s.assessments.push({ id: 'a1', subjectId: 's1', name: 'P1', maxScore: 10, weight: 2, score: 5 }, { id: 'a2', subjectId: 's1', name: 'P2', maxScore: 10, weight: 3, score: null });
  const r = A.grades.compute(s, sub);
  assert.equal(r.contributed, 2); // 10 × 2×0,5 / 5
  assert.equal(U.round(r.needPassFraction, 4), U.round((0.6 * 5 - 1) / 3, 4));
  assert.equal(U.round(r.pendingNeeds[0].forTarget, 2), U.round(((0.9 * 5 - 1) / 3) * 10, 2));
  assert.equal(r.finalIfAllPending(1), 8);
});

test('Notas · média aritmética, recuperação e dados insuficientes', () => {
  const s = A.model.emptyState();
  const sub = { id: 's1', name: 'X', grading: { type: 'arithmetic', passMark: 7, target: 9, scale: 10, recovery: { enabled: true, type: 'average', passMark: 5 } } };
  s.subjects.push(sub);
  s.assessments.push({ id: 'a1', subjectId: 's1', name: 'P1', maxScore: 10, score: 4 }, { id: 'a2', subjectId: 's1', name: 'P2', maxScore: 10, score: 6 });
  const r = A.grades.compute(s, sub);
  assert.equal(r.final, 5);
  assert.equal(r.passed, false);
  assert.equal(r.recoveryNeed, 5); // (5 + rec)/2 ≥ 5
  s.assessments.push({ id: 'a3', subjectId: 's1', name: 'P3', score: null });
  assert.ok(A.grades.compute(s, sub).insufficient);
  assert.equal(A.grades.risks(s, sub).pass, 'insuficiente');
});

test('Risco de nota: estados sem probabilidades inventadas', () => {
  assert.equal(A.grades.riskFromFraction(1.2, true), 'critico');
  assert.equal(A.grades.riskFromFraction(0.9, true), 'elevado');
  assert.equal(A.grades.riskFromFraction(0.7, true), 'atencao');
  assert.equal(A.grades.riskFromFraction(0.3, true), 'confortavel');
});

/* ---------------- Dados ---------------- */
test('Backup: exporta, valida e restaura tudo', () => {
  const { s } = base();
  const json = JSON.stringify(s);
  const back = JSON.parse(json);
  assert.ok(A.model.validate(back).ok);
  const restored = A.model.migrate(back);
  assert.equal(restored.tasks.length, s.tasks.length);
  assert.equal(JSON.stringify(restored.topics), JSON.stringify(s.topics));
});

test('Validação rejeita arquivos inválidos e versões futuras', () => {
  assert.equal(A.model.validate(null).ok, false);
  assert.equal(A.model.validate({ schemaVersion: 1, tasks: 'x' }).ok, false);
  assert.equal(A.model.validate({ schemaVersion: 99 }).ok, false);
});

test('Migração completa campos ausentes sem sobrescrever', () => {
  const m = A.model.migrate({ profile: { name: 'Ana' }, subjects: [{ id: 's', name: 'X' }] });
  assert.equal(m.profile.name, 'Ana');
  assert.equal(m.profile.focusMin, 40);
  assert.equal(m.settings.priorityWeights.urgency, 25);
  assert.equal(m.subjects.length, 1);
});

test('Exclusão em cascata preserva histórico e não deixa órfãos', () => {
  const { s, sub, ts } = base();
  const t = s.tasks.find((x) => x.status === 'planned');
  A.actions.checkIn(s, t.id, { status: 'done', now: NOW });
  const q = A.questions.newQuestion({ topicId: ts[0].id, subjectId: sub.id, stem: 'q', options: ['a', 'b'], answer: 0 });
  s.questions.push(q);
  A.actions.answer(s, q.id, 0, 'sure');
  A.model.deleteEntity(s, 'subject', sub.id);
  assert.equal(s.subjects.length, 0);
  assert.equal(s.tasks.filter((x) => x.status === 'planned').length, 0);
  assert.ok(s.tasks.some((x) => x.status === 'done'), 'tarefa concluída preservada');
  assert.equal(s.attempts.length, 1, 'tentativa preservada');
  assert.ok(s.xpEvents.length > 0, 'XP preservado');
  assert.equal(A.model.integrity(s).length, 0, JSON.stringify(A.model.integrity(s)));
});

test('Assunto compartilhado entre avaliações não duplica tarefas', () => {
  const s = F.build(A);
  const sub = F.subject(s, 'Civil');
  const ts = F.topics(A, s, sub, ['Comum', 'Só P2']);
  F.assessment(s, sub, 'P1', '2026-12-05', [ts[0]]);
  F.assessment(s, sub, 'P2', '2026-12-10', ts);
  A.planner.replan(s, { now: NOW });
  const learn = s.tasks.filter((t) => t.topicId === ts[0].id && /^learn/.test(t.stage));
  assert.equal(U.sum(learn, (t) => t.durationMin), 80);
  learn.forEach((t) => assert.ok(t.date < '2026-12-05'), 'prazo = avaliação mais próxima');
});

test('Importação de questões CSV: valida, rotula origem e rejeita duplicadas', () => {
  const { s, sub } = base();
  const csv = 'origem;enunciado;a;b;c;gabarito;banca;ano;assunto;dificuldade\nreal;Qual é o prazo?;5 dias;10 dias;15 dias;b;Banca Y;2023;Dolo;2\nautoral;Pergunta sem fonte;x;y;;a;;;Culpa;1\nreal;Sem fonte real;x;y;;a;;;Culpa;1\nreal;Qual é o prazo?;5 dias;10 dias;15 dias;b;Banca Y;2023;Dolo;2\n';
  const r = A.questions.importRows(s, csv, { subjectId: sub.id });
  assert.equal(r.added.length, 2);
  assert.equal(r.rejected.length, 2);
  assert.equal(r.added[0].origin, 'real');
  assert.equal(r.added[0].answer, 1);
  assert.equal(r.added[1].origin, 'authored');
});

test('Exportações reais: CSV, Anki TSV, XLSX, DOCX e PDF bem-formados', () => {
  const rows = [['Data', 'Assunto', 'Min'], ['2026-12-01', 'Dolo; "eventual"', 40]];
  const csv = A.exporters.csv(rows);
  assert.ok(csv.includes('"Dolo; ""eventual"""'));
  const s = A.model.emptyState();
  s.flashcards.push(A.review.newCard('Frente\tcom tab', 'Verso\nlinha'));
  const tsv = A.review.toAnkiTSV(s.flashcards, s);
  assert.ok(tsv.split('\n')[3].split('\t').length === 3);
  const x = A.exporters.xlsx([{ name: 'Cronograma', rows }]);
  assert.equal(x[0], 0x50);
  assert.equal(x[1], 0x4b);
  assert.ok(Buffer.from(x).includes('xl/worksheets/sheet1.xml'));
  const d = A.exporters.docx([{ type: 'h1', text: 'Caderno de erros' }, { type: 'table', rows }], 'Athena');
  assert.ok(Buffer.from(d).includes('word/document.xml'));
  const p = A.exporters.pdf([{ type: 'h1', text: 'Revisão — ação' }, { type: 'p', text: 'Texto com acentuação: exceção, prazo, ç.' }], 'Athena');
  const ps = Buffer.from(p).toString('latin1');
  assert.ok(ps.startsWith('%PDF-1.4'));
  assert.ok(ps.trim().endsWith('%%EOF'));
  // xref aponta para os objetos certos
  const xref = Number(ps.match(/startxref\n(\d+)/)[1]);
  assert.ok(ps.slice(xref).startsWith('xref'));
  assert.equal(A.exporters.crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('Análise de documentos: títulos, páginas, ilegíveis e deduplicação', () => {
  const pages = [
    { page: 1, text: 'CAPÍTULO 1 DIREITO DE SUPERFÍCIE\nO direito de superfície é o direito real...\nPor exemplo, uma construção.\nArt. 1.369 do Código Civil' },
    { page: 2, text: 'continua o texto sobre superfície e seus requisitos, salvo disposição em contrário.' },
    { page: 3, text: '' },
    { page: 4, text: '2. Servidões prediais\nServidão é o ônus real imposto a um prédio.' }
  ];
  const an = A.docs.analyze(pages);
  assert.equal(JSON.stringify(an.illegible), '[3]');
  assert.ok(an.exceptions.length >= 1);
  const props = A.docs.proposeTopics(an, [{ id: 't1', name: 'Servidões prediais' }]);
  assert.ok(props.length >= 2);
  const serv = props.find((p) => /Servid/.test(p.name));
  assert.equal(serv.duplicateOf, 't1');
  const sy = A.docs.parseSyllabus('1. Direitos reais\n1.1 Propriedade; 1.2 Superfície\n2. Posse: conceito, classificação e efeitos');
  assert.ok(sy.some((x) => x.name === 'Propriedade' && x.level === 2));
  assert.ok(sy.some((x) => /classifica/i.test(x.name) && x.level === 2));
});

test('Memória: separa observado/inferido/hipótese e respeita correções e exclusões', () => {
  const { s } = base();
  for (let i = 0; i < 3; i++) s.sessions.push({ id: 's' + i, plannedMin: 40, netMin: 38, startClock: '08:00', interruptions: [] });
  let obs = A.memory.observed(s);
  const p = obs.find((o) => o.key === 'periodo-produtivo');
  assert.equal(p.kind, 'hipotese', 'poucos dados = hipótese');
  assert.equal(A.memory.inferredProductive(s), null, 'hipótese não vira regra do planejador');
  s.memory.overrides['interrupcoes'] = { value: 'Corrigido por mim' };
  s.memory.dismissed.push('tempo-liquido');
  obs = A.memory.observed(s);
  assert.equal(obs.find((o) => o.key === 'interrupcoes').corrected, 'Corrigido por mim');
  assert.ok(!obs.some((o) => o.key === 'tempo-liquido'));
});
