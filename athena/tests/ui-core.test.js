/* Testes das regras usadas diretamente pelas telas: demonstração, matriz de funcionalidades,
 * evidências de sessão, "Ainda não entendi", XP de recuperação e modo emergência persistente. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { load } = require('./load');
const F = require('./fixtures');

const A = load();
const NOW = new Date('2026-05-04T08:00:00');

test('Demonstração: dados válidos, íntegros, rotulados e sem questões "reais" inventadas', () => {
  const s = A.demo.build(NOW);
  assert.equal(s.meta.demo, true);
  assert.ok(A.model.validate(JSON.parse(JSON.stringify(s))).ok);
  assert.equal(A.model.integrity(s).length, 0);
  assert.ok(s.questions.length > 0);
  assert.ok(s.questions.every((q) => q.origin === 'authored' && /fictícia/.test(q.stem)));
  assert.ok(s.subjects.every((x) => /\(demo\)/.test(x.name)));
  // passou pelos motores reais: há histórico, XP e cronograma sem violações
  assert.ok(s.tasks.some((t) => t.status === 'done'));
  assert.ok(s.tasks.some((t) => t.status === 'planned'));
  assert.ok(A.game.total(s) > 0);
  assert.equal(A.planner.validate(s, s.tasks, { now: NOW }).filter((v) => v.type !== 'limite-diario').length, 0);
});

test('Plataforma principal começa vazia', () => {
  const s = A.model.emptyState();
  ['subjects', 'assessments', 'topics', 'tasks', 'questions', 'flashcards', 'xpEvents'].forEach((k) => assert.equal(s[k].length, 0, k));
  assert.ok(!s.meta.demo);
});

test('Matriz de funcionalidades: status válidos e testes citados existem', () => {
  const ok = ['FUNCIONAL', 'DEPENDENTE DE CONFIGURAÇÃO', 'DEMONSTRAÇÃO', 'NÃO IMPLEMENTADA'];
  const files = fs.readdirSync(__dirname);
  A.features.forEach((f) => {
    assert.equal(f.length, 6, f[0]);
    assert.ok(ok.includes(f[1]), f[0]);
    (f[4].match(/[\w-]+\.test\.js/g) || []).forEach((name) => assert.ok(files.includes(name), `${f[0]} cita ${name}`));
    (f[2].match(/[\w/.-]+\.js/g) || []).forEach((name) => {
      const p = name.includes('/') ? name : null;
      if (p) assert.ok(fs.existsSync(path.join(__dirname, '..', p)), `${f[0]} cita ${p}`);
    });
  });
});

test('Evidência oral e de recordação registradas na sessão entram no domínio', () => {
  const s = F.build(A);
  const sub = F.subject(s, 'Civil');
  const [t] = F.topics(A, s, sub, ['Posse']);
  assert.equal(A.mastery.topicMastery(s, t.id).value, null);
  A.actions.addEvidence(s, t.id, 'oral', 0.8, { source: 'autoavaliação oral' });
  A.actions.addEvidence(s, t.id, 'recall', 0.6, { source: 'sessão' });
  A.actions.bump(s);
  const m = A.mastery.topicMastery(s, t.id);
  assert.ok(m.parts.oral && m.parts.recall);
  assert.ok(m.value > 0 && m.value < 100);
  assert.equal(m.status, 'preliminar'); // 2 observações < amostra mínima
});

test('"Ainda não entendi": nova abordagem, recordação e verificação do pré-requisito fraco', () => {
  const s = F.build(A);
  const sub = F.subject(s, 'Civil');
  const [base, t] = F.topics(A, s, sub, ['Posse', 'Efeitos da posse']);
  t.prereqIds = [base.id];
  const r = A.actions.notUnderstood(s, t.id, { method: 'leitura-guiada' });
  assert.ok(r.method && r.method.id);
  assert.equal(r.weakPrereqs.length, 1);
  const kinds = s.extraUnits.map((u) => u.stage).sort();
  assert.equal(JSON.stringify(kinds), JSON.stringify(['recall', 'recovery', 'relearn']));
  assert.equal(t.struggles, 1);
  // repetir não duplica as mesmas demandas, cria uma nova rodada
  A.actions.notUnderstood(s, t.id, {});
  assert.equal(s.extraUnits.length, 6);
});

test('Erro recuperado com acerto seguro concede XP de recuperação uma única vez', () => {
  const s = F.build(A);
  const sub = F.subject(s, 'Civil');
  const [t] = F.topics(A, s, sub, ['Posse']);
  const q = A.questions.newQuestion({ stem: 'Pergunta autoral?', options: ['a', 'b'], answer: 0, topicId: t.id, subjectId: sub.id });
  s.questions.push(q);
  A.actions.answer(s, q.id, 1, 'sure');
  assert.equal(s.errors.filter((e) => !e.resolved).length, 1);
  const before = A.game.total(s);
  const r1 = A.actions.answer(s, q.id, 0, 'guess'); // chute não resolve
  assert.equal(r1.recovered.length, 0);
  const r2 = A.actions.answer(s, q.id, 0, 'sure');
  assert.equal(r2.recovered.length, 1);
  const gained = A.game.total(s) - before;
  assert.ok(gained >= s.settings.xp.recovery);
  const r3 = A.actions.answer(s, q.id, 0, 'sure');
  assert.equal(r3.recovered.length, 0);
});

test('Modo emergência manual persiste entre replanejamentos', () => {
  const s = F.build(A);
  const sub = F.subject(s, 'Civil');
  const ts = F.topics(A, s, sub, ['A', 'B', 'C']);
  const a = F.assessment(s, sub, 'Prova', '2026-05-12', ts);
  A.planner.replan(s, { now: NOW });
  assert.ok(!(s.schedule.emergency || []).includes(a.id));
  s.schedule.manualEmergency = [a.id];
  A.planner.replan(s, { now: NOW });
  assert.ok((s.schedule.emergency || []).includes(a.id));
  assert.ok(s.schedule.priorityFactors[ts[0].id].values.urgency >= 0);
});
